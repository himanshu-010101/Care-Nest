import { useSupabase } from "@/hooks/useSupabase";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { useUser } from "@clerk/expo";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Request = {
  id: string;
  family_id: string;
  family_name: string;
  family_city: string | null;
  elder_name: string | null;
  service_address: string | null;
  start_time: string;
  end_time: string;
  total_amount: number | null;
  status: string;
  service_name: string | null;
};

function scheduleLabel(request: Request) {
  const start = new Date(request.start_time);
  const end = new Date(request.end_time);
  return `${start.toLocaleDateString()} · ${start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} - ${end.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function requestCardClass(status: string) {
  if (status === "accepted" || status === "ongoing")
    return "bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-700/50";
  if (status === "rejected" || status === "cancelled")
    return "bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-700/50";
  return "bg-white dark:bg-[#0A1634] border-[#8E939C]/30";
}

function requestBadgeClass(status: string) {
  if (status === "accepted" || status === "ongoing")
    return "bg-green-200 dark:bg-green-900/60 text-green-800 dark:text-green-200";
  if (status === "rejected" || status === "cancelled")
    return "bg-red-200 dark:bg-red-900/60 text-red-800 dark:text-red-200";
  return "bg-[#8E939C]/15 text-[#6B7280] dark:text-[#D1D5DB]";
}

export default function CareFamilyJobsScreen() {
  const { user } = useUser();
  const userId = user?.id;
  const supabase = useSupabase();
  const [filter, setFilter] = useState<"available" | "active" | "closed">(
    "available",
  );
  const [requests, setRequests] = useState<Request[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);

  const loadRequests = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    const { data, error } = await supabase.rpc(
      "get_care_requests_for_caretaker",
      { p_caretaker_id: userId },
    );
    if (error) Alert.alert("Could not load requests", error.message);
    else setRequests((data || []) as Request[]);
    setIsLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    const timer = setTimeout(() => void loadRequests(), 0);
    return () => clearTimeout(timer);
  }, [loadRequests]);

  const handleRequest = async (
    request: Request,
    status: "accepted" | "rejected",
  ) => {
    setIsUpdating(true);
    const { error } = await supabase
      .from("bookings")
      .update({ status })
      .eq("id", request.id)
      .eq("caretaker_id", userId || "");
    setIsUpdating(false);
    if (error) {
      Alert.alert("Could not update request", error.message);
      return;
    }
    setSelectedRequest(null);
    await loadRequests();
    Alert.alert(
      status === "accepted" ? "Request accepted" : "Request declined",
      status === "accepted"
        ? "The user has been notified that you accepted their request."
        : "The request was declined.",
    );
  };

  const deleteRequest = (request: Request) => {
    Alert.alert(
      "Delete request",
      "Remove this rejected or cancelled request?",
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const { error } = await supabase
              .from("bookings")
              .delete()
              .eq("id", request.id)
              .eq("caretaker_id", userId || "")
              .in("status", ["rejected", "cancelled"]);
            if (error) Alert.alert("Could not delete request", error.message);
            else await loadRequests();
          },
        },
      ],
    );
  };

  const displayedRequests = requests.filter((request) => {
    const status = request.status.toLowerCase();
    if (filter === "available") return status === "requested";
    if (filter === "active") return ["accepted", "ongoing"].includes(status);
    return ["rejected", "cancelled"].includes(status);
  });
  const emptyLabel =
    filter === "available"
      ? "new requests"
      : filter === "active"
        ? "active contracts"
        : "closed requests";

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-bgLight dark:bg-bgDark">
      <View className="px-5 pt-3 pb-2">
        <Text className="text-2xl font-bold text-textLight dark:text-textDark mb-1">
          Care Jobs & Requests
        </Text>
        <Text className="text-xs text-[#8E939C] mb-4">
          Review user profiles and manage incoming care requests.
        </Text>
        <View className="flex-row bg-[#8E939C]/15 p-1 rounded-2xl mb-3">
          <View
            onStartShouldSetResponder={() => true}
            onResponderRelease={() => setFilter("available")}
            style={{
              flex: 1,
              alignItems: "center",
              borderRadius: 12,
              paddingVertical: 8,
              ...(filter === "available" ? { backgroundColor: "#F3E2C8" } : {}),
            }}
          >
            <Text
              style={{
                color: filter === "available" ? "#5C4033" : "#8E939C",
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              Available Requests
            </Text>
          </View>
          <View
            onStartShouldSetResponder={() => true}
            onResponderRelease={() => setFilter("closed")}
            style={{
              flex: 1,
              alignItems: "center",
              borderRadius: 12,
              paddingVertical: 8,
              ...(filter === "closed" ? { backgroundColor: "#F3E2C8" } : {}),
            }}
          >
            <Text
              style={{
                color: filter === "closed" ? "#5C4033" : "#8E939C",
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              Closed
            </Text>
          </View>
          <View
            onStartShouldSetResponder={() => true}
            onResponderRelease={() => setFilter("active")}
            style={{
              flex: 1,
              alignItems: "center",
              borderRadius: 12,
              paddingVertical: 8,
              ...(filter === "active" ? { backgroundColor: "#F3E2C8" } : {}),
            }}
          >
            <Text
              style={{
                color: filter === "active" ? "#5C4033" : "#8E939C",
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              Active Contracts
            </Text>
          </View>
        </View>
      </View>
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#A24B2A" />
        </View>
      ) : (
        <FlatList
          data={displayedRequests}
          keyExtractor={(item) => item.id}
          contentContainerClassName="px-5 pt-2 pb-12"
          refreshControl={
            <RefreshControl
              refreshing={isLoading}
              onRefresh={loadRequests}
              tintColor="#A24B2A"
            />
          }
          ListEmptyComponent={
            <Text className="text-center text-sm text-[#8E939C] mt-8">
              No {emptyLabel} yet.
            </Text>
          }
          renderItem={({ item }) => (
            <SwipeToDelete
              enabled={["rejected", "cancelled"].includes(
                item.status.toLowerCase(),
              )}
              onDelete={() => deleteRequest(item)}
            >
              <TouchableOpacity
                onPress={() => setSelectedRequest(item)}
                activeOpacity={0.9}
                className={`${requestCardClass(item.status)} rounded-2xl p-4 border-[1.5px] mb-3 shadow-md`}
              >
                <View className="flex-row justify-between items-start mb-1.5">
                  <View className="flex-1 mr-2">
                    <View className="flex-row items-center">
                      <Text className="font-bold text-base text-textLight dark:text-textDark">
                        {item.family_name || "Care user"}
                      </Text>
                      <View
                        className={`ml-2 rounded-full px-2 py-1 ${requestBadgeClass(
                          item.status,
                        )
                          .split(" ")
                          .filter((value) => value.startsWith("bg-"))
                          .join(" ")}`}
                      >
                        <Text
                          className={`text-[10px] font-bold ${requestBadgeClass(
                            item.status,
                          )
                            .split(" ")
                            .filter((value) => value.startsWith("text-"))
                            .join(" ")}`}
                        >
                          {item.status === "requested"
                            ? "Waiting"
                            : item.status.charAt(0).toUpperCase() +
                              item.status.slice(1)}
                        </Text>
                      </View>
                    </View>
                    <Text className="text-xs font-medium text-brown dark:text-orangeRed">
                      {item.elder_name
                        ? `Care for ${item.elder_name}`
                        : "Care service"}
                    </Text>
                  </View>
                  <Text className="font-bold text-base text-brown dark:text-orangeRed">
                    ₹{Number(item.total_amount || 0).toFixed(2)} total
                  </Text>
                </View>
                <View className="bg-[#8E939C]/10 dark:bg-white/5 p-3 rounded-xl mb-3">
                  <Text className="text-xs font-semibold text-textLight dark:text-textDark mb-1">
                    {item.service_name || "Care service requested"}
                  </Text>
                  <Text className="text-xs text-[#8E939C]">
                    {scheduleLabel(item)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-xs text-[#8E939C] mt-1"
                  >
                    {item.service_address ||
                      item.family_city ||
                      "Location shared in request"}
                  </Text>
                </View>
                <View className="flex-row gap-2">
                  <TouchableOpacity
                    onPress={() => setSelectedRequest(item)}
                    className="flex-1 py-2 rounded-full border border-brown/30 dark:border-orangeRed/30 items-center"
                  >
                    <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                      View User Profile
                    </Text>
                  </TouchableOpacity>
                  {item.status === "requested" && (
                    <TouchableOpacity
                      onPress={() => handleRequest(item, "accepted")}
                      disabled={isUpdating}
                      className="flex-1 py-2 rounded-full bg-brown dark:bg-[#eb6b31] items-center"
                    >
                      <Text className="text-xs font-bold text-[#FDF6E9]">
                        Accept Request
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            </SwipeToDelete>
          )}
        />
      )}

      <Modal
        visible={Boolean(selectedRequest)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRequest(null)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <View className="bg-bgLight dark:bg-bgDark rounded-t-3xl px-5 pt-6 pb-8">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              User Profile
            </Text>
            {selectedRequest && (
              <>
                <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
                  {selectedRequest.family_name}
                </Text>
                <Text className="mt-1 text-sm text-[#8E939C]">
                  {selectedRequest.family_city || "Location not provided"}
                </Text>
                <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
                  <Text className="text-xs font-bold uppercase text-brown dark:text-orangeRed">
                    Care request
                  </Text>
                  <Text className="mt-2 font-semibold text-textLight dark:text-textDark">
                    {selectedRequest.elder_name
                      ? `Elder: ${selectedRequest.elder_name}`
                      : "Elder details to be discussed"}
                  </Text>
                  <Text className="mt-1 text-sm text-[#8E939C]">
                    {selectedRequest.service_name || "Care service"}
                  </Text>
                  <Text className="mt-1 text-sm text-[#8E939C]">
                    {scheduleLabel(selectedRequest)}
                  </Text>
                  <Text className="mt-1 text-sm text-[#8E939C]">
                    {selectedRequest.service_address ||
                      "Service address shared with request"}
                  </Text>
                </View>
                {selectedRequest.status === "requested" && (
                  <View className="flex-row gap-3 mt-5">
                    <TouchableOpacity
                      onPress={() => handleRequest(selectedRequest, "rejected")}
                      disabled={isUpdating}
                      className="flex-1 items-center rounded-2xl border border-red-500/40 py-3"
                    >
                      <Text className="font-bold text-red-600">Decline</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleRequest(selectedRequest, "accepted")}
                      disabled={isUpdating}
                      className="flex-1 items-center rounded-2xl bg-brown dark:bg-orangeRed py-3"
                    >
                      <Text className="font-bold text-[#FDF6E9]">
                        Accept Request
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
            <TouchableOpacity
              onPress={() => setSelectedRequest(null)}
              className="items-center mt-4"
            >
              <Text className="font-semibold text-brown dark:text-orangeRed">
                Close
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
