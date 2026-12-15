import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { AddFriendsModal } from "@/components/AddFriendsModal";
import { FriendsGroupsSection } from "@/components/FriendsGroupsSection";
import { FriendRequestsModal } from "@/components/FriendRequestsModal";
import { GroupChatRow } from "@/components/GroupChatRow";
import { chatsOfType } from "@/lib/chatTypes";
import type { CareFamilyGroupChat, FriendDashboard } from "@/lib/careCircles";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { useUser } from "@clerk/expo";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function bookingTimeLabel(group: CareFamilyGroupChat) {
  const live = group.service_status === "in_progress";
  const start = new Date((live && group.actual_start_at) || group.scheduled_start_at);
  const end = new Date((live && group.approved_end_at) || group.scheduled_end_at);
  if (!Number.isFinite(start.getTime())) return null;
  const date = start.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const startTime = start.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const endTime = Number.isFinite(end.getTime()) ? ` – ${end.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : "";
  return `${live ? "Live" : "Booked"} · ${date}, ${startTime}${endTime}`;
}

export default function UserGroupScreen() {
  "use no memo";

  const { page } = useLocalSearchParams<{ page?: string }>();
  const { user } = useUser();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const supabase = useSupabase();
  const [groups, setGroups] = useState<CareFamilyGroupChat[]>([]);
  const [activePage, setActivePage] = useState<"careFamily" | "friends">(page === "friends" ? "friends" : "careFamily");
  const [friends, setFriends] = useState<FriendDashboard>({ incoming: [], outgoing: [], friends: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [friendVisible, setFriendVisible] = useState(false);
  const [requestsVisible, setRequestsVisible] = useState(false);
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);

  const loadGroupData = useCallback(async () => {
    if (!user?.id) return;
    setIsLoading(true);
    const [groupsResult, friendsResult] = await Promise.all([
      supabase.rpc("get_my_care_family_group_chats"),
      supabase.rpc("get_friend_dashboard"),
    ]);
    if (groupsResult.error) Alert.alert("Could not load CareFamily chats", groupsResult.error.message);
    else setGroups(chatsOfType((groupsResult.data || []) as CareFamilyGroupChat[], "care_family_group"));
    if (friendsResult.error) Alert.alert("Could not load friends", friendsResult.error.message);
    else {
      const dashboard = friendsResult.data as Partial<FriendDashboard> | null;
      setFriends({
        incoming: Array.isArray(dashboard?.incoming) ? dashboard.incoming : [],
        outgoing: Array.isArray(dashboard?.outgoing) ? dashboard.outgoing : [],
        friends: chatsOfType(dashboard?.friends, "friend_chat"),
      });
    }
    setIsLoading(false);
  }, [supabase, user?.id]);

  useFocusEffect(
    useCallback(() => {
      void loadGroupData();
    }, [loadGroupData]),
  );

  const respondToRequest = async (requestId: string, accept: boolean) => {
    setProcessingRequestId(requestId);
    const { error } = await supabase.rpc("respond_friend_request", {
      p_request_id: requestId,
      p_accept: accept,
    });
    setProcessingRequestId(null);
    if (error) {
      Alert.alert("Could not respond", error.message);
      return;
    }
    await loadGroupData();
    if (accept) setRequestsVisible(false);
    if (accept) {
      setActivePage("friends");
      Alert.alert("Friend chat ready", "Open Friends to chat together.");
    }
  };

  const cancelRequest = async (requestId: string) => {
    setProcessingRequestId(requestId);
    const { error } = await supabase.rpc("cancel_friend_request", { p_request_id: requestId });
    setProcessingRequestId(null);
    if (error) Alert.alert("Could not cancel request", error.message);
    else await loadGroupData();
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
      <View className="px-5 pt-3 pb-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-1 pr-3">
            <Text className="text-2xl font-bold text-white">Groups</Text>
            <Text className="mt-1 text-xs text-white/80">CareFamily groups and friend chats</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Add a friend"
              onPress={() => setFriendVisible(true)}
              className="h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-white/15"
            >
              <Ionicons name="person-add-outline" size={21} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Friend requests${friends.incoming.length ? `, ${friends.incoming.length} received` : ""}`}
              onPress={() => setRequestsVisible(true)}
              className="relative h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-white/15"
            >
              <Ionicons name="mail-unread-outline" size={21} color="#FFFFFF" />
              {friends.incoming.length > 0 ? (
                <View className="absolute -right-1 -top-1 min-w-5 items-center rounded-full bg-brown px-1 dark:bg-orangeRed">
                  <Text className="text-[10px] font-bold text-white">{friends.incoming.length}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          </View>
        </View>
        <View className="mt-4 flex-row rounded-2xl bg-[#8E939C]/15 p-1">
          <TouchableOpacity
            onPress={() => setActivePage("careFamily")}
            accessibilityRole="button"
            accessibilityLabel="CareFamily groups"
            cssInterop={false}
            style={{
              flex: 1,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: activePage === "careFamily" ? (isDark ? "#0A1634" : "#FFFFFF") : "transparent",
            }}
          >
            <Text
              cssInterop={false}
              style={{ fontSize: 14, lineHeight: 18, includeFontPadding: false, fontWeight: "700", color: activePage === "careFamily" ? (isDark ? "#e08b65" : "#5C4033") : (isDark ? "#8E939C" : "#FDF6E9") }}
            >
              CareFamily
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setActivePage("friends")}
            accessibilityRole="button"
            accessibilityLabel="Friend groups"
            cssInterop={false}
            style={{
              flex: 1,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: activePage === "friends" ? (isDark ? "#0A1634" : "#FFFFFF") : "transparent",
            }}
          >
            <Text
              cssInterop={false}
              style={{ fontSize: 14, lineHeight: 18, includeFontPadding: false, fontWeight: "700", color: activePage === "friends" ? (isDark ? "#e08b65" : "#5C4033") : (isDark ? "#8E939C" : "#FDF6E9") }}
            >
              Friends
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {isLoading && groups.length === 0 && friends.incoming.length === 0 && friends.outgoing.length === 0 && friends.friends.length === 0 ? (
        <View className="flex-1 items-center justify-center"><ActivityIndicator color="#A24B2A" /></View>
      ) : activePage === "friends" ? (
        <FriendsGroupsSection
          friends={friends}
          isLoading={isLoading}
          onRefresh={() => void loadGroupData()}
          onOpenChat={(friendId) => router.push({ pathname: "/(root)/(user)/friend/[id]", params: { id: friendId } })}
        />
      ) : (
        <FlatList
          data={chatsOfType(groups, "care_family_group")}
          keyExtractor={(item) => item.id}
          contentContainerClassName="pb-12"
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          refreshControl={<RefreshControl refreshing={isLoading} onRefresh={loadGroupData} tintColor="#A24B2A" />}
          ListEmptyComponent={
            <View className="mx-5 mt-10 items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight px-6 py-8 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-lg font-bold text-textLight dark:text-textDark">No CareFamily chats yet</Text>
              <Text className="mt-2 text-center text-sm text-mutedLight dark:text-mutedDark">A group chat appears after a caregiver accepts your care request.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <GroupChatRow
              title={item.my_role === "service_user" ? `Care with ${item.service_member_name}` : `Care for ${item.service_user_name}`}
              subtitle={item.last_message || item.service_name || `${item.members.length} members`}
              timeLabel={bookingTimeLabel(item)}
              completed={item.service_status === "completed"}
              onPress={() => router.push({ pathname: "/(root)/(user)/circle/[id]", params: { id: item.id } })}
            />
          )}
        />
      )}

      <FriendRequestsModal
        visible={requestsVisible}
        friends={friends}
        processingRequestId={processingRequestId}
        onClose={() => setRequestsVisible(false)}
        onRespond={(requestId, accept) => void respondToRequest(requestId, accept)}
        onCancel={(requestId) => void cancelRequest(requestId)}
      />

      <AddFriendsModal
        visible={friendVisible}
        onClose={() => setFriendVisible(false)}
        onUpdated={loadGroupData}
      />
    </SafeAreaView>
  );
}
