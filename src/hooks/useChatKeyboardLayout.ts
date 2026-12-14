import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { Keyboard, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Covers Android edge-to-edge windows that do not resize for the keyboard. */
export function useChatKeyboardLayout(onKeyboardOpen: () => void) {
  const rootRef = useRef<ComponentRef<typeof SafeAreaView>>(null);
  const keyboardTop = useRef<number | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);

  const measureOverlap = useCallback(() => {
    if (Platform.OS !== "android" || keyboardTop.current === null) return;
    rootRef.current?.measureInWindow((_x: number, y: number, _width: number, height: number) => {
      if (keyboardTop.current === null) return;
      // A resized window already ends above the keyboard; only pad the overlap.
      setKeyboardOverlap(Math.max(0, Math.ceil(y + height - keyboardTop.current)));
    });
  }, []);

  useEffect(() => {
    let delayedMeasure: ReturnType<typeof setTimeout> | undefined;
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (event) => {
        keyboardTop.current = event.endCoordinates.screenY;
        setKeyboardOpen(true);
        requestAnimationFrame(() => {
          measureOverlap();
          onKeyboardOpen();
        });
        // Android can report the keyboard before the window finishes resizing.
        delayedMeasure = setTimeout(measureOverlap, 100);
      },
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => {
        keyboardTop.current = null;
        setKeyboardOpen(false);
        setKeyboardOverlap(0);
        if (delayedMeasure) clearTimeout(delayedMeasure);
      },
    );
    return () => {
      show.remove();
      hide.remove();
      if (delayedMeasure) clearTimeout(delayedMeasure);
    };
  }, [measureOverlap, onKeyboardOpen]);

  const onRootLayout = useCallback(() => {
    if (keyboardTop.current !== null) requestAnimationFrame(measureOverlap);
  }, [measureOverlap]);

  return { rootRef, keyboardOpen, keyboardOverlap, onRootLayout };
}
