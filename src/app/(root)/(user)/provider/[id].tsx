import { useSupabase } from "@/hooks/useSupabase";
import { useUser } from "@clerk/expo";
import DateTimePicker from "@expo/ui/community/datetime-picker";
import { SymbolView } from "expo-symbols";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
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
};

export default function ProviderProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useUser();
  const supabase = useSupabase();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showBookingSheet, setShowBookingSheet] = useState(false);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [timePickerTarget, setTimePickerTarget] = useState<
    "date" | "start" | "end" | null
  >(null);
  const [visitDate, setVisitDate] = useState(
    () => new Date(Date.now() + 24 * 60 * 60 * 1000),
  );
  const [isBooking, setIsBooking] = useState(false);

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
      setSelectedServices(
        loadedProvider?.service_names?.length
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
  }, [id, supabase]);

  const submitBooking = async () => {
    if (!user?.id || !id || !provider) return;
    const { data: profile } = await supabase
      .from("profiles")
      .select("address_line, city, state, pincode, latitude, longitude")
      .eq("id", user.id)
      .maybeSingle();
    if (
      typeof profile?.latitude !== "number" ||
      typeof profile.longitude !== "number"
    ) {
      Alert.alert(
        "Location needed",
        "Please save your location in your profile before booking care.",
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
    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .insert({
        family_id: user.id,
        caretaker_id: id,
        service_id: selectedServiceIds[0] || null,
        service_address: [
          profile.address_line,
          profile.city,
          profile.state,
          profile.pincode,
        ]
          .filter(Boolean)
          .join(", "),
        service_latitude: profile.latitude,
        service_longitude: profile.longitude,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        hours,
        total_amount: hours * provider.hourly_rate,
        hourly_rate: provider.hourly_rate,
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
      <SafeAreaView className="flex-1 items-center justify-center bg-bgLight dark:bg-bgDark px-6">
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
      <SafeAreaView className="flex-1 items-center justify-center bg-bgLight dark:bg-bgDark">
        <ActivityIndicator color="#A24B2A" />
      </SafeAreaView>
    );

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-bgLight dark:bg-bgDark">
      <ScrollView contentContainerClassName="px-5 pb-10">
        <TouchableOpacity onPress={() => router.back()} className="py-4">
          <Text className="font-semibold text-brown dark:text-orangeRed">
            ‹ Back to search
          </Text>
        </TouchableOpacity>
        <View className="items-center rounded-3xl bg-[#F3E2C8] dark:bg-[#162752] p-6">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-brown/15 dark:bg-orangeRed/20">
            <SymbolView name="person.fill" size={38} tintColor="#A24B2A" />
          </View>
          <Text className="mt-3 text-2xl font-bold text-center text-textLight dark:text-textDark">
            {provider.name}
          </Text>
          <Text className="mt-1 text-sm text-[#8E939C]">
            {provider.city || "Local provider"}
            {provider.state ? `, ${provider.state}` : ""}
          </Text>
          <Text
            className={`mt-3 text-sm font-semibold ${provider.is_online ? "text-green-600" : "text-[#8E939C]"}`}
          >
            {provider.is_online ? "Available now" : "Available on request"}
          </Text>
        </View>
        <View className="mt-4 flex-row gap-2">
          <View className="flex-1 rounded-2xl bg-[#F3E2C8] dark:bg-[#162752] p-4">
            <Text className="text-xs text-[#8E939C]">Experience</Text>
            <Text className="mt-1 text-lg font-bold text-textLight dark:text-textDark">
              {provider.experience_years} years
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-[#F3E2C8] dark:bg-[#162752] p-4">
            <Text className="text-xs text-[#8E939C]">Rate</Text>
            <Text className="mt-1 text-lg font-bold text-brown dark:text-orangeRed">
              ₹{provider.hourly_rate}/hr
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-[#F3E2C8] dark:bg-[#162752] p-4">
            <Text className="text-xs text-[#8E939C]">Rating</Text>
            <Text className="mt-1 text-lg font-bold text-textLight dark:text-textDark">
              {provider.rating_avg ? provider.rating_avg.toFixed(1) : "New"}
            </Text>
            <Text className="text-[10px] text-[#8E939C]">
              {provider.rating_count} reviews
            </Text>
          </View>
        </View>
        <View className="mt-4 rounded-2xl bg-[#F3E2C8] dark:bg-[#162752] p-5">
          <Text className="text-lg font-bold text-textLight dark:text-textDark">
            About
          </Text>
          <Text className="mt-2 leading-5 text-[#8E939C]">
            {provider.bio || "This provider has not added a bio yet."}
          </Text>
          {provider.police_verified && (
            <Text className="mt-3 font-semibold text-blue-600">
              ✓ Police verified
            </Text>
          )}
        </View>
        <View className="mt-4 rounded-2xl bg-[#F3E2C8] dark:bg-[#162752] p-5">
          <Text className="text-lg font-bold text-textLight dark:text-textDark">
            Services
          </Text>
          <View className="mt-3 flex-row flex-wrap gap-2">
            {(provider.service_names?.length
              ? provider.service_names
              : provider.skills
            ).map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() =>
                  setSelectedServices((current) =>
                    current.includes(item)
                      ? current.filter((service) => service !== item)
                      : [...current, item],
                  )
                }
                className={`rounded-full px-3 py-2 ${selectedServices.includes(item) ? "bg-brown" : "bg-brown/10"}`}
              >
                <Text
                  className={`text-xs font-semibold ${selectedServices.includes(item) ? "text-[#FDF6E9]" : "text-brown dark:text-orangeRed"}`}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
            Languages
          </Text>
          <Text className="mt-2 text-[#8E939C]">
            {provider.languages?.join(", ") || "Not specified"}
          </Text>
          {provider.address_line && (
            <>
              <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
                Service base
              </Text>
              <Text className="mt-2 text-[#8E939C]">
                {[provider.address_line, provider.city, provider.state]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
            </>
          )}
        </View>
        <View className="mt-4 rounded-2xl bg-[#F3E2C8] dark:bg-[#162752] p-5">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold text-textLight dark:text-textDark">
              Reviews
            </Text>
            <Text className="text-sm font-semibold text-brown dark:text-orangeRed">
              {reviews.length} total
            </Text>
          </View>
          {reviews.length === 0 ? (
            <Text className="mt-3 text-[#8E939C]">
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
                  <Text className="mt-1 leading-5 text-[#8E939C]">
                    {review.comment}
                  </Text>
                )}
                <Text className="mt-1 text-xs text-[#8E939C]">
                  {new Date(review.created_at).toLocaleDateString()}
                </Text>
              </View>
            ))
          )}
        </View>
        <TouchableOpacity
          onPress={() => setShowBookingSheet(true)}
          className="mt-5 items-center rounded-2xl bg-brown dark:bg-orangeRed py-4"
        >
          <Text className="font-bold text-[#FDF6E9]">Book Care</Text>
        </TouchableOpacity>
      </ScrollView>
      <Modal
        visible={showBookingSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBookingSheet(false)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <Pressable
            className="absolute inset-0"
            onPress={() => setShowBookingSheet(false)}
          />
          <View className="bg-bgLight dark:bg-bgDark rounded-t-3xl px-5 pt-6 pb-8">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              Plan your care visit
            </Text>
            <Text className="mt-1 text-sm text-[#8E939C]">{provider.name}</Text>
            <Text className="mt-5 mb-2 text-xs font-semibold text-[#8E939C]">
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
            <Text className="mt-5 mb-2 text-xs font-semibold text-[#8E939C]">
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
            <Text className="mt-4 mb-2 text-xs font-semibold text-[#8E939C]">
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
            <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
              <Text className="text-sm text-[#8E939C]">Estimated cost</Text>
              <Text className="mt-1 text-2xl font-bold text-brown dark:text-orangeRed">
                ₹{(estimatedHours * provider.hourly_rate).toFixed(2)}
              </Text>
              <Text className="mt-1 text-xs text-[#8E939C]">
                {estimatedHours.toFixed(1)} hours × ₹{provider.hourly_rate}/hr.
                Final amount may change if the provider suggests a different
                schedule.
              </Text>
            </View>
            <TouchableOpacity
              onPress={submitBooking}
              disabled={isBooking}
              className="mt-5 items-center rounded-2xl bg-brown dark:bg-orangeRed py-4"
            >
              {isBooking ? (
                <ActivityIndicator color="#FDF6E9" />
              ) : (
                <Text className="font-bold text-[#FDF6E9]">
                  Send Care Request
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
          </View>
        </View>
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
