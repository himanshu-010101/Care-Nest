import { useUser } from "@clerk/expo";
import { useState } from "react";
import { Image, Text, View } from "react-native";

export function UserAvatar({ size = 40 }: { size?: number }) {
  const { user } = useUser();
  const photoUrl = user?.hasImage ? user.imageUrl : null;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initials = (
    user?.fullName ||
    user?.primaryEmailAddress?.emailAddress ||
    "U"
  )
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.7)",
        backgroundColor: "rgba(92,64,51,0.45)",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {photoUrl && photoUrl !== failedUrl ? (
        <Image
          source={{ uri: photoUrl }}
          onError={() => setFailedUrl(photoUrl)}
          style={{ width: "100%", height: "100%" }}
          resizeMode="cover"
          accessibilityLabel="Profile photo"
        />
      ) : (
        <Text
          style={{
            color: "#FFFFFF",
            fontSize: Math.max(10, Math.round(size * 0.36)),
            fontWeight: "700",
            includeFontPadding: false,
          }}
        >
          {initials}
        </Text>
      )}
    </View>
  );
}
