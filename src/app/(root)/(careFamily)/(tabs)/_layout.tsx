import { TabIcon } from "@/components/TabIcon";
import { SwipeableTabs } from "@/components/SwipeableTabs";
import { GradientBackdrop } from "@/components/GradientBackdrop";
import { BlurView } from "expo-blur";
import { Tabs, useSegments } from "expo-router";
import { useColorScheme } from "nativewind";
import { useRef } from "react";
import { Platform, Pressable, StyleSheet, type HostInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const CARE_FAMILY_TAB_ROUTES = [
  "/(root)/(careFamily)/(tabs)/(main)/dashboard",
  "/(root)/(careFamily)/(tabs)/(main)/jobs",
  "/(root)/(careFamily)/(tabs)/(main)/groups",
  "/(root)/(careFamily)/(tabs)/careProfile",
] as const;

export default function CareFamilyTabLayout() {
  const segments = useSegments();
  const activeSegment = segments[segments.length - 1];
  const activeIndex = CARE_FAMILY_TAB_ROUTES.findIndex((route) =>
    route.endsWith(`/${activeSegment}`),
  );
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const isDark = colorScheme === "dark";
  const isAndroid = Platform.OS === "android";
  const backdropRef = useRef<HostInstance | null>(null);

  const activeColor = isDark ? "#FDF6E9" : "#3F352F";
  const inactiveColor = isDark ? "#9DAAB9" : "#69727D";
  const backgroundColor = isDark ? "rgba(7, 19, 45, 0.78)" : "rgba(226, 230, 236, 0.42)";

  return (
    <SwipeableTabs
      routes={CARE_FAMILY_TAB_ROUTES}
      activeIndex={activeIndex}
      style={{ flex: 1, ...(isAndroid ? { backgroundColor: "transparent" } : {}) }}
    >
      {isAndroid && <GradientBackdrop targetRef={backdropRef} />}
      <Tabs
        screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarBackground: () => isAndroid
          ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "transparent", elevation: 0, shadowOpacity: 0, overflow: "hidden" }]}>
              <BlurView intensity={60} tint={isDark ? "dark" : "light"} blurTarget={backdropRef} blurMethod="dimezisBlurViewSdk31Plus" style={StyleSheet.absoluteFill} />
              {!isDark && <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(235, 238, 242, 0.42)" }]} />}
            </View>
          : <BlurView intensity={60} tint={isDark ? "dark" : "light"} blurMethod="dimezisBlurViewSdk31Plus" style={StyleSheet.absoluteFill} />,
        ...(isAndroid ? { sceneStyle: { backgroundColor: "transparent", elevation: 0, shadowOpacity: 0 } } : {}),
        tabBarStyle: {
          backgroundColor: isAndroid ? "transparent" : backgroundColor,
          borderColor: "rgba(255, 255, 255, 0.52)",
          borderWidth: 1,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          height: isAndroid ? 54 : 64 + insets.bottom,
          marginBottom: isAndroid ? Math.max(insets.bottom, 10) + 8 : 0,
          paddingBottom: isAndroid ? 7 : Math.max(insets.bottom, 6),
          paddingTop: 7,
          overflow: "hidden",
          ...(isAndroid ? {
            position: "absolute" as const,
            left: 24,
            right: 24,
            bottom: 0,
            marginHorizontal: 0,
            marginBottom: Math.max(insets.bottom, 10) + 8,
            paddingHorizontal: 8,
            borderBottomLeftRadius: 22,
            borderBottomRightRadius: 22,
            borderBottomWidth: 1,
            elevation: 0,
            shadowOpacity: 0,
          } : {}),
        },
        tabBarItemStyle: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 0 },
        tabBarButton: isAndroid
          ? (props) => (
              <Pressable
                {...props}
                ref={undefined}
                onPress={props.onPress as React.ComponentProps<typeof Pressable>["onPress"]}
                style={[props.style, { justifyContent: "center", paddingVertical: 0 }]}
              />
            )
          : undefined,
        tabBarIconStyle: { marginTop: 1, marginBottom: 0 },
        tabBarLabelPosition: "below-icon",
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginTop: 2,
          textAlign: "center",
          includeFontPadding: false,
        },
        animation: "shift",
        }}
      >
      {/* Grouped core care family tabs */}
      <Tabs.Screen
        name="(main)/dashboard"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={20}
              activeName="th-large"
              inactiveName="th-large"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="(main)/jobs"
        options={{
          title: "Jobs",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={20}
              activeName="briefcase"
              inactiveName="briefcase"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="(main)/groups"
        options={{
          title: "Groups",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} color={color} size={20} activeName="users" inactiveName="users" />
          ),
        }}
      />

      {/* Profile tab placed at the last with a distinct transition effect */}
      <Tabs.Screen
        name="careProfile"
        options={{
          title: "Profile",
          animation: "fade",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={20}
              activeName="user"
              inactiveName="user"
            />
          ),
        }}
      />
      </Tabs>
    </SwipeableTabs>
  );
}
