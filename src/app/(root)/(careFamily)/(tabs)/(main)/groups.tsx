import { GradientBackdrop } from "@/components/GradientBackdrop";
import { GroupChatRow } from "@/components/GroupChatRow";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { chatsOfType } from "@/lib/chatTypes";
import type { CareFamilyGroupChat } from "@/lib/careCircles";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Platform, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function serviceTimeLabel(group: CareFamilyGroupChat) {
  const isLive = group.service_status === "in_progress";
  const start = new Date((isLive && group.actual_start_at) || group.scheduled_start_at);
  const end = new Date((isLive && group.approved_end_at) || group.scheduled_end_at);
  if (!Number.isFinite(start.getTime())) return null;
  const date = start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const startTime = start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const endTime = Number.isFinite(end.getTime())
    ? ` – ${end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
    : "";
  return `${isLive ? "Live" : "Service"} · ${date}, ${startTime}${endTime}`;
}

export default function CareFamilyGroupsScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/charts" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/(main)/groups",
  );
  const supabase = useSupabase();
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
              timeLabel={serviceTimeLabel(item)}
              completed={item.service_status === "completed"}
              onPress={() => router.push({ pathname: "/(root)/(user)/circle/[id]", params: { id: item.id } })}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}
