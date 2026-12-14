import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceSelectCard } from "@/components/ServiceSelectCard";
import { useSupabase } from "@/hooks/useSupabase";
import { ServiceRadiusPicker } from "@/components/ServiceRadiusPicker";
import type { CareCircle } from "@/lib/careCircles";
import { calculateServiceBill } from "@/lib/serviceLifecycle";
import { loadOfferedServices, selectedHourlyRate, type OfferedService } from "@/lib/servicePricing";
import { getCatalogService } from "@/lib/serviceCatalog";
import { useUser } from "@clerk/expo";
import DateTimePicker from "@expo/ui/community/datetime-picker";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Provider = {
  name: string;
  bio: string | null;
  city: string | null;
  state: string | null;
  address_line: string | null;
  languages: string[];
  skills: string[];
  service_names: string[];
  experience_years: number;
  hourly_rate: number;
  is_online: boolean;
  police_verified: boolean;
  verification: string;
  rating_avg: number;
  rating_count: number;
};

type Review = {
  id: string;
  reviewer_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
  service_names: string[];
};

export default function ProviderProfileScreen() {
  const { id, circleId, service } = useLocalSearchParams<{ id: string; circleId?: string; service?: string }>();
  const { user } = useUser();
  const supabase = useSupabase();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [offeredServices, setOfferedServices] = useState<OfferedService[]>([]);
  const bookingHourlyRate = selectedHourlyRate(offeredServices, selectedServices);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showBookingSheet, setShowBookingSheet] = useState(false);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [allowedRadiusM, setAllowedRadiusM] = useState<100 | 150 | 200>(150);
  const [timePickerTarget, setTimePickerTarget] = useState<
    "date" | "start" | "end" | null
  >(null);
  const [visitDate, setVisitDate] = useState(
    () => new Date(Date.now() + 24 * 60 * 60 * 1000),
  );
  const [isBooking, setIsBooking] = useState(false);
  const [circles, setCircles] = useState<CareCircle[]>([]);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(circleId || null);
  const [isLoadingCircles, setIsLoadingCircles] = useState(false);

  const selectedCircle = circles.find((circle) => circle.id === selectedCircleId);

  const openBookingSheet = async () => {
    setShowBookingSheet(true);
    setIsLoadingCircles(true);
    const { data, error: circlesError } = await supabase.rpc("get_my_care_circles");
    setIsLoadingCircles(false);
    if (circlesError) {
      Alert.alert("Could not load care circles", circlesError.message);
      return;
    }
    const loaded = (data || []) as CareCircle[];
    setCircles(loaded);
    setSelectedCircleId((current) =>
      current && loaded.some((circle) => circle.id === current)
        ? current
        : loaded.find((circle) => circle.id === circleId)?.id ?? loaded[0]?.id ?? null,
    );
  };

  useEffect(() => {
    let mounted = true;
    async function loadProfile() {
      if (!id) return;
      const [
        { data, error: profileError },
        { data: reviewData, error: reviewError },
      ] = await Promise.all([
        supabase.rpc("get_caretaker_profile", { p_caretaker_id: id }),
        supabase.rpc("get_caretaker_reviews", { p_caretaker_id: id }),
      ]);
      if (!mounted) return;
      if (profileError || reviewError) {
        setError(
          (profileError || reviewError)?.message || "Unable to load profile.",
        );
        return;
      }
      const loadedProvider = (
        Array.isArray(data) ? data[0] : data
      ) as Provider | null;
      setProvider(loadedProvider);
      if (loadedProvider) void loadOfferedServices(supabase, id).then(setOfferedServices).catch(() => setOfferedServices([]));
      setSelectedServices(
        service && loadedProvider?.service_names?.includes(service)
          ? [service]
          : loadedProvider?.service_names?.length
          ? [loadedProvider.service_names[0]]
          : [],
      );
      setReviews((reviewData || []) as Review[]);
    }
    loadProfile().catch(
      (loadError: any) =>
        mounted && setError(loadError?.message || "Unable to load profile."),
    );
    return () => {
      mounted = false;
    };
  }, [id, service, supabase]);

  const submitBooking = async () => {
    if (!user?.id || !id || !provider) return;
    if (!selectedCircle) {
      Alert.alert("Choose a care circle", "Set up or join the elder's care circle before booking.");
      return;
    }
    if (
      !selectedCircle.elder_id ||
      typeof selectedCircle.latitude !== "number" ||
      typeof selectedCircle.longitude !== "number"
    ) {
      Alert.alert(
        "Elder location needed",
        "This circle needs an elder profile and a saved home location before booking care.",
      );
      return;
    }
    const [startHour, startMinute] = startTime.split(":").map(Number);
    const [endHour, endMinute] = endTime.split(":").map(Number);
    const start = new Date(visitDate);
    start.setHours(startHour, startMinute, 0, 0);
    const end = new Date(start);
    end.setHours(endHour, endMinute, 0, 0);
    if (end <= start) end.setDate(end.getDate() + 1);
    const hours = (end.getTime() - start.getTime()) / (60 * 60 * 1000);
    if (hours > 12) {
      Alert.alert(
        "Check the duration",
        "Care requests can be up to 12 hours per visit.",
      );
      return;
    }
    setIsBooking(true);
    if (selectedServices.length === 0) {
      Alert.alert(
        "Select a service",
        "Choose at least one service for this booking.",
      );
      setIsBooking(false);
      return;
    }
    const { data: serviceRecords } = await supabase
      .from("services")
      .select("id, name")
      .in("name", selectedServices);
    const selectedServiceIds = (serviceRecords || []).map(
      (service) => service.id,
    );
    if (selectedServiceIds.length !== selectedServices.length) {
      setIsBooking(false);
      Alert.alert("Service unavailable", "A selected service is missing from the catalog. Please try again later.");
      return;
    }
    if (bookingHourlyRate <= 0 || selectedServices.some((name) => !offeredServices.some((item) => item.name === name))) {
      setIsBooking(false);
      Alert.alert("Price unavailable", "This provider has not configured a price for every selected service.");
      return;
    }
    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .insert({
        family_id: user.id,
        caretaker_id: id,
        carefamily_id: selectedCircle.id,
        elder_id: selectedCircle.elder_id,
        service_id: selectedServiceIds[0] || null,
        service_address: selectedCircle.service_address,
        service_latitude: selectedCircle.latitude,
        service_longitude: selectedCircle.longitude,
        allowed_radius_m: allowedRadiusM,
        service_timezone:
          Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        hours,
        total_amount: calculateServiceBill(bookingHourlyRate, hours * 3600, 0).total,
        hourly_rate: bookingHourlyRate,
        special_instructions: [specialInstructions.trim(), selectedAddOns.length ? `Requested add-ons: ${selectedAddOns.join(", ")}` : ""].filter(Boolean).join("\n") || null,
        status: "requested",
      })
      .select("id")
      .single();
    if (!bookingError && booking?.id && selectedServiceIds.length > 0) {
      await supabase
        .from("booking_services")
        .insert(
          selectedServiceIds.map((service_id) => ({
            booking_id: booking.id,
            service_id,
          })),
        );
    }
    setIsBooking(false);
    if (bookingError) {
      Alert.alert("Could not send request", bookingError.message);
      return;
    }
    setShowBookingSheet(false);
    Alert.alert(
      "Request sent",
      `${provider.name} can now review your profile and request.`,
    );
  };

  const pickerDate = new Date();
  const pickerTime = (timePickerTarget === "start" ? startTime : endTime)
    .split(":")
    .map(Number);
  pickerDate.setHours(pickerTime[0] || 0, pickerTime[1] || 0, 0, 0);
  const formatTime = (date: Date) =>
    `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  let estimatedHours =
    (endHour * 60 + endMinute - (startHour * 60 + startMinute)) / 60;
  if (estimatedHours <= 0) estimatedHours += 24;
  estimatedHours = Math.min(estimatedHours, 12);

  if (error)
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-transparent px-6">
      <GradientBackdrop />
        <Text className="text-center text-red-500">{error}</Text>
        <TouchableOpacity onPress={() => router.back()} className="mt-5">
          <Text className="font-bold text-brown dark:text-orangeRed">
            Go back
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  if (!provider)
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-transparent">
      <GradientBackdrop />
        <ActivityIndicator color="#A24B2A" />
      </SafeAreaView>
    );

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
      <ScrollView contentContainerClassName="px-5 pb-10">
        <TouchableOpacity onPress={() => router.back()} className="py-4">
          <Text className="font-semibold text-white">
            ‹ Back to search
          </Text>
        </TouchableOpacity>
        <View className="items-center rounded-3xl bg-surfaceLight dark:bg-surfaceDark p-6 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-brown/15 dark:bg-orangeRed/20">
            <SymbolView name="person.fill" size={38} tintColor="#A24B2A" />
          </View>
          <Text className="mt-3 text-2xl font-bold text-center text-textLight dark:text-textDark">
            {provider.name}
          </Text>
          <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
            {provider.city || "Local provider"}
            {provider.state ? `, ${provider.state}` : ""}
          </Text>
          <Text
            className={`mt-3 text-sm font-semibold ${provider.is_online ? "text-green-600" : "text-mutedLight dark:text-mutedDark"}`}
          >
            {provider.is_online ? "Available now" : "Available on request"}
          </Text>
        </View>
        <View className="mt-4 flex-row gap-2">
          <View className="flex-1 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-4 border border-surfaceBorderLight dark:border-surfaceBorderDark">
            <Text className="text-xs text-mutedLight dark:text-mutedDark">Experience</Text>
            <Text className="mt-1 text-lg font-bold text-textLight dark:text-textDark">
              {provider.experience_years} years
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-4 border border-surfaceBorderLight dark:border-surfaceBorderDark">
            <Text className="text-xs text-mutedLight dark:text-mutedDark">Rate</Text>
            <Text className="mt-1 text-lg font-bold text-brown dark:text-orangeRed">
              From ₹{offeredServices.length ? Math.min(...offeredServices.map((item) => item.hourly_rate)) : provider.hourly_rate}/hr
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-4 border border-surfaceBorderLight dark:border-surfaceBorderDark">
            <Text className="text-xs text-mutedLight dark:text-mutedDark">Rating</Text>
            <Text className="mt-1 text-lg font-bold text-textLight dark:text-textDark">
              {provider.rating_avg ? provider.rating_avg.toFixed(1) : "New"}
            </Text>
            <Text className="text-[10px] text-mutedLight dark:text-mutedDark">
              {provider.rating_count} reviews
            </Text>
          </View>
        </View>
        <View className="mt-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-5 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <Text className="text-lg font-bold text-textLight dark:text-textDark">
            About
          </Text>
          <Text className="mt-2 leading-5 text-mutedLight dark:text-mutedDark">
            {provider.bio || "This provider has not added a bio yet."}
          </Text>
          {provider.police_verified && (
            <Text className="mt-3 font-semibold text-blue-600">
              ✓ Police verified
            </Text>
          )}
        </View>
        <View className="mt-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-5 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <Text className="text-lg font-bold text-textLight dark:text-textDark">
            Services
          </Text>
          <View className="mt-3">
            {(provider.service_names?.length
              ? provider.service_names
              : provider.skills
            ).map((item) => (
              <ServiceSelectCard
                key={item}
                name={item}
                rate={offeredServices.find((row) => row.name === item)?.hourly_rate}
                ratingAvg={offeredServices.find((row) => row.name === item)?.rating_avg}
                ratingCount={offeredServices.find((row) => row.name === item)?.rating_count}
                selected={selectedServices.includes(item)}
                onPress={() => {
                  setSelectedAddOns([]);
                  setSelectedServices([item]);
                }}
              />
            ))}
          </View>
          {selectedServices[0] && reviews.some((review) => review.service_names?.includes(selectedServices[0])) && (
            <View className="mt-3 rounded-xl bg-brown/10 p-3 dark:bg-orangeRed/15">
              <Text className="text-sm font-bold text-textLight dark:text-textDark">Feedback for {selectedServices[0]}</Text>
              {reviews.filter((review) => review.service_names?.includes(selectedServices[0])).slice(0, 2).map((review) => (
                <Text key={review.id} className="mt-2 text-xs text-mutedLight dark:text-mutedDark">★ {review.rating}/5{review.comment ? ` · ${review.comment}` : ""}</Text>
              ))}
            </View>
          )}
          <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
            Languages
          </Text>
          <Text className="mt-2 text-mutedLight dark:text-mutedDark">
            {provider.languages?.join(", ") || "Not specified"}
          </Text>
          {provider.address_line && (
            <>
              <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
                Service base
              </Text>
              <Text className="mt-2 text-mutedLight dark:text-mutedDark">
                {[provider.address_line, provider.city, provider.state]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
            </>
          )}
        </View>
        <View className="mt-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-5 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold text-textLight dark:text-textDark">
              Reviews
            </Text>
            <Text className="text-sm font-semibold text-brown dark:text-orangeRed">
              {reviews.length} total
            </Text>
          </View>
          {reviews.length === 0 ? (
            <Text className="mt-3 text-mutedLight dark:text-mutedDark">
              No reviews yet. Reviews can be added after a completed booking.
            </Text>
          ) : (
            reviews.map((review) => (
              <View
                key={review.id}
                className="mt-4 border-t border-[#8E939C]/15 pt-3"
              >
                <View className="flex-row justify-between">
                  <Text className="font-semibold text-textLight dark:text-textDark">
                    {review.reviewer_name}
                  </Text>
                  <Text className="text-amber-500">
                    {"★".repeat(Math.max(0, Math.min(5, review.rating)))}
                  </Text>
                </View>
                {review.comment && (
                  <Text className="mt-1 leading-5 text-mutedLight dark:text-mutedDark">
                    {review.comment}
                  </Text>
                )}
                <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                  {new Date(review.created_at).toLocaleDateString()}
                </Text>
              </View>
            ))
          )}
        </View>
        <TouchableOpacity
          onPress={() => void openBookingSheet()}
          className="mt-5 w-2/3 self-center items-center rounded-2xl border border-surfaceBorderLight bg-brown py-4 dark:border-surfaceBorderDark dark:bg-actionDark"
        >
          <Text className="font-bold text-white">Book Service</Text>
        </TouchableOpacity>
      </ScrollView>
      <Modal
        visible={showBookingSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBookingSheet(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1 justify-end bg-black/40">
          <Pressable
            className="absolute inset-0"
            onPress={() => setShowBookingSheet(false)}
          />
          <ScrollView className="max-h-[90%] bg-surfaceLight dark:bg-surfaceDark rounded-t-3xl border border-surfaceBorderLight dark:border-surfaceBorderDark" contentContainerClassName="px-5 pt-6 pb-8" keyboardShouldPersistTaps="handled">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              Plan your service visit
            </Text>
            <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">{provider.name}</Text>
            <Text className="mt-5 mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">Who is this visit for?</Text>
            {isLoadingCircles ? <ActivityIndicator color="#A24B2A" /> : circles.length === 0 ? (
              <Text className="rounded-xl bg-brown/10 p-3 text-sm text-textLight dark:text-textDark">No care circle found. Set up an elder profile or join a family member’s circle first.</Text>
            ) : circles.map((circle) => (
              <TouchableOpacity
                key={circle.id}
                onPress={() => setSelectedCircleId(circle.id)}
                className={`mb-2 rounded-2xl border p-3 ${selectedCircleId === circle.id ? "border-brown bg-brown/10 dark:border-orangeRed dark:bg-orangeRed/15" : "border-[#8E939C]/30"}`}
              >
                <Text className="font-bold text-textLight dark:text-textDark">{circle.elder_name || circle.name}</Text>
                <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{circle.name} · {circle.service_address || "No home address"}</Text>
              </TouchableOpacity>
            ))}
            {selectedServices.map((serviceName) => {
              const item = getCatalogService(serviceName);
              return item ? <View key={serviceName} className="mt-4">
                <Text className="text-xs font-semibold text-textLight dark:text-textDark">{serviceName} · ~{item.estimatedMinutes} min</Text>
                <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{item.description}</Text>
                {item.addOns?.map((addOn) => {
                  const key = `${serviceName}: ${addOn}`;
                  return <TouchableOpacity key={key} onPress={() => setSelectedAddOns((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])} className="flex-row items-center py-2">
                    <Text className="mr-2 text-brown dark:text-orangeRed">{selectedAddOns.includes(key) ? "☑" : "☐"}</Text>
                    <Text className="text-sm text-textLight dark:text-textDark">{addOn}</Text>
                  </TouchableOpacity>;
                })}
              </View> : null;
            })}
            {selectedAddOns.length > 0 && <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">Ask the provider to confirm add-on availability and price.</Text>}
            <Text className="mt-5 mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
              Visit date
            </Text>
            <TouchableOpacity
              onPress={() => setTimePickerTarget("date")}
              className="flex-row items-center justify-between rounded-2xl border border-brown/30 px-4 py-3"
            >
              <Text className="text-base text-textLight dark:text-textDark">
                {visitDate.toLocaleDateString()}
              </Text>
              <SymbolView name="calendar" size={17} tintColor="#A24B2A" />
            </TouchableOpacity>
            <ServiceRadiusPicker value={allowedRadiusM} onChange={setAllowedRadiusM} />
            <Text className="mt-5 mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
              Starting time
            </Text>
            <TouchableOpacity
              onPress={() => setTimePickerTarget("start")}
              className="flex-row items-center justify-between rounded-2xl border border-brown/30 px-4 py-3"
            >
              <Text className="text-base text-textLight dark:text-textDark">
                {startTime}
              </Text>
              <SymbolView name="clock.fill" size={17} tintColor="#A24B2A" />
            </TouchableOpacity>
            <Text className="mt-4 mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
              Ending time
            </Text>
            <TouchableOpacity
              onPress={() => setTimePickerTarget("end")}
              className="flex-row items-center justify-between rounded-2xl border border-brown/30 px-4 py-3"
            >
              <Text className="text-base text-textLight dark:text-textDark">
                {endTime}
              </Text>
              <SymbolView name="clock.fill" size={17} tintColor="#A24B2A" />
            </TouchableOpacity>
            <Text className="mt-5 mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
              Instructions for the caretaker (optional)
            </Text>
            <TextInput
              value={specialInstructions}
              onChangeText={setSpecialInstructions}
              placeholder="Share routines, mobility needs, or anything important to know"
              placeholderTextColor="#8E939C"
              multiline
              maxLength={500}
              textAlignVertical="top"
              className="min-h-[88px] rounded-2xl border border-brown/30 px-4 py-3 text-sm text-textLight dark:text-textDark"
            />
            <Text className="mt-1 text-right text-[10px] text-mutedLight dark:text-mutedDark">
              {specialInstructions.length}/500
            </Text>
            <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
              <Text className="text-sm text-mutedLight dark:text-mutedDark">Estimated cost</Text>
              <Text className="mt-1 text-2xl font-bold text-brown dark:text-orangeRed">
                ₹{calculateServiceBill(bookingHourlyRate, estimatedHours * 3600, 0).total.toFixed(2)}
              </Text>
              <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                {estimatedHours.toFixed(1)} hours at ₹{bookingHourlyRate}/hr, with a 1-hour minimum.
                Additional time and unapproved delay are billed after the service.
              </Text>
            </View>
            <TouchableOpacity
              onPress={submitBooking}
              disabled={isBooking || isLoadingCircles || !selectedCircle}
              className="mt-5 w-2/3 self-center items-center rounded-2xl border border-surfaceBorderLight bg-brown py-4 dark:border-surfaceBorderDark dark:bg-actionDark"
            >
              {isBooking ? (
                <ActivityIndicator color="#FDF6E9" />
              ) : (
                <Text className="font-bold text-white">
                  Send Service Request
                </Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowBookingSheet(false)}
              className="mt-4 items-center"
            >
              <Text className="font-semibold text-brown dark:text-orangeRed">
                Cancel
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      {timePickerTarget && (
        <DateTimePicker
          key={timePickerTarget}
          value={timePickerTarget === "date" ? visitDate : pickerDate}
          mode={timePickerTarget === "date" ? "date" : "time"}
          display="spinner"
          is24Hour
          onValueChange={(event, selectedDate) => {
            const changedDate = selectedDate || (event as unknown as Date);
            if (
              changedDate instanceof Date &&
              !Number.isNaN(changedDate.getTime())
            ) {
              if (timePickerTarget === "date") setVisitDate(changedDate);
              else {
                const value = formatTime(changedDate);
                if (timePickerTarget === "start") setStartTime(value);
                else setEndTime(value);
              }
            }
            if (Platform.OS === "android") setTimePickerTarget(null);
          }}
          onDismiss={() => setTimePickerTarget(null)}
        />
      )}
    </SafeAreaView>
  );
}
