import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceIcon } from "@/components/ServiceIcon";
import { useSupabase } from "@/hooks/useSupabase";
import { getServicesForShelfTab, normalizeServiceCategoryId, SERVICE_CATALOG } from "@/lib/serviceCatalog";
import { decodeServiceIllustration, getDecodedServiceIllustration, getServiceIllustration } from "@/lib/serviceIllustrations";
import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { BlurView } from "expo-blur";
import { Image, type ImageRef } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export type ShelfService = {
  name: string;
  categoryId: string;
  icon: string;
  baseHourlyRate: number;
  estimatedMinutes: number;
  description: string;
  ratingAvg?: number;
  ratingCount?: number;
};

const MAIN_TABS = [
  { id: "all", label: "All Services" },
  { id: "mens", label: "Men's" },
  { id: "salon", label: "Women's" },
  { id: "care-others", label: "Care & Others" },
] as const;

function ServiceCardArtwork({ service }: { service: ShelfService }) {
  const source = getServiceIllustration(service.name);
  const [decoded, setDecoded] = useState<ImageRef | undefined>(() => source ? getDecodedServiceIllustration(source) : undefined);

  useEffect(() => {
    if (!source) return;
    let live = true;
    if (!getDecodedServiceIllustration(source)) {
      void decodeServiceIllustration(source).then((image) => {
        if (live) setDecoded(image);
      }).catch(() => {
        // The icon remains visible if an asset cannot be decoded.
      });
    }
    return () => { live = false; };
  }, [source]);

  return decoded
    ? <Image source={decoded} contentFit="cover" cachePolicy="memory-disk" priority="high" transition={0} style={{ width: "100%", height: "100%", borderRadius: 14 }} />
    : <ServiceIcon name={service.icon} size={40} />;
}

export function ServiceShelf({
  selectedNames,
  onQuickSelect,
  onOpen,
  onFavorite,
  embedded = false,
}: {
  selectedNames?: string[];
  onQuickSelect?: (service: ShelfService) => void;
  onOpen?: (service: ShelfService) => void;
  onFavorite?: (service: ShelfService) => void;
  embedded?: boolean;
}) {
  const supabase = useSupabase();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const accent = isDark ? "#C73D17" : "#5C4033";
  const [services, setServices] = useState<ShelfService[]>(SERVICE_CATALOG);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [localSelected, setLocalSelected] = useState<Set<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const openDelay = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (openDelay.current) clearTimeout(openDelay.current); }, []);

  useFocusEffect(useCallback(() => {
    let live = true;
    void supabase.from("services")
      .select("name, category_id, icon, description, base_hourly_rate, estimated_minutes, rating_avg, rating_count")
      .then(({ data, error }) => {
        if (!live || error || !data) return;
        const merged = new Map<string, ShelfService>(SERVICE_CATALOG.map((service) => [service.name, service]));
        for (const row of data) {
          const local = merged.get(row.name);
          if (!row.category_id && !local) continue;
          merged.set(row.name, {
            name: row.name,
            categoryId: normalizeServiceCategoryId(row.category_id || local?.categoryId || "care"),
            icon: local?.icon || row.icon || "concierge-bell",
            description: row.description || local?.description || "At-home service",
            baseHourlyRate: Number(row.base_hourly_rate) > 0 ? Number(row.base_hourly_rate) : local?.baseHourlyRate || 0,
            estimatedMinutes: Number(row.estimated_minutes) > 0 ? Number(row.estimated_minutes) : local?.estimatedMinutes || 60,
            ratingAvg: Number(row.rating_avg || 0),
            ratingCount: Number(row.rating_count || 0),
          });
        }
        setServices([...merged.values()]);
      });
    return () => { live = false; };
  }, [supabase]));

  const tabs = useMemo(() => {
    const covered = new Set(["care", "nails", "wellness", "mens", "salon"]);
    const extras = [...new Set(services.map((service) => service.categoryId))]
      .filter((id) => !covered.has(id))
      .map((id) => ({ id, label: id.replace(/[_-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) }));
    return [...MAIN_TABS, ...extras];
  }, [services]);
  const filtered = useMemo(() => getServicesForShelfTab(services, activeTab), [services, activeTab]);
  const cardSurface = {
    width: 144,
    height: 290,
    marginRight: 12,
    marginBottom: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.55)",
    backgroundColor: isDark ? "rgba(7,19,45,0.58)" : "rgba(255,252,246,0.62)",
    overflow: "hidden" as const,
  };
  const selected = (name: string) => selectedNames ? selectedNames.includes(name) : localSelected.has(name);
  const toggleSelected = (service: ShelfService) => {
    if (onQuickSelect) { onQuickSelect(service); return; }
    setLocalSelected((current) => {
      const next = new Set(current);
      if (next.has(service.name)) next.delete(service.name); else next.add(service.name);
      return next;
    });
  };
  const toggleFavorite = (name: string) => setFavorites((current) => {
    const next = new Set(current);
    if (next.has(name)) next.delete(name); else next.add(name);
    return next;
  });
  const openService = (service: ShelfService) => {
    if (showAll) {
      setShowAll(false);
      if (openDelay.current) clearTimeout(openDelay.current);
      openDelay.current = setTimeout(() => {
        if (onOpen) onOpen(service); else toggleSelected(service);
      }, 350);
      return;
    }
    if (onOpen) onOpen(service); else toggleSelected(service);
  };

  const categoryTabs = (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ alignSelf: "center", maxWidth: "100%", borderBottomWidth: 1, borderBottomColor: accent }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 2, alignItems: "flex-end" }}>
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          return <TouchableOpacity
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{ height: 43, paddingHorizontal: 15, justifyContent: "center", marginBottom: -1, borderTopWidth: active ? 1 : 0, borderLeftWidth: active ? 1 : 0, borderRightWidth: active ? 1 : 0, borderColor: accent, borderTopLeftRadius: 12, borderTopRightRadius: 12, backgroundColor: active ? (isDark ? "rgba(7,19,45,0.9)" : "rgba(255,252,246,0.9)") : "transparent" }}
          ><Text style={{ color: active ? accent : isDark ? "#C6D2E1" : "#3E3540", fontWeight: active ? "700" : "500", fontSize: 13 }}>{tab.label}</Text></TouchableOpacity>;
        })}
      </ScrollView>
  );

  const card = (service: ShelfService) => {
    return (
      <View key={service.name} style={cardSurface}>
      <View className="aspect-square rounded-[14px] border border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark" style={{ justifyContent: "center", alignItems: "center" }}>
        <TouchableOpacity onPress={() => openService(service)} accessibilityRole="button" accessibilityLabel={`Open ${service.name}`} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <ServiceCardArtwork service={service} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => onFavorite ? onFavorite(service) : toggleFavorite(service.name)} accessibilityRole="button" accessibilityLabel={`${favorites.has(service.name) ? "Remove" : "Add"} ${service.name} ${favorites.has(service.name) ? "from" : "to"} favorites`} style={{ position: "absolute", right: 7, top: 7, width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: isDark ? "rgba(7,19,45,0.9)" : "rgba(255,252,246,0.9)" }}><FontAwesome5 name="heart" size={15} solid={favorites.has(service.name)} color={favorites.has(service.name) ? accent : isDark ? "#C6D2E1" : "#5C4033"} /></TouchableOpacity>
        <TouchableOpacity onPress={() => openService(service)} accessibilityRole="button" accessibilityLabel={onOpen ? `Open ${service.name} details` : `${selected(service.name) ? "Remove" : "Add"} ${service.name}`} style={{ position: "absolute", right: 7, bottom: -13, width: 34, height: 34, borderRadius: 10, borderWidth: 1.5, borderColor: accent, alignItems: "center", justifyContent: "center", backgroundColor: isDark ? "#07132D" : "#FFFCF6", elevation: 3 }}><FontAwesome5 name={selected(service.name) ? "check" : "plus"} size={15} color={accent} /></TouchableOpacity>
      </View>
      <View style={{ marginTop: 19, paddingHorizontal: 8, alignItems: "flex-start" }}><Text className="overflow-hidden rounded-md bg-green-700 px-2 py-1 text-[11px] font-bold text-white">From ₹{service.baseHourlyRate}/hr</Text></View>
      <TouchableOpacity onPress={() => openService(service)} style={{ paddingHorizontal: 8 }}><Text numberOfLines={2} className="mt-2 text-sm font-bold text-textLight dark:text-textDark">{service.name}</Text></TouchableOpacity>
      {service.ratingCount != null && <Text style={{ paddingHorizontal: 8 }} className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">{service.ratingCount > 0 ? `★ ${Number(service.ratingAvg || 0).toFixed(1)} (${service.ratingCount})` : "No reviews yet"}</Text>}
      <Text numberOfLines={1} style={{ paddingHorizontal: 8 }} className="mt-1 text-xs text-mutedLight dark:text-mutedDark">1 hr min • At Home</Text>
      </View>
    );
  };

  const seeAllCard = (label = "See All") => (
    <TouchableOpacity
      key="see-all"
      onPress={() => setShowAll((current) => !current)}
      accessibilityRole="button"
      accessibilityLabel={label === "See All" ? `See all ${tabs.find((tab) => tab.id === activeTab)?.label || "services"}` : label}
      style={[cardSurface, { alignItems: "center", justifyContent: "center" }]}
    >
      <FontAwesome5 name={label === "See All" ? "th-large" : "chevron-up"} size={26} color={isDark ? "#e08b65" : "#5C4033"} />
      <Text style={{ marginTop: 12, fontSize: 15, fontWeight: "700", color: isDark ? "#e08b65" : "#5C4033" }}>{label}</Text>
    </TouchableOpacity>
  );

  return <View className="mb-6">
    <View style={{ alignItems: "center" }}>{categoryTabs}</View>
    <View style={{ marginTop: 10, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.55)", overflow: "hidden", backgroundColor: isDark ? "rgba(7,19,45,0.60)" : "rgba(255,252,246,0.56)" }}>
      <BlurView intensity={isDark ? 45 : 30} tint={isDark ? "dark" : "light"} blurMethod="dimezisBlurViewSdk31Plus" pointerEvents="none" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={isDark ? ["rgba(1,8,28,0.66)", "rgba(16,32,71,0.14)"] : ["rgba(92,64,51,0.28)", "rgba(255,252,246,0.10)"]} pointerEvents="none" style={StyleSheet.absoluteFill} />
      {embedded && showAll
        ? <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around", paddingTop: 16, paddingHorizontal: 10 }}>{filtered.map(card)}{seeAllCard("Show Less")}</View>
        : <ScrollView key={activeTab} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: 6, paddingLeft: 12 }}>{filtered.map(card)}{seeAllCard()}</ScrollView>}
    </View>
    {!embedded && <Modal visible={showAll} animationType="slide" onRequestClose={() => setShowAll(false)}>
      <SafeAreaView className="flex-1 bg-transparent"><GradientBackdrop />
        <View className="flex-row items-center justify-between px-5 pb-3 pt-4"><Text className="text-xl font-bold text-white">{tabs.find((tab) => tab.id === activeTab)?.label}</Text><TouchableOpacity onPress={() => setShowAll(false)}><Text className="font-bold text-white">Close</Text></TouchableOpacity></View>
        <View style={{ marginHorizontal: 12, alignItems: "center" }}>{categoryTabs}</View>
        <View style={{ flex: 1, margin: 12, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.55)", overflow: "hidden", backgroundColor: isDark ? "rgba(7,19,45,0.60)" : "rgba(255,252,246,0.56)" }}>
          <BlurView intensity={isDark ? 45 : 30} tint={isDark ? "dark" : "light"} blurMethod="dimezisBlurViewSdk31Plus" pointerEvents="none" style={StyleSheet.absoluteFill} />
          <LinearGradient colors={isDark ? ["rgba(1,8,28,0.66)", "rgba(16,32,71,0.14)"] : ["rgba(92,64,51,0.28)", "rgba(255,252,246,0.10)"]} pointerEvents="none" style={StyleSheet.absoluteFill} />
          <ScrollView key={`grid-${activeTab}`} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-around", paddingTop: 18, paddingHorizontal: 12, paddingBottom: 36 }}>{filtered.map(card)}</ScrollView>
        </View>
      </SafeAreaView>
    </Modal>}
  </View>;
}
