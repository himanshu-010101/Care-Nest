import { Ionicons } from "@expo/vector-icons";
import React, { ComponentProps, useEffect } from "react";
import type { ColorValue } from "react-native";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

type IoniconsName = ComponentProps<typeof Ionicons>["name"];

interface TabIconProps {
  focused: boolean;
  color?: ColorValue | string | null;
  size?: number;
  activeName: IoniconsName;
  inactiveName: IoniconsName;
  isProfile?: boolean;
}

export function TabIcon({
  focused,
  color,
  size = 22,
  activeName,
  inactiveName,
  isProfile = false,
}: TabIconProps) {
  const tintColor = typeof color === "string" ? color : "#8E939C";

  const scale = useSharedValue(focused ? 1.12 : 1);
  const translateY = useSharedValue(focused ? -1.5 : 0);
  const pillOpacity = useSharedValue(focused ? 1 : 0);
  const pillScale = useSharedValue(focused ? 1 : 0.75);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.12 : 1, {
      damping: 14,
      stiffness: 220,
    });
    translateY.value = withSpring(focused ? -1.5 : 0, {
      damping: 14,
      stiffness: 220,
    });
    pillOpacity.value = withTiming(focused ? 1 : 0, { duration: 180 });
    pillScale.value = withSpring(focused ? 1 : 0.75, {
      damping: 15,
      stiffness: 200,
    });
  }, [focused, scale, translateY, pillOpacity, pillScale]);

  const animatedIconStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { translateY: translateY.value },
    ],
  }));

  const animatedPillStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
    transform: [{ scale: pillScale.value }],
  }));

  return (
    <View className="items-center justify-center relative min-w-[50px] h-[32px]">
      {/* Active page capsule pill background effect */}
      <Animated.View
        style={[
          animatedPillStyle,
          {
            backgroundColor:
              tintColor === "#e08b65"
                ? "rgba(224, 139, 101, 0.22)"
                : "rgba(92, 64, 51, 0.12)",
          },
        ]}
        className={`absolute inset-x-0.5 inset-y-0.5 rounded-full ${
          isProfile ? "border border-brown/40 dark:border-orangeRed/50" : ""
        }`}
      />

      {/* Animated icon (filled when active, outline when inactive) */}
      <Animated.View
        style={animatedIconStyle}
        className="items-center justify-center"
      >
        <Ionicons
          name={focused ? activeName : inactiveName}
          size={size}
          color={tintColor}
        />
      </Animated.View>
    </View>
  );
}
