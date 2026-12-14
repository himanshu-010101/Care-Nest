import { useSupabase } from "@/hooks/useSupabase";
import { useUser } from "@clerk/expo";
import { Stack } from "expo-router";
import { useEffect } from "react";

export default function UserRootLayout() {
  const { user } = useUser();
  const supabase = useSupabase();
  const userId = user?.id;
  const imageUrl = user?.imageUrl;

  useEffect(() => {
    if (!userId || !imageUrl) return;
    void (async () => {
      const { error } = await supabase.from("profiles").update({ avatar_url: imageUrl }).eq("id", userId);
      if (error) console.warn("Could not sync profile photo", error.message);
    })();
  }, [imageUrl, supabase, userId]);

  return <Stack screenOptions={{ headerShown: false }} />;
}
