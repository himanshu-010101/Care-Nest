import { useAuth } from "@clerk/expo";
import { Redirect } from "expo-router";
import "../../global.css";

export default function App() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return null;
  }

  if (isSignedIn) {
    return <Redirect href="/(root)/(tabs)" />;
  }

  return <Redirect href="/(auth)/(user)/userSignUp" />;
}
