import { router } from "expo-router";
import {
  PanGestureHandler,
  State,
  type PanGestureHandlerStateChangeEvent,
} from "react-native-gesture-handler";
import { View, type ViewProps } from "react-native";

type SwipeableTabsProps = ViewProps & {
  routes: readonly string[];
  activeIndex: number;
  children: React.ReactNode;
};

export function SwipeableTabs({
  routes,
  activeIndex,
  children,
  ...viewProps
}: SwipeableTabsProps) {
  const handleStateChange = ({
    nativeEvent,
  }: PanGestureHandlerStateChangeEvent) => {
    if (nativeEvent.state !== State.END || Math.abs(nativeEvent.translationX) < 64) {
      return;
    }

    const nextIndex = activeIndex + (nativeEvent.translationX < 0 ? 1 : -1);
    const nextRoute = routes[nextIndex];

    if (nextRoute) {
      router.replace(nextRoute as never);
    }
  };

  return (
    <PanGestureHandler
      activeOffsetX={[-24, 24]}
      failOffsetY={[-30, 30]}
      onHandlerStateChange={handleStateChange}
    >
      <View {...viewProps}>{children}</View>
    </PanGestureHandler>
  );
}
