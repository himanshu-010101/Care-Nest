import { useAuth, useUser } from "@clerk/expo";
import { Redirect } from "expo-router";
import "../../global.css";

export default function App() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();

  if (!isLoaded) {
    return null;
  }

  if (isSignedIn) {
    const isCareFamily = user?.unsafeMetadata?.role === "careFamily";
    const onboardingDone = user?.unsafeMetadata?.onboarding_done === true;

    if (!onboardingDone) {
      return (
        <Redirect
          href={
            (isCareFamily
              ? "/(root)/(careFamily)/careFamilyOnboarding"
              : "/(root)/(user)/userOnboarding") as any
          }
        />
      );
    }

    if (isCareFamily) {
      return <Redirect href="/(root)/(careFamily)/(tabs)/(main)/dashboard" />;
    }
    return <Redirect href="/(root)/(user)/(tabs)/(main)/home" />;
  }

  return <Redirect href="/(auth)/(user)/userSignUp" />;
}
