import type { FriendDashboard } from "@/lib/careCircles";
import { Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";

type Props = {
  visible: boolean;
  friends: FriendDashboard;
  processingRequestId: string | null;
  onClose: () => void;
  onRespond: (requestId: string, accept: boolean) => void;
  onCancel: (requestId: string) => void;
};

export function FriendRequestsModal({ visible, friends, processingRequestId, onClose, onRespond, onCancel }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <ScrollView className="max-h-[85%] rounded-t-3xl bg-surfaceLight dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark" contentContainerClassName="px-5 pt-6 pb-9">
          <View className="flex-row items-center justify-between">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">Friend requests</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close friend requests" className="px-2 py-2">
              <Text className="font-semibold text-brown dark:text-orangeRed">Close</Text>
            </TouchableOpacity>
          </View>

          {friends.incoming.length > 0 ? (
            <View className="mt-4 rounded-2xl border bg-surfaceLight p-4 dark:bg-surfaceDark border-surfaceBorderLight dark:border-surfaceBorderDark">
              <Text className="text-lg font-bold text-textLight dark:text-textDark">Received</Text>
              {friends.incoming.map((request) => (
                <View key={request.id} className="mt-3 border-t border-[#8E939C]/20 pt-3">
                  <Text className="font-semibold text-textLight dark:text-textDark">{request.name}</Text>
                  <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                    {request.circle_name ? `Wants to connect and invite you to ${request.circle_name}` : "Wants to connect as friends"}
                  </Text>
                  <View className="mt-3 flex-row gap-2">
                    <TouchableOpacity
                      onPress={() => onRespond(request.id, false)}
                      disabled={processingRequestId !== null}
                      accessibilityRole="button"
                      accessibilityLabel={`Decline request from ${request.name}`}
                      className="flex-1 items-center rounded-xl border border-brown/30 py-2"
                    >
                      <Text className="font-bold text-brown dark:text-orangeRed">Decline</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => onRespond(request.id, true)}
                      disabled={processingRequestId !== null}
                      accessibilityRole="button"
                      accessibilityLabel={`Accept request from ${request.name}`}
                      className="flex-1 items-center rounded-xl bg-brown py-2 dark:bg-orangeRed"
                    >
                      <Text className="font-bold text-white">Accept</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {friends.outgoing.length > 0 ? (
            <View className="mt-4 rounded-2xl border bg-surfaceLight p-4 dark:bg-surfaceDark border-surfaceBorderLight dark:border-surfaceBorderDark">
              <Text className="text-lg font-bold text-textLight dark:text-textDark">Sent</Text>
              {friends.outgoing.map((request) => (
                <View key={request.id} className="mt-3 flex-row items-center justify-between border-t border-[#8E939C]/20 pt-3">
                  <View className="flex-1 pr-2">
                    <Text className="font-semibold text-textLight dark:text-textDark">{request.name}</Text>
                    <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                      {request.circle_name ? `${request.circle_name} - awaiting reply` : "Awaiting reply"}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => onCancel(request.id)}
                    disabled={processingRequestId !== null}
                    accessibilityRole="button"
                    accessibilityLabel={`Cancel request to ${request.name}`}
                    className="rounded-xl border border-brown/30 px-3 py-2"
                  >
                    <Text className="text-xs font-bold text-brown dark:text-orangeRed">Cancel</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}

          {friends.incoming.length === 0 && friends.outgoing.length === 0 ? (
            <Text className="mt-10 text-center text-sm text-mutedLight dark:text-mutedDark">No friend requests yet.</Text>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
