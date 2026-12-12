import { useMemo, useState, type ReactNode } from "react";
import { PanResponder, Text, TouchableOpacity, View } from "react-native";

type Props = { enabled: boolean; onDelete: () => void; children: ReactNode };

export function SwipeToDelete({ enabled, onDelete, children }: Props) {
  const [open, setOpen] = useState(false);
  const [translateX, setTranslateX] = useState(0);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          enabled &&
          Math.abs(gesture.dx) > 10 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_, gesture) =>
          setTranslateX(Math.max(-100, Math.min(0, gesture.dx))),
        onPanResponderRelease: (_, gesture) => {
          const shouldOpen = gesture.dx < -45;
          setOpen(shouldOpen);
          setTranslateX(shouldOpen ? -100 : 0);
        },
      }),
    [enabled],
  );

  return (
    <View className="relative overflow-hidden rounded-2xl">
      {enabled && open && (
        <View className="absolute inset-y-0 right-0 mb-3 w-24 items-center justify-center rounded-2xl bg-red-600">
          <TouchableOpacity
            onPress={onDelete}
            disabled={!open}
            className="flex-1 w-full items-center justify-center"
          >
            <Text className="font-bold text-white">Delete</Text>
          </TouchableOpacity>
        </View>
      )}
      <View {...responder.panHandlers} style={{ transform: [{ translateX }] }}>
        {children}
      </View>
    </View>
  );
}
