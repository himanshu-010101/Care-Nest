import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { Text, TouchableOpacity, View } from "react-native";

type Props = {
  title: string;
  subtitle: string;
  timeLabel?: string | null;
  onPress: () => void;
};

export function GroupChatRow({ title, subtitle, timeLabel, onPress }: Props) {
  const initial = title.trim().charAt(0).toUpperCase() || "?";

  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${title} chat`}
      className="mx-5 mb-3 flex-row items-center rounded-2xl bg-surfaceLight px-4 py-2 dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark"
    >
      <View className="mr-3 h-12 w-12 items-center justify-center rounded-full bg-brown/15 dark:bg-orangeRed/20">
        <Text className="text-lg font-bold text-brown dark:text-orangeRed">{initial}</Text>
      </View>
      <View className="min-h-14 flex-1 flex-row items-center justify-between py-2">
        <View className="flex-1 pr-3">
          <Text numberOfLines={1} className="text-base font-semibold text-textLight dark:text-textDark">{title}</Text>
          <Text numberOfLines={1} className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{subtitle}</Text>
          {timeLabel ? <Text numberOfLines={1} ellipsizeMode="tail" className="mt-1 text-xs font-semibold text-brown dark:text-orangeRed">{timeLabel}</Text> : null}
        </View>
        <FontAwesome5 name="chevron-right" size={15} color="#8E939C" />
      </View>
    </TouchableOpacity>
  );
}
