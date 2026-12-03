import { TabIcon } from "@/components/TabIcon";
import { Tabs } from "expo-router";
import { useColorScheme } from "nativewind";

export default function UserTabLayout() {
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
      {/* Grouped core user tabs */}
      <Tabs.Screen
        name="(main)/home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size ?? 22}
              activeName="home"
              inactiveName="home-outline"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="(main)/search"
        options={{
          title: "Search",
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size ?? 22}
              activeName="search"
              inactiveName="search-outline"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="(main)/group"
        options={{
          title: "Group",
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size ?? 22}
              activeName="people"
              inactiveName="people-outline"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="(main)/bookings"
        options={{
          title: "Bookings",
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size ?? 22}
              activeName="calendar"
              inactiveName="calendar-outline"
            />
          ),
        }}
      />

      {/* Profile tab placed at the last with a distinct transition effect */}
      <Tabs.Screen
        name="userProfile"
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
