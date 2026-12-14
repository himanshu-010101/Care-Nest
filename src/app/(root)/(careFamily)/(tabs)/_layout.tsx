import { TabIcon } from "@/components/TabIcon";
import { SwipeableTabs } from "@/components/SwipeableTabs";
import { BlurView } from "expo-blur";
import { Tabs, useSegments } from "expo-router";
import { useColorScheme } from "nativewind";
import { Platform, StyleSheet, View } from "react-native";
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

  const activeColor = isAndroid && !isDark ? "#FFFFFF" : isDark ? "#FDF6E9" : "#5C4033";
  const inactiveColor = isAndroid && !isDark ? "#B9D4F5" : isDark ? "#9DAAB9" : "#7A7D84";
  const backgroundColor = isDark ? "rgba(7, 19, 45, 0.78)" : "rgba(255, 252, 246, 0.78)";

  return (
    <SwipeableTabs
      routes={CARE_FAMILY_TAB_ROUTES}
      activeIndex={activeIndex}
      style={{ flex: 1 }}
    >
      <Tabs
        screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarBackground: () => isAndroid && !isDark
          ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "#123F80" }]} />
          : <BlurView intensity={60} tint={isDark ? "dark" : "light"} blurMethod="dimezisBlurViewSdk31Plus" style={StyleSheet.absoluteFill} />,
        ...(isAndroid ? { sceneStyle: { backgroundColor: "transparent" } } : {}),
        tabBarStyle: {
          backgroundColor: isAndroid ? "transparent" : backgroundColor,
          borderColor: "rgba(255, 255, 255, 0.52)",
          borderWidth: 1,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          height: 64 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 7,
          overflow: "hidden",
          ...(isAndroid ? {
            position: "absolute" as const,
            left: 0,
            right: 0,
            bottom: 0,
            width: "100%" as const,
            marginHorizontal: 0,
            marginBottom: 0,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            borderBottomWidth: 0,
            elevation: 0,
            shadowOpacity: 0,
          } : {}),
        },
        tabBarItemStyle: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 0 },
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
