import { useAuth } from "@clerk/expo";
import { Redirect, Stack } from "expo-router";

export default function AuthLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return null;
  }

  // If already authenticated, redirect to main home
  if (isSignedIn) {
    return <Redirect href="/(root)/(user)/(tabs)/(main)/home" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
