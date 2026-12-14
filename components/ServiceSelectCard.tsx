import { ServiceIcon } from "@/components/ServiceIcon";
import { getCatalogService } from "@/lib/serviceCatalog";
import { Text, TouchableOpacity, View } from "react-native";

export function ServiceSelectCard({ name, rate, ratingAvg, ratingCount, selected, onPress }: { name: string; rate?: number; ratingAvg?: number; ratingCount?: number; selected: boolean; onPress: () => void }) {
  const service = getCatalogService(name);
  return <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} className={`mb-2 flex-row items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark ${selected ? "border-brown dark:border-orangeRed" : ""}`}>
    <View className="h-11 w-11 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/20"><ServiceIcon name={service?.icon || "heart"} size={18} /></View>
    <View className="mx-3 w-px self-stretch bg-white/50" />
    <View className="flex-1"><Text className="text-sm font-bold text-textLight dark:text-textDark">{name}</Text><Text numberOfLines={2} className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{service?.description || "Service"} · ~{service?.estimatedMinutes || 60} min</Text>{ratingCount != null && <Text className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">{ratingCount > 0 ? `★ ${Number(ratingAvg || 0).toFixed(1)} (${ratingCount} reviews)` : "No reviews yet"}</Text>}</View>
    {!!rate && <Text className="ml-2 text-xs font-bold text-brown dark:text-orangeRed">₹{rate}/hr</Text>}
  </TouchableOpacity>;
}
