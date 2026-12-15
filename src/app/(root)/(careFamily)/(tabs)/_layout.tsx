import { TabIcon } from "@/components/TabIcon";
import { SwipeableTabs } from "@/components/SwipeableTabs";
import { GradientBackdrop } from "@/components/GradientBackdrop";
import { BlurTargetView, BlurView } from "expo-blur";
import { Tabs, useSegments } from "expo-router";
import { useRef, type ComponentRef } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUser } from "@clerk/expo";

const CARE_FAMILY_TAB_ROUTES = [
  "/(root)/(careFamily)/(tabs)/(main)/dashboard",
  "/(root)/(careFamily)/(tabs)/(main)/jobs",
  "/(root)/(careFamily)/(tabs)/(main)/groups",
  "/(root)/(careFamily)/(tabs)/(main)/charts",
  "/(root)/(careFamily)/(tabs)/careProfile",
] as const;

export default function CareFamilyTabLayout() {
  const { user } = useUser();
  const segments = useSegments();
  const activeSegment = segments[segments.length - 1];
  const activeIndex = CARE_FAMILY_TAB_ROUTES.findIndex((route) =>
    route.endsWith(`/${activeSegment}`),
  );
  const insets = useSafeAreaInsets();
  const isAndroid = Platform.OS === "android";
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);

  const activeColor = "#FDF6E9";
  const inactiveColor = "#D0DCEB";
  const backgroundColor = "rgba(7, 19, 45, 0.25)";
  const bottomMargin = isAndroid ? Math.max(insets.bottom, 10) + 8 : 50;

  return (
    <View style={{ flex: 1, backgroundColor: "transparent" }}>
      <BlurTargetView
        ref={blurTargetRef}
        style={{ flex: 1, backgroundColor: "transparent" }}
      >
        {isAndroid && <GradientBackdrop />}
        <SwipeableTabs
          routes={CARE_FAMILY_TAB_ROUTES}
          activeIndex={activeIndex}
          style={{ flex: 1, backgroundColor: "transparent" }}
        >
          <Tabs
            screenOptions={{
              headerShown: false,
              tabBarHideOnKeyboard: true,
              tabBarActiveTintColor: activeColor,
              tabBarInactiveTintColor: inactiveColor,
              tabBarBackground: () => (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      borderRadius: 22,
                      overflow: "hidden",
                      elevation: 0,
                      shadowOpacity: 0,
                    },
                  ]}
                >
                  <BlurView
                    intensity={42}
                    tint="dark"
                    {...(isAndroid
                      ? {
                          blurMethod: "dimezisBlurViewSdk31Plus" as const,
                          blurTarget: blurTargetRef,
                        }
                      : {})}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={[StyleSheet.absoluteFill, { backgroundColor }]} />
                </View>
              ),
              ...(isAndroid
                ? {
                    sceneStyle: {
                      backgroundColor: "transparent",
                      elevation: 0,
                      shadowOpacity: 0,
                    },
                  }
                : {}),
              tabBarStyle: {
                position: "absolute",
                left: 24,
                right: 24,
                bottom: 0,
                backgroundColor: "transparent",
                borderColor: "rgba(255, 255, 255, 0.38)",
                borderWidth: 1,
                borderRadius: 22,
                height: isAndroid ? 54 : 40 + insets.bottom,
                marginBottom: bottomMargin,
                paddingBottom: isAndroid ? 7 : Math.max(insets.bottom, 6),
                paddingTop: 8,
                paddingHorizontal: 8,
                elevation: 0,
                shadowOpacity: 0,
                overflow: "hidden",
              },
              tabBarItemStyle: {
                flex: 1,
                minWidth: 0,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 0,
              },
              tabBarButton: isAndroid
                ? (props) => (
                    <Pressable
                      {...props}
                      ref={undefined}
                      onPress={
                        props.onPress as React.ComponentProps<
                          typeof Pressable
                        >["onPress"]
                      }
                      style={[
                        props.style,
                        { justifyContent: "center", paddingVertical: 0 },
                      ]}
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

      <Tabs.Screen
        name="(main)/charts"
        options={{
          title: "Charts",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} color={color} size={20} activeName="chart-bar" inactiveName="chart-bar" />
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
            user?.hasImage && user.imageUrl ? (
              <Image
                source={{ uri: user.imageUrl }}
                style={{ width: 24, height: 24, borderRadius: 12, borderWidth: focused ? 2 : 1, borderColor: color }}
              />
            ) : (
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: color, alignItems: "center", justifyContent: "center" }}>
                {user?.fullName ? (
                  <Text style={{ color, fontSize: 9, fontWeight: "700" }}>
                    {user.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                  </Text>
                ) : <TabIcon focused={focused} color={color} size={15} activeName="user" inactiveName="user" />}
              </View>
            )
          ),
        }}
      />
          </Tabs>
        </SwipeableTabs>
      </BlurTargetView>
    </View>
  );
}
