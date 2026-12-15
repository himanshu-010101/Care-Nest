import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { Text, TouchableOpacity, View } from "react-native";

type Props = {
  title: string;
  subtitle: string;
  timeLabel?: string | null;
  completed?: boolean;
  onPress: () => void;
};

export function GroupChatRow({ title, subtitle, timeLabel, completed = false, onPress }: Props) {
  const initial = title.trim().charAt(0).toUpperCase() || "?";
  const completedColors = completed
    ? "border-gray-300 bg-gray-100 dark:border-gray-700 dark:bg-gray-900/70"
    : "border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark";

  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${title} chat`}
      className={`mx-5 mb-3 flex-row items-center rounded-2xl border px-4 py-2 ${completedColors}`}
    >
      <View className={`mr-3 h-12 w-12 items-center justify-center rounded-full ${completed ? "bg-gray-200 dark:bg-gray-800" : "bg-brown/15 dark:bg-orangeRed/20"}`}>
        <Text className={`text-lg font-bold ${completed ? "text-gray-500 dark:text-gray-400" : "text-brown dark:text-orangeRed"}`}>{initial}</Text>
      </View>
      <View className="min-h-14 flex-1 flex-row items-center justify-between py-2">
        <View className="flex-1 pr-3">
          <Text numberOfLines={1} className={`text-base font-semibold ${completed ? "text-gray-600 dark:text-gray-300" : "text-textLight dark:text-textDark"}`}>{title}</Text>
          <Text numberOfLines={1} className={`mt-1 text-xs ${completed ? "text-gray-500 dark:text-gray-400" : "text-mutedLight dark:text-mutedDark"}`}>{subtitle}</Text>
          {timeLabel ? <Text numberOfLines={1} ellipsizeMode="tail" className={`mt-1 text-xs font-semibold ${completed ? "text-gray-500 dark:text-gray-400" : "text-brown dark:text-orangeRed"}`}>{timeLabel}</Text> : null}
        </View>
        <FontAwesome5 name="chevron-right" size={15} color={completed ? "#9CA3AF" : "#8E939C"} />
      </View>
    </TouchableOpacity>
  );
}
