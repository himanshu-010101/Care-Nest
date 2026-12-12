import { useGpsLocation } from "@/hooks/useGpsLocation";
import { useSupabase } from "@/hooks/useSupabase";
import { useUser } from "@clerk/expo";
import { SymbolView } from "expo-symbols";
import DateTimePicker from "@expo/ui/community/datetime-picker";
import * as Location from "expo-location";
import { router as expoRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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

type Coordinates = { latitude: number; longitude: number };
type SearchResult = {
  id: string;
  name: string;
  rating: number;
  reviews: number;
  specialty: string;
  rate: number;
  experience: string;
  verified: boolean;
  isOnline: boolean;
  distanceKm: number;
  city: string;
  services: string[];
};

const filters = [
  "All",
  "Elderly Care",
  "Companion",
  "Special Needs",
  "Top Rated",
  "Under ₹400/hr",
];
export default function UserSearchScreen() {
  const router = expoRouter as any;
  const { user } = useUser();
  const supabase = useSupabase();
  const { fetchAddressFromGps, isLocating } = useGpsLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState("All");
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [savedLocation, setSavedLocation] = useState<Coordinates | null>(null);
  const [savedLocationLabel, setSavedLocationLabel] = useState("");
  const [manualLocation, setManualLocation] = useState("");
  const [showLocationPicker, setShowLocationPicker] = useState(true);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<SearchResult | null>(
    null,
  );
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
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
    async function loadSavedLocation() {
      if (!user?.id) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("address_line, city, state, pincode, latitude, longitude")
        .eq("id", user.id)
        .maybeSingle();
      if (!mounted || !profile) return;
      const label = [
        profile.address_line,
        profile.city,
        profile.state,
        profile.pincode,
      ]
        .filter(Boolean)
        .join(", ");
      const coords =
        typeof profile.latitude === "number" &&
        typeof profile.longitude === "number"
          ? { latitude: profile.latitude, longitude: profile.longitude }
          : null;
      setSavedLocation(coords);
      setSavedLocationLabel(label);
      if (coords) setLocationLabel(label || "Saved profile location");
    }
    loadSavedLocation().catch((loadError) =>
      console.warn("Could not load saved location", loadError),
    );
    return () => {
      mounted = false;
    };
  }, [supabase, user?.id]);

  const chooseSavedLocation = () => {
    if (!savedLocation) return;
    setLocation(savedLocation);
    setLocationLabel(savedLocationLabel || "Saved profile location");
    setShowLocationPicker(false);
  };

  const chooseCurrentLocation = useCallback(async () => {
    const address = await fetchAddressFromGps();
    if (!address?.coords) return;
    setLocation(address.coords);
    setLocationLabel(
      address.formattedAddress ||
        [address.city, address.state].filter(Boolean).join(", ") ||
        "Current location",
    );
    setShowLocationPicker(false);
  }, [fetchAddressFromGps]);

  const chooseManualLocation = async () => {
    const query = manualLocation.trim();
    if (!query) {
      Alert.alert(
        "Enter a location",
        "Type a city, neighbourhood, or full address to search nearby providers.",
      );
      return;
    }
    setIsGeocoding(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert(
          "Location permission needed",
          "Allow location access to turn the typed address into map coordinates.",
        );
        return;
      }
      const matches = await Location.geocodeAsync(query);
      const match = matches[0];
      if (!match) {
        Alert.alert(
          "Location not found",
          "Try a nearby city or a more complete address.",
        );
        return;
      }
      setLocation({ latitude: match.latitude, longitude: match.longitude });
      setLocationLabel(query);
      setShowLocationPicker(false);
    } catch (geocodeError: any) {
      Alert.alert(
        "Could not find location",
        geocodeError?.message || "Please try again.",
      );
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleBookCare = (provider: SearchResult) => {
    setSelectedProvider(provider);
    setSelectedServices(provider.services.length ? [provider.services[0]] : []);
    setShowBookingSheet(true);
  };

  const submitBooking = async () => {
    if (!user?.id || !location || !selectedProvider) return;
    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!timePattern.test(startTime) || !timePattern.test(endTime)) {
      Alert.alert(
        "Check the time",
        "Use 24-hour time in HH:MM format, for example 09:30.",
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
    const durationHours = (end.getTime() - start.getTime()) / (60 * 60 * 1000);
    if (durationHours > 12) {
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
        caretaker_id: selectedProvider.id,
        service_id: selectedServiceIds[0] || null,
        service_address: locationLabel || null,
        service_latitude: location.latitude,
        service_longitude: location.longitude,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        hours: durationHours,
        total_amount: durationHours * selectedProvider.rate,
        hourly_rate: selectedProvider.rate,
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
      `${selectedProvider.name} can now review your profile and care location.`,
    );
  };

  const pickerDate = new Date();
  const pickerTime = (timePickerTarget === "start" ? startTime : endTime)
    .split(":")
    .map(Number);
  pickerDate.setHours(pickerTime[0] || 0, pickerTime[1] || 0, 0, 0);
  const formatTime = (date: Date) =>
    `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

  const loadResults = useCallback(async () => {
    if (!location) return;
    setIsLoading(true);
    setError(null);
    try {
      const { data: caretakers, error: caretakerError } = await supabase.rpc(
        "search_caretakers",
        {
          p_latitude: location.latitude,
          p_longitude: location.longitude,
          p_search: searchQuery.trim() || null,
        },
      );
      if (caretakerError) throw caretakerError;
      const query = searchQuery.trim().toLowerCase();
      const nextResults = (caretakers || [])
        .flatMap((caretaker: any) => {
          if (!caretaker.is_online) return [];
          const distanceKm = Number(caretaker.distance_km || 0);
          const serviceNames = caretaker.service_names || [];
          const searchable = [
            caretaker.name,
            caretaker.city,
            caretaker.skills?.join(" "),
            serviceNames.join(" "),
          ]
            .join(" ")
            .toLowerCase();
          if (query && !searchable.includes(query)) return [];
          if (
            selectedFilter === "Top Rated" &&
            Number(caretaker.rating_avg || 0) < 4.5
          )
            return [];
          if (
            selectedFilter === "Under ₹400/hr" &&
            Number(caretaker.hourly_rate || 0) >= 400
          )
            return [];
          if (
            selectedFilter !== "All" &&
            !["Top Rated", "Under ₹400/hr"].includes(selectedFilter)
          ) {
            const filterText =
              selectedFilter === "Elderly Care"
                ? "elder"
                : selectedFilter.toLowerCase();
            if (!searchable.includes(filterText)) return [];
          }
          return [
            {
              id: caretaker.id,
              name: caretaker.name || "Care provider",
              rating: Number(caretaker.rating_avg || 0),
              reviews: Number(caretaker.rating_count || 0),
              specialty: serviceNames.length
                ? serviceNames.join(" · ")
                : "Personal care assistance",
              rate: Number(caretaker.hourly_rate || 0),
              experience: `${Number(caretaker.experience_years || 0)} yrs exp`,
              verified:
                Boolean(caretaker.police_verified) ||
                caretaker.verification === "approved",
              isOnline: Boolean(caretaker.is_online),
              distanceKm,
              city: caretaker.city || "",
              services: serviceNames,
            },
          ];
        })
        .sort(
          (a: SearchResult, b: SearchResult) => a.distanceKm - b.distanceKm,
        );
      setResults(nextResults);
    } catch (loadError: any) {
      setError(loadError?.message || "Unable to load care providers.");
    } finally {
      setIsLoading(false);
    }
  }, [location, searchQuery, selectedFilter, supabase]);

  useEffect(() => {
    const refresh = setTimeout(() => {
      void loadResults();
    }, 0);
    return () => clearTimeout(refresh);
  }, [loadResults]);
  const locationTitle = useMemo(
    () => locationLabel || "Choose a search location",
    [locationLabel],
  );

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-bgLight dark:bg-bgDark">
      <View className="px-5 pt-3 pb-2">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-2xl font-bold text-textLight dark:text-textDark">
            Find Care Providers
          </Text>
          <TouchableOpacity
            onPress={() => setShowLocationPicker(true)}
            className="p-2"
          >
            <SymbolView name="location.fill" size={19} tintColor="#A24B2A" />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          onPress={() => setShowLocationPicker(true)}
          className="flex-row items-center bg-brown/10 dark:bg-orangeRed/15 rounded-xl px-3 py-2 mb-3"
        >
          <SymbolView name="mappin.and.ellipse" size={16} tintColor="#A24B2A" />
          <Text
            numberOfLines={1}
            className="flex-1 ml-2 text-xs font-medium text-brown dark:text-orangeRed"
          >
            {locationTitle}
          </Text>
          <Text className="text-xs font-bold text-brown dark:text-orangeRed">
            Change
          </Text>
        </TouchableOpacity>
        <View className="flex-row items-center bg-[#F3E2C8] dark:bg-[#162752] border-[1.5px] border-brown/30 dark:border-orangeRed/40 rounded-2xl px-4 py-3 mb-3 shadow-sm">
          <SymbolView name="magnifyingglass" size={18} tintColor="#8E939C" />
          <TextInput
            placeholder="Search service or provider..."
            placeholderTextColor="#8E939C"
            value={searchQuery}
            onChangeText={setSearchQuery}
            className="flex-1 ml-3 text-textLight dark:text-textDark text-sm"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <SymbolView
                name="xmark.circle.fill"
                size={16}
                tintColor="#8E939C"
              />
            </TouchableOpacity>
          )}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="flex-row mb-2"
        >
          {filters.map((filter) => {
            const selected = selectedFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                onPress={() => setSelectedFilter(filter)}
                className={`py-2 px-3.5 rounded-full mr-2 border ${selected ? "bg-brown dark:bg-[#eb6b31] border-brown dark:border-[#eb6b31]" : "bg-white dark:bg-[#0A1634] border-[#8E939C]/30"}`}
              >
                <Text
                  className={`text-xs font-semibold ${selected ? "text-[#FDF6E9]" : "text-textLight dark:text-textDark"}`}
                >
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#A24B2A" />
          <Text className="mt-3 text-sm text-[#8E939C]">
            Finding nearby providers...
          </Text>
        </View>
      ) : error ? (
        <View className="px-5 pt-6">
          <Text className="text-center text-sm text-red-500">{error}</Text>
        </View>
      ) : !location ? (
        <View className="px-5 pt-8">
          <Text className="text-center text-sm text-[#8E939C]">
            Choose a location to see available CareFamily providers nearby.
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          contentContainerClassName="px-5 pt-2 pb-12"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Text className="text-center text-sm text-[#8E939C] mt-8">
              No providers are available within their service area for this
              location.
            </Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={() => router.push(`/provider/${item.id}`)}
              className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl p-4 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-3 shadow-md"
            >
              <View className="flex-row justify-between items-start mb-1.5">
                <View className="flex-1 mr-2">
                  <View className="flex-row items-center">
                    <Text className="font-bold text-base text-textLight dark:text-textDark mr-1.5">
                      {item.name}
                    </Text>
                    {item.verified && (
                      <SymbolView
                        name="checkmark.seal.fill"
                        size={14}
                        tintColor="#3b82f6"
                      />
                    )}
                  </View>
                  <Text className="text-xs text-[#8E939C] mt-0.5">
                    {item.specialty} · {item.experience}
                  </Text>
                  <Text className="text-xs text-[#8E939C] mt-1">
                    {item.distanceKm < 1
                      ? "Less than 1 km away"
                      : `${item.distanceKm.toFixed(1)} km away`}
                    {item.city ? ` · ${item.city}` : ""}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="font-bold text-base text-brown dark:text-orangeRed">
                    ₹{item.rate}/hr
                  </Text>
                  <Text
                    className={`text-[11px] font-medium ${item.isOnline ? "text-green-600 dark:text-green-400" : "text-[#8E939C]"}`}
                  >
                    {item.isOnline ? "Available now" : "Available on request"}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center justify-between pt-3 mt-2 border-t border-[#8E939C]/15">
                <View className="flex-row items-center">
                  <Text className="text-xs font-bold text-amber-500 mr-1">
                    ★
                  </Text>
                  <Text className="text-xs font-bold text-textLight dark:text-textDark">
                    {item.rating ? item.rating.toFixed(1) : "New"}
                  </Text>
                  <Text className="text-xs text-[#8E939C] ml-1">
                    ({item.reviews} reviews)
                  </Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <TouchableOpacity
                    onPress={() => handleBookCare(item)}
                    className="bg-brown dark:bg-orangeRed py-1.5 px-3 rounded-full"
                  >
                    <Text className="text-xs font-bold text-[#FDF6E9]">
                      Book Care
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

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
            <Text className="mt-1 text-sm text-[#8E939C]">
              {selectedProvider?.name}
            </Text>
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
            {selectedProvider?.services.length ? (
              <>
                <Text className="mt-5 mb-2 text-xs font-semibold text-[#8E939C]">
                  Select a service
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {selectedProvider.services.map((service) => (
                    <TouchableOpacity
                      key={service}
                      onPress={() =>
                        setSelectedServices((current) =>
                          current.includes(service)
                            ? current.filter((item) => item !== service)
                            : [...current, service],
                        )
                      }
                      className={`mr-2 rounded-full border px-3 py-2 ${selectedServices.includes(service) ? "bg-brown border-brown" : "border-brown/30"}`}
                    >
                      <Text
                        className={`text-xs font-semibold ${selectedServices.includes(service) ? "text-[#FDF6E9]" : "text-textLight dark:text-textDark"}`}
                      >
                        {service}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            ) : null}
            <View className="mt-5 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-2 text-xs font-semibold text-[#8E939C]">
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
              </View>
              <View className="flex-1">
                <Text className="mb-2 text-xs font-semibold text-[#8E939C]">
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
              </View>
            </View>
            {selectedProvider && (
              <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
                <Text className="text-sm text-[#8E939C]">
                  Estimated duration:{" "}
                  {(() => {
                    const [sh, sm] = startTime.split(":").map(Number);
                    const [eh, em] = endTime.split(":").map(Number);
                    let hours = (eh * 60 + em - (sh * 60 + sm)) / 60;
                    if (hours <= 0) hours += 24;
                    return Math.min(hours, 12).toFixed(1);
                  })()}{" "}
                  hours
                </Text>
                <Text className="text-sm text-[#8E939C]">Estimated price</Text>
                <Text className="mt-1 text-2xl font-bold text-brown dark:text-orangeRed">
                  ₹
                  {(() => {
                    const [sh, sm] = startTime.split(":").map(Number);
                    const [eh, em] = endTime.split(":").map(Number);
                    let hours = (eh * 60 + em - (sh * 60 + sm)) / 60;
                    if (hours <= 0) hours += 24;
                    return Math.min(hours, 12) * selectedProvider.rate;
                  })()}
                </Text>
                <Text className="mt-1 text-xs text-[#8E939C]">
                  ₹{selectedProvider.rate}/hr · Final amount may change if the
                  provider suggests a different schedule.
                </Text>
              </View>
            )}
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

      <Modal
        visible={showLocationPicker}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (location) setShowLocationPicker(false);
        }}
      >
        <View className="flex-1 justify-end bg-black/40">
          <View className="bg-bgLight dark:bg-bgDark rounded-t-3xl px-5 pt-6 pb-8">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              Where do you need care?
            </Text>
            <Text className="text-sm text-[#8E939C] mt-1 mb-5">
              We’ll show providers who serve that area.
            </Text>
            {savedLocation && (
              <TouchableOpacity
                onPress={chooseSavedLocation}
                className="flex-row items-center border border-brown/30 rounded-2xl p-4 mb-3"
              >
                <SymbolView name="house.fill" size={20} tintColor="#A24B2A" />
                <View className="flex-1 ml-3">
                  <Text className="font-semibold text-textLight dark:text-textDark">
                    Use saved profile location
                  </Text>
                  <Text
                    numberOfLines={2}
                    className="text-xs text-[#8E939C] mt-1"
                  >
                    {savedLocationLabel}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={chooseCurrentLocation}
              disabled={isLocating}
              className="flex-row items-center border border-brown/30 rounded-2xl p-4 mb-3"
            >
              <SymbolView name="location.fill" size={20} tintColor="#A24B2A" />
              <Text className="flex-1 ml-3 font-semibold text-textLight dark:text-textDark">
                {isLocating
                  ? "Detecting current location..."
                  : "Use my current location"}
              </Text>
              {isLocating && <ActivityIndicator color="#A24B2A" />}
            </TouchableOpacity>
            <TextInput
              value={manualLocation}
              onChangeText={setManualLocation}
              placeholder="Enter city or address"
              placeholderTextColor="#8E939C"
              className="border border-brown/30 rounded-2xl px-4 py-3 text-textLight dark:text-textDark mb-3"
            />
            <TouchableOpacity
              onPress={chooseManualLocation}
              disabled={isGeocoding}
              className="bg-brown dark:bg-orangeRed rounded-2xl py-3 items-center"
            >
              {isGeocoding ? (
                <ActivityIndicator color="#FDF6E9" />
              ) : (
                <Text className="font-bold text-[#FDF6E9]">
                  Search this location
                </Text>
              )}
            </TouchableOpacity>
            {location && (
              <TouchableOpacity
                onPress={() => setShowLocationPicker(false)}
                className="items-center mt-4"
              >
                <Text className="text-sm font-semibold text-brown dark:text-orangeRed">
                  Cancel
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
