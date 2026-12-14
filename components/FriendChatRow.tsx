import { Image } from "expo-image";
import { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";

type Props = {
  name: string;
  avatarUrl?: string | null;
  lastMessage?: string | null;
  onPress: () => void;
};

export function FriendChatRow({ name, avatarUrl, lastMessage, onPress }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl);

  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open chat with ${name}`}
      className="mx-5 mb-3 flex-row items-center rounded-2xl bg-surfaceLight px-4 py-2 dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark"
    >
      <View className="mr-3 h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-brown/15 dark:bg-orangeRed/20">
        {showImage && avatarUrl ? (
          <Image
            source={{ uri: avatarUrl }}
            style={{ width: 48, height: 48 }}
            contentFit="cover"
            onError={() => setFailedUrl(avatarUrl)}
          />
        ) : (
          <Text className="text-lg font-bold text-brown dark:text-orangeRed">{name.trim().charAt(0).toUpperCase() || "?"}</Text>
        )}
      </View>
      <View className="min-h-14 flex-1 justify-center py-2">
        <Text numberOfLines={1} className="text-base font-semibold text-textLight dark:text-textDark">{name}</Text>
        <Text numberOfLines={1} className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{lastMessage || "No messages yet"}</Text>
      </View>
    </TouchableOpacity>
  );
}
