import { GradientBackdrop } from "@/components/GradientBackdrop";
import { SwipeableTabs } from "@/components/SwipeableTabs";
import { TabIcon } from "@/components/TabIcon";
import { UserAvatar } from "@/components/UserAvatar";
import { BlurTargetView, BlurView } from "expo-blur";
import { Tabs, useSegments } from "expo-router";
import { useRef, type ComponentRef } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const USER_TAB_ROUTES = [
  "/(root)/(user)/(tabs)/(main)/home",
  "/(root)/(user)/(tabs)/(main)/search",
  "/(root)/(user)/(tabs)/(main)/group",
  "/(root)/(user)/(tabs)/(main)/bookings",
  "/(root)/(user)/(tabs)/userProfile",
] as const;

export default function UserTabLayout() {
  const segments = useSegments();
  const activeSegment = segments[segments.length - 1];
  const activeIndex = USER_TAB_ROUTES.findIndex((route) =>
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
          routes={USER_TAB_ROUTES}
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
                  <View
                    style={[StyleSheet.absoluteFill, { backgroundColor }]}
                  />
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
            <Tabs.Screen
              name="(main)/home"
              options={{
                title: "Home",
                tabBarIcon: ({ color, focused }) => (
                  <TabIcon
                    focused={focused}
                    color={color}
                    size={20}
                    activeName="home"
                    inactiveName="home"
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="(main)/search"
              options={{
                title: "Search",
                tabBarIcon: ({ color, focused }) => (
                  <TabIcon
                    focused={focused}
                    color={color}
                    size={20}
                    activeName="search"
                    inactiveName="search"
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="(main)/group"
              options={{
                title: "Groups",
                tabBarIcon: ({ color, focused }) => (
                  <TabIcon
                    focused={focused}
                    color={color}
                    size={20}
                    activeName="users"
                    inactiveName="users"
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="(main)/bookings"
              options={{
                title: "Bookings",
                tabBarIcon: ({ color, focused }) => (
                  <TabIcon
                    focused={focused}
                    color={color}
                    size={20}
                    activeName="calendar"
                    inactiveName="calendar"
                  />
                ),
              }}
            />
            <Tabs.Screen
              name="userProfile"
              options={{
                title: "Profile",
                animation: "fade",
                tabBarIcon: () => <UserAvatar size={24} />,
              }}
            />
          </Tabs>
        </SwipeableTabs>
      </BlurTargetView>
    </View>
  );
}
