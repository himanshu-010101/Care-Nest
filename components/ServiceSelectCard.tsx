import { ServiceIcon } from "@/components/ServiceIcon";
import { getCatalogService } from "@/lib/serviceCatalog";
import { useColorScheme } from "nativewind";
import { Text, TouchableOpacity, View } from "react-native";

type ServiceSelectCardProps = {
  name: string;
  rate?: number;
  ratingAvg?: number;
  ratingCount?: number;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function ServiceSelectCard({
  name,
  rate,
  ratingAvg,
  ratingCount,
  selected,
  disabled = false,
  onPress,
}: ServiceSelectCardProps) {
  const service = getCatalogService(name);
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      className="mb-2 flex-row items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark"
      style={{
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? (isDark ? "#F27446" : "#5C4033") : undefined,
        backgroundColor: selected
          ? isDark
            ? "rgba(199, 61, 23, 0.22)"
            : "rgba(92, 64, 51, 0.14)"
          : undefined,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <View className="h-11 w-11 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/20">
        <ServiceIcon name={service?.icon || "heart"} size={18} />
      </View>
      <View className="mx-3 w-px self-stretch bg-white/50" />
      <View className="flex-1">
        <Text className="text-sm font-bold text-textLight dark:text-textDark">
          {name}
        </Text>
        <Text
          numberOfLines={2}
          className="mt-1 text-xs text-mutedLight dark:text-mutedDark"
        >
          {service?.description || "Service"} · ~
          {service?.estimatedMinutes || 60} min
        </Text>
        {disabled ? (
          <Text className="mt-1 text-xs font-semibold text-mutedLight dark:text-mutedDark">
            Not offered by this member
          </Text>
        ) : null}
        {selected ? (
          <Text className="mt-1 text-xs font-bold text-brown dark:text-orangeRed">
            Selected
          </Text>
        ) : null}
        {ratingCount != null && !disabled ? (
          <Text className="mt-1 text-xs font-semibold text-brown dark:text-orangeRed">
            {ratingCount > 0
              ? `★ ${Number(ratingAvg || 0).toFixed(1)} (${ratingCount} reviews)`
              : "No reviews yet"}
          </Text>
        ) : null}
      </View>
      <View className="ml-2 items-end">
        {selected ? (
          <View className="mb-1 h-6 w-6 items-center justify-center rounded-full bg-brown dark:bg-orangeRed">
            <Text className="font-bold text-white">✓</Text>
          </View>
        ) : (
          <View className="mb-1 h-6 w-6 rounded-full border-2 border-brown/35 dark:border-orangeRed/45" />
        )}
        {rate ? (
          <Text className="text-xs font-bold text-brown dark:text-orangeRed">
            ₹{rate}/hr
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}
