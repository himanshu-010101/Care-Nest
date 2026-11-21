import { useUser } from "@clerk/expo";
import { Redirect } from "expo-router";

export default function RootTabsIndex() {
  const { user, isLoaded } = useUser();

  if (!isLoaded) {
    return null;
  }

  if (user?.unsafeMetadata?.role === "careFamily") {
    return <Redirect href="/(root)/(careFamily)/(tabs)/(main)/dashboard" />;
  }

  return <Redirect href="/(root)/(user)/(tabs)/(main)/home" />;
}
