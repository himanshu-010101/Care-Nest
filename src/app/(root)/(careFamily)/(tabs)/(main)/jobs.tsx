import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { SwipeToDelete } from "@/components/SwipeToDelete";
import { chatsOfType } from "@/lib/chatTypes";
import { canStartService } from "@/lib/serviceLifecycle";
import type { CareFamilyGroupChat } from "@/lib/careCircles";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { useUser } from "@clerk/expo";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Modal,
  PanResponder,
  RefreshControl,
  ScrollView,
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
  family_age?: number | null;
  family_gender?: string | null;
  elder_name: string | null;
  elder_age?: number | null;
  elder_gender?: string | null;
  elder_blood_group?: string | null;
  elder_medical_conditions?: string | null;
  elder_allergies?: string | null;
  elder_mobility?: string | null;
  elder_languages?: string[] | null;
  service_address: string | null;
  special_instructions: string | null;
  start_time: string;
  end_time: string;
  total_amount: number | null;
  status: string;
  service_name: string | null;
};

const requestTabOrder: ("available" | "active" | "closed")[] = [
  "available",
  "active",
  "closed",
];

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
  return "bg-surfaceLight dark:bg-surfaceDark border-[#8E939C]/30";
}

function requestBadgeClass(status: string) {
  if (status === "accepted" || status === "ongoing")
    return "bg-green-200 dark:bg-green-900/60 text-green-800 dark:text-green-200";
  if (status === "rejected" || status === "cancelled")
    return "bg-red-200 dark:bg-red-900/60 text-red-800 dark:text-red-200";
  return "bg-[#8E939C]/15 text-[#6B7280] dark:text-[#D1D5DB]";
}

export default function CareFamilyJobsScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/charts" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/(main)/jobs",
  );
  const { user } = useUser();
  const userId = user?.id;
  const supabase = useSupabase();
  const [filter, setFilter] = useState<"available" | "active" | "closed">(
    "available",
  );
  const [requests, setRequests] = useState<Request[]>([]);
  const [groupByBooking, setGroupByBooking] = useState<Record<string, string>>({});
  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [arrival, setArrival] = useState<{
    bookingId: string;
    checked_in_at: string | null;
    phone: string | null;
  } | null>(null);

  const loadArrival = useCallback(async (bookingId: string) => {
    const { data, error } = await supabase.rpc("get_booking_arrival", {
      p_booking_id: bookingId,
    });
    if (error) {
      Alert.alert("Could not check arrival", error.message);
      return null;
    }
    setArrival(data?.[0] ? { ...data[0], bookingId } : null);
    return data?.[0] ?? null;
  }, [supabase]);

  const checkIn = async (request: Request) => {
    setIsCheckingIn(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert("Location needed", "Allow location access to check in at the service address.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      if (position.coords.accuracy == null || position.coords.accuracy > 100) {
        Alert.alert("Location is not precise enough", "Move to an open area and try again.");
        return;
      }
      const { error } = await supabase.rpc("check_in_for_booking", {
        p_booking_id: request.id,
        p_latitude: position.coords.latitude,
        p_longitude: position.coords.longitude,
        p_accuracy: position.coords.accuracy,
      });
      if (error) {
        Alert.alert("Could not check in", error.message);
        return;
      }
      await loadArrival(request.id);
      Alert.alert("Arrival confirmed", "You can now call the user or start the service.");
    } catch (error) {
      Alert.alert("Could not get location", error instanceof Error ? error.message : "Try again.");
    } finally {
      setIsCheckingIn(false);
    }
  };

  const callUser = async (phone: string) => {
    try {
      await Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`);
    } catch {
      Alert.alert("Could not open the dialer", "Please use your phone app to call.");
    }
  };

  const loadRequests = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    const { data, error } = await supabase.rpc(
      "get_care_requests_for_caretaker",
      { p_caretaker_id: userId },
    );
    if (error) Alert.alert("Could not load requests", error.message);
    else {
      const { data: groupData, error: groupError } = await supabase.rpc("get_my_care_family_group_chats");
      if (groupError) console.warn("Could not load CareFamily chats", groupError.message);
      else {
        setGroupByBooking(Object.fromEntries(
          chatsOfType((groupData || []) as CareFamilyGroupChat[], "care_family_group")
            .map((group) => [group.booking_id, group.id]),
        ));
      }
      const loadedRequests = (data || []) as Request[];
      const requestIds = loadedRequests.map((request) => request.id);
      if (requestIds.length > 0) {
        const { data: instructionRows } = await supabase
          .from("bookings")
          .select("id, special_instructions")
          .in("id", requestIds)
          .eq("caretaker_id", userId);
        const instructionsById = new Map(
          (instructionRows || []).map((row) => [
            row.id as string,
            row.special_instructions as string | null,
          ]),
        );
        setRequests(
          loadedRequests.map((request) => ({
            ...request,
            special_instructions:
              instructionsById.get(request.id) ??
              request.special_instructions ??
              null,
          })),
        );
      } else {
        setRequests(loadedRequests);
      }
    }
    setIsLoading(false);
  }, [supabase, userId]);

  const startService = async (request: Request) => {
    if (!canStartService(request.status, request.start_time, Date.now()) || isUpdating) return;
    setIsUpdating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert("Location required", "Allow location access to verify the service address.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (position.coords.accuracy == null) {
        Alert.alert("Location unavailable", "A precise GPS fix is required. Try again outside.");
        return;
      }
      const { error } = await supabase.rpc("start_booking_service", {
        p_booking_id: request.id,
        p_latitude: position.coords.latitude,
        p_longitude: position.coords.longitude,
        p_accuracy: position.coords.accuracy,
      });
      if (error) {
        Alert.alert("Could not start service", error.message);
        return;
      }
      setSelectedRequest(null);
      setArrival(null);
      await loadRequests();
      Alert.alert("Service started", "Your CareFamily chat now shows the active service timer.");
    } catch (error) {
      Alert.alert("Location verification failed", error instanceof Error ? error.message : "Try again at the service address.");
    } finally {
      setIsUpdating(false);
    }
  };

  useFocusEffect(useCallback(() => {
    void loadRequests();
  }, [loadRequests]));

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const handleRequest = async (
    request: Request,
    status: "accepted" | "rejected",
  ) => {
    setIsUpdating(true);
    try {
      if (status === "accepted" && userId) {
        const { data: activeBookings, error: checkError } = await supabase
          .from("bookings")
          .select("id, start_time, end_time, status")
          .eq("caretaker_id", userId)
          .neq("id", request.id)
          .in("status", ["accepted", "ongoing"]);
        if (checkError) throw checkError;

        const requestedStart = Date.parse(request.start_time);
        const requestedEnd = Date.parse(request.end_time);
        const conflict = (activeBookings || []).find((booking) =>
          Date.parse(request.start_time) < Date.parse(booking.end_time) &&
          Date.parse(request.end_time) > Date.parse(booking.start_time),
        );

        if (conflict) {
          let conflictingRequest = requests.find((item) => item.id === conflict.id);
          if (!conflictingRequest) {
            const { data, error } = await supabase.rpc(
              "get_care_requests_for_caretaker",
              { p_caretaker_id: userId },
            );
            if (error) throw error;
            conflictingRequest = ((data || []) as Request[]).find(
              (item) => item.id === conflict.id,
            );
            if (conflictingRequest) setRequests((current) => [
              ...current.filter((item) => item.id !== conflictingRequest!.id),
              conflictingRequest!,
            ]);
          }
          setIsUpdating(false);
          const conflictTime = scheduleLabel({
            ...request,
            start_time: conflict.start_time,
            end_time: conflict.end_time,
          });
          Alert.alert(
            "Schedule conflict",
            `This request overlaps another ${conflict.status} booking (${conflictTime}). Review that booking before accepting this request.`,
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "View Existing Booking",
                onPress: () => {
                  if (conflictingRequest) void openRequestDetails(conflictingRequest);
                  else router.push("/(root)/(careFamily)/(tabs)/(main)/jobs");
                },
              },
            ],
          );
          return;
        }
        if (!Number.isFinite(requestedStart) || !Number.isFinite(requestedEnd)) {
          throw new Error("Could not verify this request's scheduled time.");
        }
      }

      const { error } = await supabase
        .from("bookings")
        .update({ status })
        .eq("id", request.id)
        .eq("caretaker_id", userId || "");
      if (error) throw error;
      setSelectedRequest(null);
      await loadRequests();
      Alert.alert(
        status === "accepted" ? "Request accepted" : "Request declined",
        status === "accepted"
          ? "The user has been notified that you accepted their request."
          : "The request was declined.",
      );
    } catch (error) {
      Alert.alert(
        status === "accepted" ? "Could not check or accept request" : "Could not update request",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setIsUpdating(false);
    }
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

  const tabPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          Math.abs(gestureState.dx) > 20 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
        onPanResponderRelease: (_, gestureState) => {
          if (Math.abs(gestureState.dx) < 50) return;
          const currentIndex = requestTabOrder.indexOf(filter);
          const nextIndex = Math.max(
            0,
            Math.min(
              requestTabOrder.length - 1,
              currentIndex + (gestureState.dx < 0 ? 1 : -1),
            ),
          );
          setFilter(requestTabOrder[nextIndex]);
        },
      }),
    [filter],
  );

  const openRequestDetails = async (request: Request) => {
    setArrival(null);
    setSelectedRequest(request);
    if (!["accepted", "ongoing"].includes(request.status)) return;
    await loadArrival(request.id);
  };
  const selectedArrival =
    arrival?.bookingId === selectedRequest?.id ? arrival : null;

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabPanResponder.panHandlers}
    >
      <GradientBackdrop />
      <View {...tabSwipe.panHandlers} className="px-5 pt-3 pb-2">
        <Text className="text-2xl font-bold text-white mb-1">
          Care Jobs & Requests
        </Text>
        <Text className="text-xs text-white/80 mb-4">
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
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          refreshControl={
            <RefreshControl
              refreshing={isLoading}
              onRefresh={loadRequests}
              tintColor="#A24B2A"
            />
          }
          ListEmptyComponent={
            <Text className="mt-8 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-5 text-center text-sm text-textLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-textDark">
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
              <View className={`${requestCardClass(item.status)} rounded-2xl p-4 border mb-3 shadow-md`}>
                <TouchableOpacity
                  onPress={() => openRequestDetails(item)}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel={`View request from ${item.family_name || "care user"}`}
                >
                <View className="flex-row justify-between items-start mb-1.5">
                  <View className="flex-1 mr-2">
                    <View
                      className={`flex-row items-center ${["rejected", "cancelled"].includes(item.status.toLowerCase()) ? "min-h-11" : ""}`}
                    >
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
                  <View className="items-end">
                    <Text className="font-bold text-base text-brown dark:text-orangeRed">
                      ₹{Number(item.total_amount || 0).toFixed(2)} total
                    </Text>
                  </View>
                </View>
                <View className="mb-3 rounded-xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark">
                  <Text className="text-xs font-semibold text-textLight dark:text-textDark mb-1">
                    {item.service_name || "Care service requested"}
                  </Text>
                  <Text className="text-xs text-mutedLight dark:text-mutedDark">
                    {scheduleLabel(item)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-xs text-mutedLight dark:text-mutedDark mt-1"
                  >
                    {item.service_address ||
                      item.family_city ||
                      "Location shared in request"}
                  </Text>
                  {item.special_instructions ? (
                    <Text
                      numberOfLines={2}
                      className="mt-2 text-xs text-textLight dark:text-textDark"
                    >
                      <Text className="font-bold text-brown dark:text-orangeRed">
                        Note: {" "}
                      </Text>
                      {item.special_instructions}
                    </Text>
                  ) : null}
                </View>
                </TouchableOpacity>
                {item.status === "requested" && (
                  <View className="mt-3 flex-row gap-2">
                    <TouchableOpacity
                      onPress={() => handleRequest(item, "rejected")}
                      disabled={isUpdating}
                      accessibilityRole="button"
                      className="flex-1 items-center rounded-full border border-red-500/40 py-2.5"
                    >
                      <Text className="text-xs font-bold text-red-600 dark:text-red-400">
                        Decline Request
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleRequest(item, "accepted")}
                      disabled={isUpdating}
                      accessibilityRole="button"
                      className="flex-1 items-center rounded-full bg-brown py-2.5 dark:bg-actionDark"
                    >
                      <Text className="text-xs font-bold text-white">
                        Accept Request
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
                {["rejected", "cancelled"].includes(item.status.toLowerCase()) && (
                  <TouchableOpacity
                    onPress={() => deleteRequest(item)}
                    accessibilityRole="button"
                    accessibilityLabel="Delete request"
                    className="mt-3 flex-row items-center justify-center rounded-full bg-red-100 py-2 dark:bg-red-950/60"
                  >
                    <Ionicons name="trash-outline" size={15} color="#DC2626" />
                    <Text className="ml-2 text-xs font-bold text-red-600 dark:text-red-400">Delete Request</Text>
                  </TouchableOpacity>
                )}
              </View>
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
          <ScrollView
            className="max-h-[78%] bg-surfaceLight dark:bg-surfaceDark rounded-t-3xl border border-surfaceBorderLight dark:border-surfaceBorderDark"
            contentContainerClassName="px-5 pt-6 pb-8"
          >
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              User Profile
            </Text>
            {selectedRequest && (
              <>
                <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
                  {selectedRequest.family_name}
                </Text>
                <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                  {selectedRequest.family_city || "Location not provided"}
                </Text>
                {(selectedRequest.family_age != null || selectedRequest.family_gender) && (
                  <View className="mt-3 flex-row flex-wrap gap-2">
                    {selectedRequest.family_age != null && (
                      <Text className="rounded-full border border-surfaceBorderLight bg-surfaceLight px-3 py-1 text-xs text-mutedLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-mutedDark">
                        Age {selectedRequest.family_age}
                      </Text>
                    )}
                    {selectedRequest.family_gender && (
                      <Text className="rounded-full border border-surfaceBorderLight bg-surfaceLight px-3 py-1 text-xs capitalize text-mutedLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-mutedDark">
                        {selectedRequest.family_gender}
                      </Text>
                    )}
                  </View>
                )}
                <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
                  <Text className="text-xs font-bold uppercase text-brown dark:text-orangeRed">
                    Care request
                  </Text>
                  <Text className="mt-2 font-semibold text-textLight dark:text-textDark">
                    {selectedRequest.elder_name
                      ? `Elder: ${selectedRequest.elder_name}`
                      : "Elder details to be discussed"}
                  </Text>
                  {(selectedRequest.elder_age != null || selectedRequest.elder_gender || selectedRequest.elder_blood_group) && (
                    <View className="mt-2 flex-row flex-wrap gap-2">
                      {selectedRequest.elder_age != null && (
                        <Text className="rounded-full border border-surfaceBorderLight bg-surfaceLight px-3 py-1 text-xs text-mutedLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-mutedDark">
                          Age {selectedRequest.elder_age}
                        </Text>
                      )}
                      {selectedRequest.elder_gender && (
                        <Text className="rounded-full border border-surfaceBorderLight bg-surfaceLight px-3 py-1 text-xs capitalize text-mutedLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-mutedDark">
                          {selectedRequest.elder_gender}
                        </Text>
                      )}
                      {selectedRequest.elder_blood_group && (
                        <Text className="rounded-full border border-surfaceBorderLight bg-surfaceLight px-3 py-1 text-xs text-mutedLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-mutedDark">
                          Blood group {selectedRequest.elder_blood_group}
                        </Text>
                      )}
                    </View>
                  )}
                  {(selectedRequest.elder_medical_conditions || selectedRequest.elder_allergies || selectedRequest.elder_mobility || (selectedRequest.elder_languages && selectedRequest.elder_languages.length > 0)) && (
                    <View className="mt-3 rounded-xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark">
                      <Text className="text-xs font-bold text-brown dark:text-orangeRed">Care details</Text>
                      {selectedRequest.elder_medical_conditions && <Text className="mt-1 text-sm text-textLight dark:text-textDark">Conditions: {selectedRequest.elder_medical_conditions}</Text>}
                      {selectedRequest.elder_allergies && <Text className="mt-1 text-sm text-textLight dark:text-textDark">Allergies: {selectedRequest.elder_allergies}</Text>}
                      {selectedRequest.elder_mobility && <Text className="mt-1 text-sm text-textLight dark:text-textDark">Mobility: {selectedRequest.elder_mobility}</Text>}
                      {selectedRequest.elder_languages && selectedRequest.elder_languages.length > 0 && <Text className="mt-1 text-sm text-textLight dark:text-textDark">Languages: {selectedRequest.elder_languages.join(", ")}</Text>}
                    </View>
                  )}
                  <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                    {selectedRequest.service_name || "Care service"}
                  </Text>
                  <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                    {scheduleLabel(selectedRequest)}
                  </Text>
                  <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                    {selectedRequest.service_address ||
                      "Service address shared with request"}
                  </Text>
                  {selectedRequest.special_instructions ? (
                    <View className="mt-3 rounded-xl bg-surfaceLight dark:bg-surfaceDark p-3 border border-surfaceBorderLight dark:border-surfaceBorderDark">
                      <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                        Instructions from the user
                      </Text>
                      <Text className="mt-1 text-sm text-textLight dark:text-textDark">
                        {selectedRequest.special_instructions}
                      </Text>
                    </View>
                  ) : null}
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
                      <Text className="font-bold text-white">
                        Accept Request
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
                {["accepted", "ongoing", "completed"].includes(selectedRequest.status) && groupByBooking[selectedRequest.id] ? (
                  <TouchableOpacity
                    onPress={() => {
                      setSelectedRequest(null);
                      router.push({ pathname: "/(root)/(user)/circle/[id]", params: { id: groupByBooking[selectedRequest.id] } });
                    }}
                    accessibilityRole="button"
                    className="mt-5 w-2/3 self-center items-center rounded-2xl border border-surfaceBorderLight bg-brown py-3 dark:border-surfaceBorderDark dark:bg-actionDark"
                  >
                    <Text className="font-bold text-white">Open CareFamily chat</Text>
                  </TouchableOpacity>
                ) : null}
                {["accepted", "ongoing"].includes(selectedRequest.status) && (
                  <View className="mt-5 rounded-2xl border border-brown/20 dark:border-orangeRed/30 p-4">
                    <Text className="font-bold text-textLight dark:text-textDark">Arrival and service</Text>
                    {selectedArrival?.checked_in_at ? (
                      <>
                        <Text className="mt-2 text-sm text-green-700 dark:text-green-300">
                          Arrival confirmed at {new Date(selectedArrival.checked_in_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                        </Text>
                        {selectedArrival.phone ? (
                          <TouchableOpacity onPress={() => void callUser(selectedArrival.phone!)} className="mt-3 rounded-2xl border border-brown dark:border-orangeRed py-3 items-center">
                            <Text className="font-bold text-brown dark:text-orangeRed">Call user: {selectedArrival.phone}</Text>
                          </TouchableOpacity>
                        ) : (
                          <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">The user has not provided a phone number.</Text>
                        )}
                      </>
                    ) : selectedRequest.status === "accepted" ? (
                      <>
                        <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">Start Service verifies your current GPS location at the service address.</Text>
                        {canStartService(selectedRequest.status, selectedRequest.start_time, nowMs) && nowMs <= new Date(selectedRequest.start_time).getTime() + 30 * 60 * 1000 ? (
                          <TouchableOpacity onPress={() => void checkIn(selectedRequest)} disabled={isCheckingIn} className="mt-3 items-center rounded-2xl border border-brown py-3 dark:border-orangeRed">
                            <Text className="font-bold text-brown dark:text-orangeRed">{isCheckingIn ? "Checking location..." : "Optional: check in to call user"}</Text>
                          </TouchableOpacity>
                        ) : null}
                      </>
                    ) : null}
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
          </ScrollView>
          {selectedRequest && ["accepted", "ongoing"].includes(selectedRequest.status) && canStartService(selectedRequest.status, selectedRequest.start_time, nowMs) ? (
            <View className="border-x border-b border-surfaceBorderLight bg-surfaceLight px-5 pb-6 pt-3 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="mb-2 text-center text-xs text-mutedLight dark:text-mutedDark" numberOfLines={1}>
                {scheduleLabel(selectedRequest)} · {selectedRequest.service_address || "Service address shared with request"}
              </Text>
              <TouchableOpacity onPress={() => void startService(selectedRequest)} disabled={isUpdating} accessibilityRole="button" className="items-center rounded-2xl bg-brown py-3 dark:bg-actionDark">
                <Text className="font-bold text-white">{isUpdating ? "Verifying location..." : "Start Service"}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}
