import { router } from "expo-router";
import { useMemo } from "react";
import { PanResponder } from "react-native";

type TabRoute = { path: string };

export function useTabSwipe(routes: TabRoute[], activePath: string) {
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          Math.abs(gestureState.dx) > 24 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderRelease: (_, gestureState) => {
          if (Math.abs(gestureState.dx) < 64) return;

          const index = routes.findIndex((route) => route.path === activePath);
          const nextRoute = routes[index + (gestureState.dx < 0 ? 1 : -1)];

          if (nextRoute) {
            router.replace(nextRoute.path as never);
          }
        },
      }),
    [activePath, routes],
  );
}
