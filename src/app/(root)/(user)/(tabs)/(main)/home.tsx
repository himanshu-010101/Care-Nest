import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceShelf, type ShelfService } from "@/components/ServiceShelf";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import {
  matchesProviderSearch,
  SERVICE_CATALOG,
  SERVICE_CATEGORIES,
  type ServiceCategoryId,
} from "@/lib/serviceCatalog";
import { useUser } from "@clerk/expo";
import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useMemo, useState } from "react";
import {
  Image,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UserHomeScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(user)/(tabs)/(main)/home" },
      { path: "/(root)/(user)/(tabs)/(main)/search" },
      { path: "/(root)/(user)/(tabs)/(main)/group" },
      { path: "/(root)/(user)/(tabs)/(main)/bookings" },
      { path: "/(root)/(user)/(tabs)/userProfile" },
    ],
    "/(root)/(user)/(tabs)/(main)/home",
  );
  const { user } = useUser();
  const supabase = useSupabase();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  const appNameSource = isDark
    ? require("@/assets/images/appNameLight.png")
    : require("@/assets/images/appNameDark.png");

  const [address, setAddress] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [nearbyProviders, setNearbyProviders] = useState<
    {
      id: string;
      name: string;
      bio: string | null;
      skills: string[];
      services: string[];
    }[]
  >([]);
  const [hasSearchLocation, setHasSearchLocation] = useState(false);
  const matchingProviders = useMemo(
    () =>
      searchQuery.trim()
        ? nearbyProviders
            .filter((provider) => matchesProviderSearch(provider, searchQuery))
            .slice(0, 3)
        : [],
    [nearbyProviders, searchQuery],
  );
  const matchingServices = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return [];
    return SERVICE_CATALOG.filter((service) => {
      const category = SERVICE_CATEGORIES.find(
        (item) => item.id === service.categoryId,
      );
      return [
        service.name,
        service.description,
        ...service.tags,
        category?.name,
        category?.shortName,
      ].some((value) => value?.toLocaleLowerCase().includes(query));
    }).slice(0, 4);
  }, [searchQuery]);
  const openSearch = (
    category?: ServiceCategoryId,
    service?: string,
    query?: string,
  ) =>
    router.push({
      pathname: "/(root)/(user)/(tabs)/(main)/search",
      params: {
        ...(category ? { category } : {}),
        ...(service ? { service } : {}),
        ...(query ? { q: query } : {}),
      },
    });

  useEffect(() => {
    let isMounted = true;
    async function fetchAddress() {
      if (!user?.id) return;
      try {
        const { data: addrData } = await supabase
          .from("addresses")
          .select("address_line, landmark, city, state, pincode")
          .eq("user_id", user.id)
          .order("is_default", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (addrData && isMounted) {
          const parts = [
            addrData.address_line,
            addrData.landmark,
            addrData.city,
            addrData.state,
          ].filter(Boolean);
          if (parts.length > 0) {
            setAddress(parts.join(", "));
            return;
          }
        }

        const { data: profData } = await supabase
          .from("profiles")
          .select("address_line, city, state")
          .eq("id", user.id)
          .maybeSingle();

        if (profData && isMounted) {
          const parts = [
            profData.address_line,
            profData.city,
            profData.state,
          ].filter(Boolean);
          if (parts.length > 0) {
            setAddress(parts.join(", "));
            return;
          }
        }
        const { data: circles } = await supabase.rpc("get_my_care_circles");
        const circleAddress = circles?.[0]?.service_address;
        if (typeof circleAddress === "string" && circleAddress && isMounted) {
          setAddress(circleAddress);
        }
      } catch (e) {
        console.warn("Could not load user address:", e);
      }
    }
    fetchAddress();
    return () => {
      isMounted = false;
    };
  }, [user?.id, supabase]);

  useEffect(() => {
    let mounted = true;
    async function loadNearbyProviders() {
      if (!user?.id) return;
      const { data: circles } = await supabase.rpc("get_my_care_circles");
      const circle = circles?.find(
        (item) =>
          typeof item.latitude === "number" &&
          typeof item.longitude === "number",
      );
      let latitude = circle?.latitude;
      let longitude = circle?.longitude;
      if (typeof latitude !== "number" || typeof longitude !== "number") {
        const { data: profile } = await supabase
          .from("profiles")
          .select("latitude, longitude")
          .eq("id", user.id)
          .maybeSingle();
        latitude = profile?.latitude;
        longitude = profile?.longitude;
      }
      if (typeof latitude !== "number" || typeof longitude !== "number") return;
      if (mounted) setHasSearchLocation(true);
      const { data } = await supabase.rpc("search_service_providers", {
        p_latitude: latitude,
        p_longitude: longitude,
      });
      if (mounted)
        setNearbyProviders(
          (data || []).map((provider) => ({
            id: String(provider.id),
            name: String(provider.name || "Provider"),
            bio: typeof provider.bio === "string" ? provider.bio : null,
            skills: Array.isArray(provider.skills) ? provider.skills : [],
            services: Array.isArray(provider.service_names)
              ? provider.service_names
              : [],
          })),
        );
    }
    void loadNearbyProviders().catch((loadError) =>
      console.warn("Could not load nearby providers", loadError),
    );
    return () => {
      mounted = false;
    };
  }, [supabase, user?.id]);

  const userName =
    user?.fullName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.firstName ||
    "CareNest Member";

  const userAddress =
    address ||
    (user?.unsafeMetadata?.city as string) ||
    "Add care delivery address";

  const featuredFamilies = [
    {
      name: "The Sharma Care Network",
      rating: "4.9",
      reviews: 124,
      specialty: "Comprehensive Elderly & Memory Care",
      rate: "₹450/hr",
      distance: "1.8 miles away",
    },
    {
      name: "ComfortNest Caregivers",
      rating: "4.8",
      reviews: 89,
      specialty: "Physical Assistance & Daily Companion",
      rate: "₹350/hr",
      distance: "2.5 miles away",
    },
    {
      name: "Evergreen Family Haven",
      rating: "5.0",
      reviews: 47,
      specialty: "Post-Operative & Mobility Support",
      rate: "₹500/hr",
      distance: "3.1 miles away",
    },
  ];

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabSwipe.panHandlers}
    >
      <GradientBackdrop />
      <ScrollView
        contentContainerClassName="px-5 pt-4 pb-12"
        showsVerticalScrollIndicator={false}
      >
        {/* Header: App Logo Name Image */}
        <View className="flex-row items-center justify-between mb-3">
          <Image
            source={appNameSource}
            className="h-8 w-36"
            resizeMode="contain"
          />
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() =>
              router.push("/(root)/(user)/(tabs)/userProfile" as any)
            }
            className="h-10 w-10 rounded-full bg-white/15 items-center justify-center border border-white/40"
          >
            <Ionicons name="person" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* User Name & Address */}
        <View className="mb-5">
          <Text className="text-2xl font-extrabold text-white tracking-tight">
            Hello, {userName}
          </Text>
          <View className="flex-row items-center mt-1">
            <Ionicons name="location-sharp" size={15} color="#FFFFFF" />
            <Text
              className="text-xs font-semibold text-white/80 ml-1 flex-1"
              numberOfLines={1}
            >
              {userAddress}
            </Text>
          </View>
        </View>

        {/* Search services and providers */}
        <View className="h-10 flex-row items-center bg-surfaceLight dark:bg-surfaceDark border rounded-2xl px-3 mb-2 shadow-sm border-surfaceBorderLight dark:border-surfaceBorderDark">
          <FontAwesome5
            name="search"
            size={15}
            color={isDark ? "#e08b65" : "#5C4033"}
          />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={() =>
              openSearch(undefined, undefined, searchQuery.trim())
            }
            returnKeyType="search"
            placeholder="Search services, salons, providers..."
            placeholderTextColor="#8E939C"
            className="text-textLight dark:text-textDark text-sm ml-3 flex-1"
            accessibilityLabel="Search services and providers"
          />
          <TouchableOpacity
            onPress={() => openSearch(undefined, undefined, searchQuery.trim())}
            accessibilityLabel="Show provider search results"
          >
            <FontAwesome5
              name="arrow-right"
              size={15}
              color={isDark ? "#e08b65" : "#5C4033"}
            />
          </TouchableOpacity>
        </View>
        {searchQuery.trim() ? (
          <View className="mb-6 rounded-2xl bg-surfaceLight dark:bg-surfaceDark border p-2 border-surfaceBorderLight dark:border-surfaceBorderDark">
            {matchingServices.map((service) => (
              <TouchableOpacity
                key={service.name}
                onPress={() => openSearch(service.categoryId, service.name)}
                className="px-3 py-2.5"
              >
                <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                  {service.name}
                </Text>
                <Text className="text-xs text-mutedLight dark:text-mutedDark">
                  {
                    SERVICE_CATEGORIES.find(
                      (category) => category.id === service.categoryId,
                    )?.shortName
                  }
                </Text>
              </TouchableOpacity>
            ))}
            {!hasSearchLocation && matchingServices.length === 0 && (
              <Text className="px-3 py-2 text-xs text-mutedLight dark:text-mutedDark">
                Choose a location in Search to find nearby providers.
              </Text>
            )}
            {matchingProviders.length > 0 && (
              <Text className="px-3 pt-3 text-[11px] font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
                Nearby providers
              </Text>
            )}
            {matchingProviders.map((provider) => (
              <TouchableOpacity
                key={provider.id}
                onPress={() =>
                  router.push({
                    pathname: "/(root)/(user)/provider/[id]",
                    params: { id: provider.id },
                  })
                }
                className="px-3 py-2.5"
              >
                <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                  {provider.name}
                </Text>
                <Text
                  numberOfLines={1}
                  className="text-xs text-mutedLight dark:text-mutedDark"
                >
                  {provider.services.join(" · ") ||
                    provider.bio ||
                    "View provider"}
                </Text>
              </TouchableOpacity>
            ))}
            {hasSearchLocation &&
              matchingServices.length === 0 &&
              matchingProviders.length === 0 && (
                <Text className="px-3 py-2 text-xs text-mutedLight dark:text-mutedDark">
                  No nearby matches for this search.
                </Text>
              )}
            <TouchableOpacity
              onPress={() =>
                openSearch(undefined, undefined, searchQuery.trim())
              }
              className="px-3 py-2"
            >
              <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                Search all providers for “{searchQuery.trim()}”
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="mb-4" />
        )}

        {/* Active Care Reminder Card */}
        <View className="mb-6 rounded-3xl border border-surfaceBorderLight bg-brown/90 p-5 shadow-xl dark:border-surfaceBorderDark dark:bg-navy/90">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center">
              <View className="h-2 w-2 rounded-full bg-green-400 mr-2" />
              <Text className="text-xs uppercase tracking-wider font-bold text-white/80">
                Next Scheduled Session
              </Text>
            </View>
            <Text className="text-xs font-semibold text-white/90 bg-white/20 dark:bg-orangeRed/25 px-2.5 py-1 rounded-full">
              Tomorrow, 10:00 AM
            </Text>
          </View>
          <Text className="text-xl font-bold text-white mb-1">
            Comfort Care Companion
          </Text>
          <Text className="text-sm text-white/80 mb-4">
            With Caregiver David M. • 3 hours
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(user)/(tabs)/(main)/bookings")}
            className="bg-[#FDF6E9] dark:bg-actionDark py-2.5 px-4 rounded-full self-start shadow-sm"
          >
            <Text className="text-xs font-bold text-brown dark:text-textDark">
              View Booking Details
            </Text>
          </TouchableOpacity>
        </View>

        <ServiceShelf
          onOpen={(service: ShelfService) =>
            openSearch(
              SERVICE_CATEGORIES.some(
                (category) => category.id === service.categoryId,
              )
                ? (service.categoryId as ServiceCategoryId)
                : undefined,
              SERVICE_CATALOG.some((item) => item.name === service.name)
                ? service.name
                : undefined,
              SERVICE_CATALOG.some((item) => item.name === service.name)
                ? undefined
                : service.name,
            )
          }
        />

        {/* Top Care Families */}
        <View className="mb-6">
          <View className="mb-3 flex-row items-center justify-between rounded-xl border border-surfaceBorderLight bg-surfaceLight px-3 py-2 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-lg font-bold text-textLight dark:text-textDark">
              Recommended Care Families
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(root)/(user)/(tabs)/(main)/search")}
            >
              <Text className="text-xs font-semibold text-brown dark:text-orangeRed">
                See All
              </Text>
            </TouchableOpacity>
          </View>

          {featuredFamilies.map((fam, idx) => (
            <View
              key={idx}
              className="bg-surfaceLight dark:bg-surfaceDark rounded-2xl p-4 border mb-3 shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark"
            >
              <View className="flex-row justify-between items-start mb-1">
                <Text className="font-bold text-base text-textLight dark:text-textDark flex-1">
                  {fam.name}
                </Text>
                <View className="flex-row items-center bg-amber-100/90 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/50 px-2 py-0.5 rounded-md">
                  <Text className="text-xs font-bold text-amber-600 dark:text-amber-400">
                    ★ {fam.rating}
                  </Text>
                  <Text className="text-[10px] text-mutedLight dark:text-mutedDark ml-1">
                    ({fam.reviews})
                  </Text>
                </View>
              </View>
              <Text className="text-xs text-mutedLight dark:text-mutedDark mb-3">
                {fam.specialty}
              </Text>
              <View className="flex-row items-center justify-between pt-2 border-t border-brown/20 dark:border-orangeRed/25">
                <Text className="text-xs font-semibold text-mutedLight dark:text-mutedDark">
                  {fam.distance}
                </Text>
                <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                  {fam.rate}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
