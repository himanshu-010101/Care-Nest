import { FriendChatRow } from "@/components/FriendChatRow";
import { chatsOfType } from "@/lib/chatTypes";
import type { FriendDashboard } from "@/lib/careCircles";
import { useMemo } from "react";
import { FlatList, RefreshControl, Text } from "react-native";

type Props = {
  friends: FriendDashboard;
  isLoading: boolean;
  onRefresh: () => void;
  onOpenChat: (friendId: string) => void;
};

export function FriendsGroupsSection({ friends, isLoading, onRefresh, onOpenChat }: Props) {
  const items = useMemo(() => {
    return chatsOfType(friends.friends, "friend_chat").sort((a, b) =>
      (Date.parse(b.last_message_at || "") || 0) - (Date.parse(a.last_message_at || "") || 0) ||
      a.name.localeCompare(b.name),
    );
  }, [friends.friends]);

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerClassName="pb-12"
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={onRefresh} tintColor="#A24B2A" />}
      ListEmptyComponent={
        <Text className="mt-12 px-6 text-center text-sm text-mutedLight dark:text-mutedDark">
          Friend chats will appear here after you connect by code or accept a request.
        </Text>
      }
      renderItem={({ item }) => (
        <FriendChatRow
          name={item.name}
          avatarUrl={item.avatar_url}
          lastMessage={item.last_message}
          onPress={() => onOpenChat(item.id)}
        />
      )}
    />
  );
}
