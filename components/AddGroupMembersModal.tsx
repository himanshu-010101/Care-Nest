import { useSupabase } from "@/hooks/useSupabase";
import { chatsOfType } from "@/lib/chatTypes";
import type { CareFamilyGroupChat, FriendChatPreview, FriendDashboard } from "@/lib/careCircles";
import { useEffect, useState } from "react";
import { Alert, Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";

type Props = {
  visible: boolean;
  group: CareFamilyGroupChat | null;
  onClose: () => void;
  onUpdated: () => void | Promise<void>;
};

export function AddGroupMembersModal({ visible, group, onClose, onUpdated }: Props) {
  const supabase = useSupabase();
  const [friends, setFriends] = useState<FriendChatPreview[]>([]);
  const [busyFriendId, setBusyFriendId] = useState<string | null>(null);
  const groupId = group?.id;

  useEffect(() => {
    if (!visible || !groupId) return;
    let active = true;
    void supabase.rpc("get_friend_dashboard").then(({ data, error }) => {
      if (!active) return;
      if (error) {
        Alert.alert("Could not load friends", error.message);
        return;
      }
      const dashboard = data as Partial<FriendDashboard> | null;
      setFriends(chatsOfType(dashboard?.friends, "friend_chat"));
    });
    return () => { active = false; };
  }, [groupId, supabase, visible]);

  const addFriend = async (friendId: string) => {
    if (!group || busyFriendId) return;
    setBusyFriendId(friendId);
    const { error } = await supabase.rpc("add_friend_to_care_family_group", {
      p_group_id: group.id,
      p_friend_id: friendId,
    });
    setBusyFriendId(null);
    if (error) {
      Alert.alert("Could not add friend", error.message);
      return;
    }
    await onUpdated();
    Alert.alert("Friend added", "This chat remains in CareFamily.");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <ScrollView className="max-h-[80%] rounded-t-3xl bg-surfaceLight dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark" contentContainerClassName="px-5 pt-6 pb-9">
          <View className="flex-row items-center justify-between">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">Add friends to this group</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" className="px-2 py-2">
              <Text className="font-semibold text-brown dark:text-orangeRed">Close</Text>
            </TouchableOpacity>
          </View>
          <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">Choose people from your accepted friends list.</Text>
          {friends.length === 0 ? (
            <Text className="mt-8 text-center text-sm text-mutedLight dark:text-mutedDark">No accepted friends to add yet.</Text>
          ) : friends.map((friend) => {
            const isMember = group?.members.some((member) => member.user_id === friend.id) ?? false;
            return (
              <View key={friend.id} className="mt-3 flex-row items-center justify-between rounded-xl bg-surfaceLight px-4 py-3 dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark">
                <Text className="flex-1 text-sm font-semibold text-textLight dark:text-textDark">{friend.name}</Text>
                <TouchableOpacity
                  onPress={() => void addFriend(friend.id)}
                  disabled={isMember || busyFriendId !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${friend.name} to CareFamily group`}
                  className={`rounded-xl px-3 py-2 ${isMember ? "bg-[#8E939C]/15" : "bg-brown dark:bg-orangeRed"}`}
                >
                  <Text className={`text-xs font-bold ${isMember ? "text-mutedLight dark:text-mutedDark" : "text-white"}`}>
                    {isMember ? "In group" : busyFriendId === friend.id ? "Adding..." : "Add"}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}
