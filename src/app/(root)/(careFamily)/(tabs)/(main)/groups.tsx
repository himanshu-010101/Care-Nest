import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ManageServicesPricing } from "@/components/ManageServicesPricing";
import { GroupChatRow } from "@/components/GroupChatRow";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { chatsOfType } from "@/lib/chatTypes";
import type { CareFamilyGroupChat } from "@/lib/careCircles";
import { router, useFocusEffect } from "expo-router";
import { useUser } from "@clerk/expo";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Platform, RefreshControl, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function CareFamilyGroupsScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/(main)/groups",
  );
  const supabase = useSupabase();
  const { user } = useUser();
  const [member, setMember] = useState<{ bio: string | null; skills: string[]; rating_avg: number; is_online: boolean; experience_years: number } | null>(null);
  const [manageVisible, setManageVisible] = useState(false);
  const [groups, setGroups] = useState<CareFamilyGroupChat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    const { data, error: queryError } = await supabase.rpc("get_my_care_family_group_chats");
    if (queryError) setError(queryError.message);
    else {
      setError(null);
      setGroups(chatsOfType((data || []) as CareFamilyGroupChat[], "care_family_group"));
    }
    setLoading(false);
  }, [supabase]);

  useFocusEffect(useCallback(() => { void loadGroups(); }, [loadGroups]));
  useFocusEffect(useCallback(() => {
    if (!user?.id) return;
    void supabase.from("caretaker_profiles").select("bio, skills, rating_avg, is_online, experience_years").eq("id", user.id).maybeSingle().then(({ data }) => setMember(data ? { bio: data.bio || null, skills: data.skills || [], rating_avg: data.rating_avg || 0, is_online: data.is_online || false, experience_years: data.experience_years || 0 } : null));
  }, [supabase, user]));

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent" {...tabSwipe.panHandlers}>
      <GradientBackdrop />
      <View className="px-5 pt-3 pb-4">
        <Text className="text-2xl font-bold text-white">CareFamily Groups</Text>
        <Text className="mt-1 text-xs text-white/80">Chats for accepted care requests</Text>
      </View>
      {loading && groups.length === 0 ? (
        <View className="flex-1 items-center justify-center"><ActivityIndicator color="#A24B2A" /></View>
      ) : (
        <FlatList
          data={chatsOfType(groups, "care_family_group")}
          keyExtractor={(item) => item.id}
          contentContainerClassName="pb-12"
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          ListHeaderComponent={<View className="mx-5 mb-4 rounded-3xl border border-surfaceBorderLight bg-surfaceLight p-5 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">{user?.fullName || "CareFamily member"}</Text>
            <Text className="mt-1 self-start rounded-full bg-brown/10 px-3 py-1 text-xs font-bold text-brown dark:bg-orangeRed/20 dark:text-orangeRed">{member?.skills?.[0] || "Care provider"}</Text>
            <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">{member?.is_online ? "Available" : "Unavailable"} · ★ {Number(member?.rating_avg || 0).toFixed(1)} · {member?.experience_years || 0} years experience</Text>
            {!!member?.bio && <Text className="mt-2 text-sm text-textLight dark:text-textDark">{member.bio}</Text>}
            <TouchableOpacity onPress={() => setManageVisible(true)} className="mt-4 self-start rounded-xl border border-surfaceBorderLight bg-brown/10 px-4 py-2 dark:border-surfaceBorderDark dark:bg-orangeRed/20"><Text className="font-semibold text-brown dark:text-orangeRed">Manage Services & Pricing</Text></TouchableOpacity>
          </View>}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadGroups()} tintColor="#A24B2A" />}
          ListEmptyComponent={
            <View className="mx-5 mt-8 items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight px-6 py-8 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                {error ? "Could not load chats" : "No CareFamily chats yet"}
              </Text>
              <Text className="mt-2 text-center text-sm text-mutedLight dark:text-mutedDark">
                {error || "A group chat appears here as soon as you accept a care request."}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <GroupChatRow
              title={`Care for ${item.service_user_name}`}
              subtitle={item.last_message || item.service_name || "Open group chat"}
              onPress={() => router.push({ pathname: "/(root)/(user)/circle/[id]", params: { id: item.id } })}
            />
          )}
        />
      )}
      {user?.id && <ManageServicesPricing caretakerId={user.id} visible={manageVisible} onClose={() => setManageVisible(false)} onSaved={() => {}} />}
    </SafeAreaView>
  );
}
