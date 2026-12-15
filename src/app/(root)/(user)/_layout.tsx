import { useSupabase } from "@/hooks/useSupabase";
import { useUser } from "@clerk/expo";
import { Stack } from "expo-router";
import { useEffect } from "react";

export default function UserRootLayout() {
  const { user } = useUser();
  const supabase = useSupabase();
  const userId = user?.id;
  const imageUrl = user?.imageUrl;
  const hasImage = user?.hasImage;

  useEffect(() => {
    if (!userId || !imageUrl || !hasImage) return;
    void (async () => {
      const { data, error: readError } = await supabase.from("profiles").select("avatar_url").eq("id", userId).maybeSingle();
      if (readError || !data || data.avatar_url) return;
      const { error } = await supabase.from("profiles").update({ avatar_url: imageUrl }).eq("id", userId);
      if (error) console.warn("Could not sync profile photo", error.message);
    })();
  }, [hasImage, imageUrl, supabase, userId]);

  return <Stack screenOptions={{ headerShown: false }} />;
}
