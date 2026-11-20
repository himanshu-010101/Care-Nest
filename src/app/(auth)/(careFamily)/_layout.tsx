import { useAuth } from "@clerk/expo";
import { Redirect, Stack } from "expo-router";

export default function CareFamilyLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return null;
  }

  // If already authenticated, redirect to main tabs
  if (isSignedIn) {
    return <Redirect href="/(root)/(tabs)" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
