import { ClerkProvider } from "@clerk/expo";
import { resourceCache } from "@clerk/expo/resource-cache";
import { tokenCache } from "@clerk/expo/token-cache";
import { Slot, usePathname } from "expo-router";
import { useColorScheme } from "nativewind";
import { KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../../global.css";

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error("Add your Clerk Publishable Key to the .env file");
}

export default function RootLayout() {
  const pathname = usePathname();
  const { colorScheme } = useColorScheme();
  const chatRoom = /\/(circle|friend)\/[^/]+$/.test(pathname);
  const screenHandlesKeyboard = /(SignIn|SignUp|Onboarding)$/.test(pathname);
  return (
    <ClerkProvider
      publishableKey={publishableKey}
      tokenCache={tokenCache}
      __experimental_resourceCache={resourceCache}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            enabled={!chatRoom && !screenHandlesKeyboard}
            style={{ flex: 1, backgroundColor: colorScheme === "dark" ? "#01081c" : "#FDF6E9" }}
          >
            <Slot />
          </KeyboardAvoidingView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ClerkProvider>
  );
}
