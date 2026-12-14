import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { delaySurchargePercent } from "@/lib/serviceLifecycle";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { useUser } from "@clerk/expo";
import { router, useFocusEffect } from "expo-router";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  PanResponder,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Booking = {
  id: string;
  family_id: string;
  booked_by: string | null;
  circle_name: string | null;
  elder_name: string | null;
  caretaker_id: string;
  provider_name: string;
  service_name: string | null;
  service_address: string | null;
  special_instructions: string | null;
  start_time: string;
  end_time: string;
  hours: number | null;
  hourly_rate: number;
  total_amount: number | null;
  approved_end_at: string | null;
  actual_start_at: string | null;
  actual_end_at: string | null;
  actual_duration_seconds: number | null;
  first_hour_fee: number | null;
  additional_duration_fee: number | null;
  delay_fee: number | null;
  delay_minutes: number | null;
  delay_multiplier: number | null;
  status: string;
  created_at: string;
  review_rating: number | null;
  review_comment: string | null;
  review_created_at: string | null;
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
  return "bg-surfaceLight dark:bg-surfaceDark border-[#8E939C]/30";
}

function statusBadgeClass(status: string) {
  if (status === "accepted" || status === "ongoing")
    return "bg-green-200 dark:bg-green-900/60 text-green-800 dark:text-green-200";
  if (status === "rejected" || status === "cancelled")
    return "bg-red-200 dark:bg-red-900/60 text-red-800 dark:text-red-200";
  return "bg-[#8E939C]/15 text-[#6B7280] dark:text-[#D1D5DB]";
}

export default function UserBookingsScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(user)/(tabs)/(main)/home" },
      { path: "/(root)/(user)/(tabs)/(main)/search" },
      { path: "/(root)/(user)/(tabs)/(main)/group" },
      { path: "/(root)/(user)/(tabs)/(main)/bookings" },
      { path: "/(root)/(user)/(tabs)/userProfile" },
    ],
    "/(root)/(user)/(tabs)/(main)/bookings",
  );
  const { user } = useUser();
  const userId = user?.id;
  const supabase = useSupabase();
  const [filter, setFilter] = useState<"upcoming" | "past">("upcoming");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const openBooking = (booking: Booking) => {
    setReviewRating(0);
    setReviewComment("");
    setSelectedBooking(booking);
  };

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
        const isPast = ["completed", "rejected", "cancelled"].includes(booking.status) ||
          (booking.status !== "ongoing" && new Date(booking.approved_end_at || booking.end_time).getTime() < now);
        return filter === "past" ? isPast : !isPast;
      }),
    [bookings, filter, now],
  );

  const tabPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          Math.abs(gestureState.dx) > 20 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderRelease: (_, gestureState) => {
          if (Math.abs(gestureState.dx) < 50) return;
          setFilter(gestureState.dx < 0 ? "past" : "upcoming");
        },
      }),
    [],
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

  const submitReview = async () => {
    if (!selectedBooking || !userId || selectedBooking.family_id !== userId || selectedBooking.status !== "completed" || reviewRating < 1 || isSubmittingReview) return;
    setIsSubmittingReview(true);
    const { error } = await supabase.rpc("submit_booking_review", {
      p_booking_id: selectedBooking.id,
      p_rating: reviewRating,
      p_comment: reviewComment.trim() || null,
    });
    setIsSubmittingReview(false);
    if (error) {
      Alert.alert("Could not submit review", error.message);
      return;
    }
    const reviewed = { ...selectedBooking, review_rating: reviewRating, review_comment: reviewComment.trim() || null, review_created_at: new Date().toISOString() };
    setSelectedBooking(reviewed);
    setBookings((current) => current.map((booking) => booking.id === reviewed.id ? reviewed : booking));
    void loadBookings();
  };

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabPanResponder.panHandlers}
    >
      <GradientBackdrop />
      <View {...tabSwipe.panHandlers} className="px-5 pt-3 pb-2">
        <Text className="text-2xl font-bold text-white mb-1">
          My Care Bookings
        </Text>
        <Text className="text-xs text-white/80 mb-4">
          Track care visits shared with your family and friends.
        </Text>
        <View className="flex-row bg-[#8E939C]/15 p-1 rounded-2xl mb-3">
          <TouchableOpacity
            onPress={() => setFilter("upcoming")}
            className={`flex-1 py-2 rounded-xl items-center ${filter === "upcoming" ? "bg-surfaceLight dark:bg-surfaceDark shadow-sm" : ""}`}
          >
            <Text
              className={`text-xs font-bold ${filter === "upcoming" ? "text-brown dark:text-orangeRed" : "text-mutedLight dark:text-mutedDark"}`}
            >
              Upcoming
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFilter("past")}
            className={`flex-1 py-2 rounded-xl items-center ${filter === "past" ? "bg-surfaceLight dark:bg-surfaceDark shadow-sm" : ""}`}
          >
            <Text
              className={`text-xs font-bold ${filter === "past" ? "text-brown dark:text-orangeRed" : "text-mutedLight dark:text-mutedDark"}`}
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
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          ListEmptyComponent={
            <View className="items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight px-5 py-10 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <SymbolView
                name="calendar.badge.clock"
                size={48}
                tintColor="#8E939C"
              />
              <Text className="font-bold text-base text-textLight dark:text-textDark mt-3">
                No bookings found
              </Text>
              <Text className="text-xs text-mutedLight dark:text-mutedDark text-center mt-1 px-8">
                Visits for your care circles will appear here.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <SwipeToDelete
              enabled={item.family_id === userId && ["rejected", "cancelled"].includes(item.status.toLowerCase())}
              onDelete={() => deleteBooking(item)}
            >
              <TouchableOpacity
                onPress={() => openBooking(item)}
                activeOpacity={0.9}
                className={`${statusCardClass(item.status)} rounded-2xl p-4 border mb-3 shadow-md`}
              >
                <View className="flex-row justify-between items-start mb-2">
                  <View className="flex-1 mr-2">
                    <Text className="font-bold text-base text-textLight dark:text-textDark">
                      {item.provider_name}
                    </Text>
                    {item.circle_name ? (
                      <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{item.elder_name || item.circle_name} · booked by {item.booked_by || "a member"}</Text>
                    ) : null}
                  </View>
                  <View className="flex-row items-center gap-2">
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
                    {item.family_id === userId &&
                      ["rejected", "cancelled"].includes(item.status.toLowerCase()) && (
                        <TouchableOpacity
                          onPress={() => deleteBooking(item)}
                          accessibilityRole="button"
                          accessibilityLabel="Delete request"
                          className="h-11 w-11 items-center justify-center rounded-full bg-red-100 dark:bg-red-950/60"
                        >
                          <Ionicons name="trash-outline" size={20} color="#DC2626" />
                        </TouchableOpacity>
                      )}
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
                <View className="mb-3 rounded-xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark">
                  <Text className="text-xs font-semibold text-textLight dark:text-textDark">
                    {new Date(item.start_time).toLocaleDateString()}
                  </Text>
                  <Text className="text-xs text-mutedLight dark:text-mutedDark mt-1">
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
                  <Text className="text-xs text-mutedLight dark:text-mutedDark mt-1">
                    Booked on {new Date(item.created_at).toLocaleString()}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-xs text-mutedLight dark:text-mutedDark mt-1"
                  >
                    {item.service_address ||
                      "Service location saved in your profile"}
                  </Text>
                </View>
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                    ₹{Number(item.total_amount || 0).toFixed(2)} total
                  </Text>
                  <Text className="text-xs text-mutedLight dark:text-mutedDark">
                    ₹{item.hourly_rate}/hr
                  </Text>
                </View>
                {item.status === "completed" && item.review_rating != null && (
                  <Text className="mt-3 text-xs font-semibold text-amber-600 dark:text-amber-400">Your review: {"★".repeat(item.review_rating)} {item.review_rating}/5{item.review_comment ? ` · ${item.review_comment}` : ""}</Text>
                )}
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
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 justify-end bg-black/40">
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setSelectedBooking(null)}
            className="absolute inset-0"
          />
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: "90%" }} className="bg-surfaceLight dark:bg-surfaceDark rounded-t-3xl border border-surfaceBorderLight dark:border-surfaceBorderDark" contentContainerClassName="px-5 pt-6 pb-8">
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
                {selectedBooking.circle_name ? (
                  <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">{selectedBooking.circle_name} · booked by {selectedBooking.booked_by || "a member"}</Text>
                ) : null}
                <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
                  <Text className="text-sm text-mutedLight dark:text-mutedDark">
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
                  <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                    Booked on{" "}
                    {new Date(selectedBooking.created_at).toLocaleString()}
                  </Text>
                  {selectedBooking.status === "ongoing" && selectedBooking.approved_end_at ? (
                    <Text className="mt-1 text-sm font-semibold text-brown dark:text-orangeRed">Approved service end: {new Date(selectedBooking.approved_end_at).toLocaleString()}</Text>
                  ) : null}
                  <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                    {selectedBooking.hours
                      ? `${Number(selectedBooking.hours).toFixed(1)} hours`
                      : "Duration pending"}{" "}
                    · ₹{Number(selectedBooking.total_amount || 0).toFixed(2)}{" "}
                    total
                  </Text>
                  <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                    {selectedBooking.service_address ||
                      "Saved profile location"}
                  </Text>
                  {selectedBooking.special_instructions ? (
                    <View className="mt-3 rounded-xl bg-surfaceLight dark:bg-surfaceDark p-3 border border-surfaceBorderLight dark:border-surfaceBorderDark">
                      <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                        Instructions for caretaker
                      </Text>
                      <Text className="mt-1 text-sm text-textLight dark:text-textDark">
                        {selectedBooking.special_instructions}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {selectedBooking.status === "completed" && selectedBooking.first_hour_fee != null ? (
                  <View className="mt-4 rounded-2xl border bg-surfaceLight p-4 dark:bg-surfaceDark border-surfaceBorderLight dark:border-surfaceBorderDark">
                    <Text className="text-base font-bold text-textLight dark:text-textDark">Payment summary</Text>
                    {selectedBooking.actual_start_at && selectedBooking.actual_end_at ? (
                      <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">{new Date(selectedBooking.actual_start_at).toLocaleString()} to {new Date(selectedBooking.actual_end_at).toLocaleString()} · {((selectedBooking.actual_duration_seconds || 0) / 60).toFixed(1)} minutes</Text>
                    ) : null}
                    <Text className="mt-3 text-sm text-textLight dark:text-textDark">First 1 Hour (Fixed Minimum): ₹{Number(selectedBooking.first_hour_fee).toFixed(2)}</Text>
                    <Text className="mt-2 text-sm text-textLight dark:text-textDark">Additional Duration (Pro-Rata): ₹{Number(selectedBooking.additional_duration_fee || 0).toFixed(2)}</Text>
                    {Number(selectedBooking.delay_fee || 0) > 0 ? <Text className="mt-2 text-sm text-textLight dark:text-textDark">Delay / Overtime Charge ({Number(selectedBooking.delay_minutes || 0).toFixed(1)} min, +{delaySurchargePercent(selectedBooking.delay_multiplier)}% delay fee): ₹{Number(selectedBooking.delay_fee).toFixed(2)}</Text> : null}
                    <Text className="mt-3 font-bold text-brown dark:text-orangeRed">Total Payable Amount: ₹{Number(selectedBooking.total_amount || 0).toFixed(2)}</Text>
                  </View>
                ) : null}
                {selectedBooking.status === "completed" && (
                  <View className="mt-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
                    <Text className="text-base font-bold text-textLight dark:text-textDark">Service rating & review</Text>
                    {selectedBooking.review_rating != null ? (
                      <>
                        <Text className="mt-2 text-lg font-bold text-amber-600 dark:text-amber-400">{"★".repeat(selectedBooking.review_rating)}{"☆".repeat(5 - selectedBooking.review_rating)} · {selectedBooking.review_rating}/5</Text>
                        {selectedBooking.review_comment ? <Text className="mt-2 text-sm text-textLight dark:text-textDark">{selectedBooking.review_comment}</Text> : null}
                        {selectedBooking.review_created_at ? <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">Reviewed {new Date(selectedBooking.review_created_at).toLocaleDateString()}</Text> : null}
                      </>
                    ) : selectedBooking.family_id === userId ? (
                      <>
                        <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">How was your service with {selectedBooking.provider_name}?</Text>
                        <View className="mt-2 flex-row" accessibilityRole="radiogroup">
                          {[1, 2, 3, 4, 5].map((value) => <TouchableOpacity key={value} onPress={() => setReviewRating(value)} accessibilityRole="radio" accessibilityState={{ selected: reviewRating === value }} accessibilityLabel={`${value} stars`} className="mr-1 h-11 w-11 items-center justify-center"><Text className={`text-3xl ${value <= reviewRating ? "text-amber-500" : "text-mutedLight dark:text-mutedDark"}`}>★</Text></TouchableOpacity>)}
                        </View>
                        <TextInput value={reviewComment} onChangeText={setReviewComment} multiline maxLength={1000} placeholder="Write a review (optional)" placeholderTextColor="#8E939C" className="mt-3 min-h-20 rounded-xl border border-surfaceBorderLight p-3 text-sm text-textLight dark:border-surfaceBorderDark dark:text-textDark" />
                        <TouchableOpacity onPress={() => void submitReview()} disabled={reviewRating < 1 || isSubmittingReview} className={`mt-3 items-center rounded-xl py-3 ${reviewRating < 1 || isSubmittingReview ? "bg-[#8E939C]" : "bg-brown dark:bg-actionDark"}`}><Text className="font-bold text-white">{isSubmittingReview ? "Submitting..." : "Submit review"}</Text></TouchableOpacity>
                      </>
                    ) : <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">The booking user can rate this completed service.</Text>}
                  </View>
                )}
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
                  {selectedBooking.family_id === userId && ["requested", "accepted"].includes(selectedBooking.status) && (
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
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
