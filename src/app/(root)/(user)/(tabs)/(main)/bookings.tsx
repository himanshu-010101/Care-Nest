import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { delaySurchargePercent } from "@/lib/serviceLifecycle";
import { getServiceIllustration } from "@/lib/serviceIllustrations";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { useColorScheme } from "nativewind";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
  service_names?: string[];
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
  const normalized = status.trim().toLowerCase();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function isCompletedBooking(booking: Booking) {
  const status = booking.status.trim().toLowerCase();
  return status === "completed" || (Boolean(booking.actual_end_at) && status !== "cancelled" && status !== "rejected");
}

function bookedServiceNames(booking: Booking): string[] {
  if (booking.service_names?.length) return booking.service_names;
  return booking.service_name?.split(", ").map((name) => name.trim()).filter(Boolean) || [];
}

function statusCardClass(status: string) {
  if (status.trim().toLowerCase() === "completed") {
    return "bg-surfaceLight dark:bg-surfaceDark border-surfaceBorderLight dark:border-surfaceBorderDark";
  }
  if (status === "accepted" || status === "ongoing") {
    return "bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-700/50";
  }
  if (status === "rejected" || status === "cancelled") {
    return "bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-700/50";
  }
  return "bg-surfaceLight dark:bg-surfaceDark border-[#8E939C]/30";
}

function statusBadgeClass(status: string) {
  if (status.trim().toLowerCase() === "completed")
    return "bg-green-200 dark:bg-green-900/60 text-green-800 dark:text-green-200";
  if (status === "accepted" || status === "ongoing")
    return "bg-green-200 dark:bg-green-900/60 text-green-800 dark:text-green-200";
  if (status === "rejected" || status === "cancelled")
    return "bg-red-200 dark:bg-red-900/60 text-red-800 dark:text-red-200";
  return "bg-[#8E939C]/15 text-[#6B7280] dark:text-[#D1D5DB]";
}

export default function UserBookingsScreen() {
  const { homeFilter, reviewBookingId, initialReviewRating } = useLocalSearchParams<{ homeFilter?: "upcoming" | "past"; reviewBookingId?: string; initialReviewRating?: string }>();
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
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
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

  const loadBookings = useCallback(async (openReviewId?: string, initialRating = 0) => {
    if (!userId) { setIsLoading(false); return; }
    setIsLoading(true);
    setNow(Date.now());
    const { data, error } = await supabase.rpc("get_user_bookings", {
      p_family_id: userId,
    });
    if (error) Alert.alert("Could not load bookings", error.message);
    else {
      let loaded = (data || []) as Booking[];
      const ownedBookingIds = loaded.filter((booking) => booking.family_id === userId).map((booking) => booking.id);
      if (ownedBookingIds.length) {
        const { data: bookingServices, error: serviceLinksError } = await supabase
          .from("booking_services")
          .select("booking_id, service_id")
          .in("booking_id", ownedBookingIds);
        if (serviceLinksError) console.warn("Could not load booked service links", serviceLinksError);
        else if (bookingServices?.length) {
          const serviceIds = [...new Set(bookingServices.map((link) => link.service_id))];
          const { data: services, error: servicesError } = await supabase
            .from("services")
            .select("id, name")
            .in("id", serviceIds);
          if (servicesError) console.warn("Could not load booked service names", servicesError);
          else {
            const namesById = new Map((services || []).map((service) => [service.id, service.name]));
            const namesByBooking = new Map<string, string[]>();
            bookingServices.forEach((link) => {
              const name = namesById.get(link.service_id);
              if (name) namesByBooking.set(link.booking_id, [...(namesByBooking.get(link.booking_id) || []), name]);
            });
            loaded = loaded.map((booking) => {
              const savedNames = [...new Set(namesByBooking.get(booking.id) || [])].sort();
              const rpcNames = bookedServiceNames(booking);
              return { ...booking, service_names: savedNames.length >= rpcNames.length ? savedNames : rpcNames };
            });
          }
        }
      }
      setBookings(loaded);
      if (openReviewId) {
        const reviewBooking = loaded.find((booking) =>
          booking.id === openReviewId &&
          booking.family_id === userId &&
          isCompletedBooking(booking),
        );
        if (reviewBooking) {
          setReviewRating(reviewBooking.review_rating ?? Math.min(5, Math.max(0, initialRating)));
          setReviewComment(reviewBooking.review_comment || "");
          setSelectedBooking(reviewBooking);
        }
      }
    }
    setIsLoading(false);
  }, [supabase, userId]);

  useFocusEffect(
    useCallback(() => {
      if (homeFilter === "upcoming" || homeFilter === "past") setFilter(homeFilter);
      const parsedRating = Number(initialReviewRating);
      void loadBookings(reviewBookingId, Number.isFinite(parsedRating) ? parsedRating : 0);
    }, [homeFilter, initialReviewRating, reviewBookingId, loadBookings]),
  );

  const displayedBookings = useMemo(
    () => {
      const visible = bookings.filter((booking) => {
        const status = booking.status.trim().toLowerCase();
        const isPast = isCompletedBooking(booking) || ["rejected", "cancelled"].includes(status) ||
          (status !== "ongoing" && new Date(booking.approved_end_at || booking.end_time).getTime() < now);
        return filter === "past" ? isPast : !isPast;
      });
      if (filter === "past") visible.sort((a, b) => Number(isCompletedBooking(b)) - Number(isCompletedBooking(a)) || new Date(b.actual_end_at || b.end_time).getTime() - new Date(a.actual_end_at || a.end_time).getTime());
      return visible;
    },
    [bookings, filter, now],
  );
  const completedCount = filter === "past" ? displayedBookings.filter(isCompletedBooking).length : 0;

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
    if (!selectedBooking || !userId || selectedBooking.family_id !== userId || !isCompletedBooking(selectedBooking) || reviewRating < 1 || isSubmittingReview) return;
    setIsSubmittingReview(true);
    const { error } = await supabase.rpc("submit_booking_review", {
      p_booking_id: selectedBooking.id,
      p_rating: reviewRating,
      p_comment: reviewComment.trim() || null,
    });
    setIsSubmittingReview(false);
    if (error) {
      if (error.code === "PGRST202") {
        console.warn("Review RPC is missing from Supabase. Apply supabase/029_service_reviews.sql to the connected project.", error);
        Alert.alert("Reviews unavailable", "Review submission is temporarily unavailable. Please try again later.");
      } else {
        Alert.alert("Could not submit review", error.message);
      }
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
          <Pressable
            onPress={() => setFilter("upcoming")}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === "upcoming" }}
            cssInterop={false}
            style={{ flex: 1, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: filter === "upcoming" ? (isDark ? "#07132D" : "#FFFCF6") : "transparent" }}
          >
            <Text
              cssInterop={false}
              style={{ fontSize: 14, lineHeight: 18, includeFontPadding: false, fontWeight: "700", color: filter === "upcoming" ? (isDark ? "#C73D17" : "#5C4033") : (isDark ? "#9DAAB9" : "#FDF6E9") }}
            >
              Upcoming
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter("past")}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === "past" }}
            cssInterop={false}
            style={{ flex: 1, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: filter === "past" ? (isDark ? "#07132D" : "#FFFCF6") : "transparent" }}
          >
            <Text
              cssInterop={false}
              style={{ fontSize: 14, lineHeight: 18, includeFontPadding: false, fontWeight: "700", color: filter === "past" ? (isDark ? "#C73D17" : "#5C4033") : (isDark ? "#9DAAB9" : "#FDF6E9") }}
            >
              Past Visits
            </Text>
          </Pressable>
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
              onRefresh={() => void loadBookings()}
              tintColor="#A24B2A"
            />
          }
          contentContainerClassName="px-5 pt-2 pb-12"
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          ListHeaderComponent={filter === "past" && displayedBookings.length > 0 ? (
            <View className="mb-3 rounded-2xl border border-surfaceBorderLight bg-surfaceLight px-4 py-3 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-base font-bold text-textLight dark:text-textDark">Completed Services</Text>
              <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{completedCount ? `${completedCount} completed visit${completedCount === 1 ? "" : "s"} ready to review or book again` : "Completed visits will appear here after checkout."}</Text>
            </View>
          ) : undefined}
          ListEmptyComponent={
            <View className="items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight px-5 py-10 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <SymbolView
                name="calendar.badge.clock"
                size={48}
                tintColor="#8E939C"
              />
              <Text className="font-bold text-base text-textLight dark:text-textDark mt-3">
                {filter === "past" ? "No past visits yet" : "No upcoming bookings"}
              </Text>
              <Text className="text-xs text-mutedLight dark:text-mutedDark text-center mt-1 px-8">
                {filter === "past" ? "Completed service cards will appear here after checkout." : "Visits for your care circles will appear here."}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <>
            {filter === "past" && index === completedCount && completedCount < displayedBookings.length ? <Text className="mb-2 mt-2 px-1 text-xs font-bold uppercase tracking-wider text-white">Other Past Visits</Text> : null}
            <SwipeToDelete
              enabled={item.family_id === userId && ["rejected", "cancelled"].includes(item.status.toLowerCase())}
              onDelete={() => deleteBooking(item)}
            >
              <TouchableOpacity
                onPress={() => openBooking(item)}
                activeOpacity={0.9}
                className={`${statusCardClass(isCompletedBooking(item) ? "completed" : item.status)} rounded-2xl p-4 border mb-3 shadow-md`}
              >
                <View className="flex-row justify-between items-start mb-2">
                  <View className="flex-1 mr-2">
                    <Text className="font-bold text-base text-textLight dark:text-textDark">
                      {isCompletedBooking(item) ? bookedServiceNames(item).join(", ") || "Completed service" : item.provider_name}
                    </Text>
                    {isCompletedBooking(item) ? <Text className="mt-1 text-xs font-semibold text-mutedLight dark:text-mutedDark">With {item.provider_name}</Text> : null}
                    {item.circle_name ? (
                      <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{item.elder_name || item.circle_name} · booked by {item.booked_by || "a member"}</Text>
                    ) : null}
                  </View>
                  <View className="flex-row items-center gap-2">
                    <View
                      className={`rounded-full px-2.5 py-1 ${statusBadgeClass(
                        isCompletedBooking(item) ? "completed" : item.status,
                      )
                        .split(" ")
                        .filter((value) => value.startsWith("bg-"))
                        .join(" ")}`}
                    >
                      <Text
                        className={`text-[10px] font-bold ${statusBadgeClass(
                          isCompletedBooking(item) ? "completed" : item.status,
                        )
                          .split(" ")
                          .filter((value) => value.startsWith("text-"))
                          .join(" ")}`}
                      >
                        {isCompletedBooking(item) ? "Completed" : statusLabel(item.status)}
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
                <View className="mb-3 rounded-xl bg-brown/10 p-3 dark:bg-orangeRed/15">
                  <Text className="mb-2 text-[10px] font-bold uppercase text-brown dark:text-orangeRed">Booked services</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {(bookedServiceNames(item).length ? bookedServiceNames(item) : ["Care service"]).map((serviceName) => {
                      const illustration = getServiceIllustration(serviceName);
                      return <View key={serviceName} className="flex-row items-center rounded-xl border border-surfaceBorderLight bg-surfaceLight px-2 py-1.5 dark:border-surfaceBorderDark dark:bg-surfaceDark" style={{ maxWidth: "100%" }}>
                        {illustration ? <Image source={illustration} contentFit="contain" cachePolicy="memory-disk" style={{ width: 32, height: 32, marginRight: 8, borderRadius: 6 }} /> : <View className="mr-2 h-8 w-8 items-center justify-center rounded-md bg-brown/10 dark:bg-orangeRed/20"><Ionicons name="heart" size={17} color="#5C4033" /></View>}
                        <Text className="text-sm font-semibold text-textLight dark:text-textDark" style={{ flexShrink: 1 }}>{serviceName}</Text>
                      </View>;
                    })}
                  </View>
                  {isCompletedBooking(item) ? <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">CareFamily member: {item.provider_name}</Text> : null}
                </View>
                <View className="mb-3 rounded-xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark">
                  <Text className="text-xs font-semibold text-textLight dark:text-textDark">
                    {new Date(isCompletedBooking(item) ? item.actual_end_at || item.end_time : item.start_time).toLocaleDateString()}
                  </Text>
                  <Text className="text-xs text-mutedLight dark:text-mutedDark mt-1">
                    {new Date(isCompletedBooking(item) ? item.actual_start_at || item.start_time : item.start_time).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}{" "}
                    -{" "}
                    {new Date(isCompletedBooking(item) ? item.actual_end_at || item.end_time : item.end_time).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                    {isCompletedBooking(item) && item.actual_duration_seconds
                      ? ` · ${(Number(item.actual_duration_seconds) / 3600).toFixed(1)} hours`
                      : item.hours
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
                {isCompletedBooking(item) && item.review_rating != null && (
                  <Text className="mt-3 text-xs font-semibold text-amber-600 dark:text-amber-400">Your review: {"★".repeat(item.review_rating)} {item.review_rating}/5{item.review_comment ? ` · ${item.review_comment}` : ""}</Text>
                )}
                {isCompletedBooking(item) && (
                  <View className="mt-4 flex-row flex-wrap gap-2">
                    <TouchableOpacity onPress={(event) => { event.stopPropagation(); openBooking(item); }} className="rounded-full border border-brown/30 px-3 py-2 dark:border-orangeRed/40" accessibilityRole="button">
                      <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                        {item.review_rating != null ? "View Review" : item.family_id === userId ? "Rate & Review" : "View Details"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={(event) => { event.stopPropagation(); router.push({ pathname: "/(root)/(user)/(tabs)/(main)/search", params: { service: bookedServiceNames(item)[0] || "" } }); }} className="rounded-full bg-brown px-3 py-2 dark:bg-actionDark" accessibilityRole="button">
                      <Text className="text-xs font-bold text-white">Book Again</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </TouchableOpacity>
            </SwipeToDelete>
            </>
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
                  {bookedServiceNames(selectedBooking).join(", ") || "Care service"}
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
                {isCompletedBooking(selectedBooking) && selectedBooking.first_hour_fee != null ? (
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
                {isCompletedBooking(selectedBooking) && (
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
