import { TabIcon } from "@/components/TabIcon";
import { Tabs } from "expo-router";
import { useColorScheme } from "nativewind";

export default function CareFamilyTabLayout() {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  const activeColor = isDark ? "#e08b65" : "#5C4033";
  const inactiveColor = "#8E939C";
  const backgroundColor = isDark ? "#01081c" : "#FDF6E9";
  const borderColor = isDark ? "#102047" : "#E5DFD5";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor,
          borderTopColor: borderColor,
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginTop: -2,
        },
        animation: "shift",
      }}
    >
      {/* Grouped core care family tabs */}
      <Tabs.Screen
        name="(main)/dashboard"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size ?? 22}
              activeName="grid"
              inactiveName="grid-outline"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="(main)/jobs"
        options={{
          title: "Jobs",
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size ?? 22}
              activeName="briefcase"
              inactiveName="briefcase-outline"
            />
          ),
        }}
      />

      {/* Profile tab placed at the last with a distinct transition effect */}
      <Tabs.Screen
        name="careProfile"
        options={{
          title: "Profile",
          animation: "fade",
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size ?? 22}
              activeName="person-circle"
              inactiveName="person-circle-outline"
              isProfile
            />
          ),
        }}
      />
    </Tabs>
  );
}
