import { useAuth } from "@clerk/expo";
import { Redirect, Stack } from "expo-router";

export default function CareFamilyLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return null;
  }

  // If already authenticated, redirect to main dashboard
  if (isSignedIn) {
    return <Redirect href="/(root)/(careFamily)/(tabs)/(main)/dashboard" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
