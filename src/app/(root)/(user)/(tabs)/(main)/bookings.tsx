import { useSupabase } from "@/hooks/useSupabase";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { useUser } from "@clerk/expo";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useMemo, useState } from "react";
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

type Booking = {
  id: string;
  caretaker_id: string;
  provider_name: string;
  service_name: string | null;
  service_address: string | null;
  start_time: string;
  end_time: string;
  hours: number | null;
  hourly_rate: number;
  total_amount: number | null;
  status: string;
  created_at: string;
};

function statusLabel(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusCardClass(status: string) {
  if (status === "accepted" || status === "ongoing") {
    return "bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-700/50";
  }
  if (status === "rejected" || status === "cancelled") {
    return "bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-700/50";
  }
  return "bg-white dark:bg-[#0A1634] border-[#8E939C]/30";
}

function statusBadgeClass(status: string) {
  if (status === "accepted" || status === "ongoing")
    return "bg-green-200 dark:bg-green-900/60 text-green-800 dark:text-green-200";
  if (status === "rejected" || status === "cancelled")
    return "bg-red-200 dark:bg-red-900/60 text-red-800 dark:text-red-200";
  return "bg-[#8E939C]/15 text-[#6B7280] dark:text-[#D1D5DB]";
}

export default function UserBookingsScreen() {
  const { user } = useUser();
  const userId = user?.id;
  const supabase = useSupabase();
  const [filter, setFilter] = useState<"upcoming" | "past">("upcoming");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setNow(Date.now());
    const { data, error } = await supabase.rpc("get_user_bookings", {
      p_family_id: userId,
    });
    if (error) Alert.alert("Could not load bookings", error.message);
    else setBookings((data || []) as Booking[]);
    setIsLoading(false);
  }, [supabase, userId]);

  useFocusEffect(
    useCallback(() => {
      void loadBookings();
    }, [loadBookings]),
  );

  const displayedBookings = useMemo(
    () =>
      bookings.filter((booking) => {
        const isPast =
          new Date(booking.end_time).getTime() < now ||
          booking.status === "completed";
        return filter === "past" ? isPast : !isPast;
      }),
    [bookings, filter, now],
  );

  const cancelBooking = async () => {
    if (!selectedBooking || !userId) return;
    setIsCancelling(true);
    const { error } = await supabase
      .from("bookings")
      .update({ status: "cancelled", cancel_reason: "Cancelled by user" })
      .eq("id", selectedBooking.id)
      .eq("family_id", userId)
      .in("status", ["requested", "accepted"]);
    setIsCancelling(false);
    if (error) {
      Alert.alert("Could not cancel booking", error.message);
      return;
    }
    setSelectedBooking(null);
    await loadBookings();
    Alert.alert("Request cancelled", "The CareFamily has been notified.");
  };

  const deleteBooking = (booking: Booking) => {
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
              .eq("id", booking.id)
              .eq("family_id", userId || "")
              .in("status", ["rejected", "cancelled"]);
            if (error) Alert.alert("Could not delete request", error.message);
            else await loadBookings();
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-bgLight dark:bg-bgDark">
      <View className="px-5 pt-3 pb-2">
        <Text className="text-2xl font-bold text-textLight dark:text-textDark mb-1">
          My Care Bookings
        </Text>
        <Text className="text-xs text-[#8E939C] mb-4">
          Track your care requests, schedules, prices, and provider responses.
        </Text>
        <View className="flex-row bg-[#8E939C]/15 p-1 rounded-2xl mb-3">
          <TouchableOpacity
            onPress={() => setFilter("upcoming")}
            className={`flex-1 py-2 rounded-xl items-center ${filter === "upcoming" ? "bg-white dark:bg-[#0A1634] shadow-sm" : ""}`}
          >
            <Text
              className={`text-xs font-bold ${filter === "upcoming" ? "text-brown dark:text-orangeRed" : "text-[#8E939C]"}`}
            >
              Upcoming
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFilter("past")}
            className={`flex-1 py-2 rounded-xl items-center ${filter === "past" ? "bg-white dark:bg-[#0A1634] shadow-sm" : ""}`}
          >
            <Text
              className={`text-xs font-bold ${filter === "past" ? "text-brown dark:text-orangeRed" : "text-[#8E939C]"}`}
            >
              Past Visits
            </Text>
          </TouchableOpacity>
        </View>
      </View>
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#A24B2A" />
        </View>
      ) : (
        <FlatList
          data={displayedBookings}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={isLoading}
              onRefresh={loadBookings}
              tintColor="#A24B2A"
            />
          }
          contentContainerClassName="px-5 pt-2 pb-12"
          ListEmptyComponent={
            <View className="items-center py-16">
              <SymbolView
                name="calendar.badge.clock"
                size={48}
                tintColor="#8E939C"
              />
              <Text className="font-bold text-base text-textLight dark:text-textDark mt-3">
                No bookings found
              </Text>
              <Text className="text-xs text-[#8E939C] text-center mt-1 px-8">
                Your submitted care requests will appear here.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <SwipeToDelete
              enabled={["rejected", "cancelled"].includes(
                item.status.toLowerCase(),
              )}
              onDelete={() => deleteBooking(item)}
            >
              <TouchableOpacity
                onPress={() => setSelectedBooking(item)}
                activeOpacity={0.9}
                className={`${statusCardClass(item.status)} rounded-2xl p-4 border-[1.5px] mb-3 shadow-md`}
              >
                <View className="flex-row justify-between items-start mb-2">
                  <View className="flex-1 mr-2">
                    <Text className="font-bold text-base text-textLight dark:text-textDark">
                      {item.provider_name}
                    </Text>
                  </View>
                  <View
                    className={`rounded-full px-2.5 py-1 ${statusBadgeClass(
                      item.status,
                    )
                      .split(" ")
                      .filter((value) => value.startsWith("bg-"))
                      .join(" ")}`}
                  >
                    <Text
                      className={`text-[10px] font-bold ${statusBadgeClass(
                        item.status,
                      )
                        .split(" ")
                        .filter((value) => value.startsWith("text-"))
                        .join(" ")}`}
                    >
                      {statusLabel(item.status)}
                    </Text>
                  </View>
                </View>
                <View className="bg-brown/10 dark:bg-orangeRed/15 p-3 rounded-xl mb-3">
                  <Text className="text-[10px] font-bold uppercase text-brown dark:text-orangeRed">
                    Booked service
                  </Text>
                  <Text className="mt-1 text-sm font-semibold text-textLight dark:text-textDark">
                    {item.service_name || "Care service"}
                  </Text>
                </View>
                <View className="bg-[#8E939C]/10 dark:bg-white/5 p-3 rounded-xl mb-3">
                  <Text className="text-xs font-semibold text-textLight dark:text-textDark">
                    {new Date(item.start_time).toLocaleDateString()}
                  </Text>
                  <Text className="text-xs text-[#8E939C] mt-1">
                    {new Date(item.start_time).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}{" "}
                    -{" "}
                    {new Date(item.end_time).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                    {item.hours
                      ? ` · ${Number(item.hours).toFixed(1)} hours`
                      : ""}
                  </Text>
                  <Text className="text-xs text-[#8E939C] mt-1">
                    Booked on {new Date(item.created_at).toLocaleString()}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-xs text-[#8E939C] mt-1"
                  >
                    {item.service_address ||
                      "Service location saved in your profile"}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                    ₹{Number(item.total_amount || 0).toFixed(2)} total
                  </Text>
                  <Text className="text-xs text-[#8E939C]">
                    ₹{item.hourly_rate}/hr
                  </Text>
                </View>
              </TouchableOpacity>
            </SwipeToDelete>
          )}
        />
      )}

      <Modal
        visible={Boolean(selectedBooking)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedBooking(null)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setSelectedBooking(null)}
            className="absolute inset-0"
          />
          <View className="bg-bgLight dark:bg-bgDark rounded-t-3xl px-5 pt-6 pb-8">
            {selectedBooking && (
              <>
                <Text className="text-xl font-bold text-textLight dark:text-textDark">
                  Booking details
                </Text>
                <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
                  {selectedBooking.provider_name}
                </Text>
                <Text className="mt-1 text-sm text-brown dark:text-orangeRed">
                  {selectedBooking.service_name || "Care service"}
                </Text>
                <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
                  <Text className="text-sm text-[#8E939C]">
                    {new Date(selectedBooking.start_time).toLocaleDateString()}
                  </Text>
                  <Text className="mt-1 text-sm text-textLight dark:text-textDark">
                    {new Date(selectedBooking.start_time).toLocaleTimeString(
                      [],
                      { hour: "numeric", minute: "2-digit" },
                    )}{" "}
                    -{" "}
                    {new Date(selectedBooking.end_time).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </Text>
                  <Text className="mt-1 text-sm text-[#8E939C]">
                    Booked on{" "}
                    {new Date(selectedBooking.created_at).toLocaleString()}
                  </Text>
                  <Text className="mt-1 text-sm text-[#8E939C]">
                    {selectedBooking.hours
                      ? `${Number(selectedBooking.hours).toFixed(1)} hours`
                      : "Duration pending"}{" "}
                    · ₹{Number(selectedBooking.total_amount || 0).toFixed(2)}{" "}
                    total
                  </Text>
                  <Text className="mt-1 text-sm text-[#8E939C]">
                    {selectedBooking.service_address ||
                      "Saved profile location"}
                  </Text>
                </View>
                <View className="flex-row gap-3 mt-5">
                  <TouchableOpacity
                    onPress={() =>
                      router.push(
                        `/provider/${selectedBooking.caretaker_id}` as any,
                      )
                    }
                    className="flex-1 items-center rounded-2xl border border-brown/30 py-3"
                  >
                    <Text className="font-bold text-brown dark:text-orangeRed">
                      View Full Profile
                    </Text>
                  </TouchableOpacity>
                  {["requested", "accepted"].includes(
                    selectedBooking.status,
                  ) && (
                    <TouchableOpacity
                      onPress={cancelBooking}
                      disabled={isCancelling}
                      className="flex-1 items-center rounded-2xl bg-red-500 py-3"
                    >
                      <Text className="font-bold text-white">
                        {isCancelling ? "Cancelling..." : "Cancel Request"}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}
            <TouchableOpacity
              onPress={() => setSelectedBooking(null)}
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
