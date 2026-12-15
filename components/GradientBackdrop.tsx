import { BlurTargetView, BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useColorScheme } from "nativewind";
import { type RefObject, useRef } from "react";
import { StyleSheet, type HostInstance, View } from "react-native";

/** Screen-wide gradient, blur, and tint. Screen content is rendered after this layer. */
export function GradientBackdrop({ targetRef: externalTargetRef }: { targetRef?: RefObject<HostInstance | null> } = {}) {
  const { colorScheme } = useColorScheme();
  const targetRef = useRef<HostInstance | null>(null);
  const blurTarget = externalTargetRef || targetRef;
  const isDark = colorScheme === "dark";

  return (
    <>
      <BlurTargetView ref={blurTarget} pointerEvents="none" style={StyleSheet.absoluteFill}>
        <LinearGradient
          colors={isDark
            ? ["#01081c", "#102047", "#C6D2E1"] as const
            : ["#5C4033", "#F5E5C9", "#FDF6E9"] as const}
          locations={[0, 0.58, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      </BlurTargetView>
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={isDark ? 55 : 25}
        tint="dark"
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, {
          backgroundColor: isDark ? "rgba(1, 8, 28, 0.20)" : "rgba(92, 64, 51, 0.08)",
        }]}
      />
    </>
  );
}
