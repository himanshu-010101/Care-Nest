import { useAuth } from "@clerk/expo";
import { Redirect, Stack } from "expo-router";

export default function RootLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return null;
  }

  // If not authenticated, redirect to user sign-in
  if (!isSignedIn) {
    return <Redirect href="/(auth)/(user)/userSignIn" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
