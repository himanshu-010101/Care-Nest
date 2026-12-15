import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceIcon } from "@/components/ServiceIcon";
import { ServiceSelectCard } from "@/components/ServiceSelectCard";
import { ServiceDetailsModal, type ServiceDetailData } from "@/components/ServiceDetailsModal";
import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { useGpsLocation } from "@/hooks/useGpsLocation";
import { ServiceRadiusPicker } from "@/components/ServiceRadiusPicker";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import type { CareCircle } from "@/lib/careCircles";
import { calculateServiceBill } from "@/lib/serviceLifecycle";
import { loadOfferedServices, selectedHourlyRate, type OfferedService } from "@/lib/servicePricing";
import { getCatalogService, matchesProviderSearch, SERVICE_CATALOG, SERVICE_CATEGORIES, type ServiceCategoryId } from "@/lib/serviceCatalog";
import { useUser } from "@clerk/expo";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import DateTimePicker from "@expo/ui/community/datetime-picker";
import { router as expoRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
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
  bio: string | null;
};

type ProviderFilters = {
  services: string[];
  sortBy: "nearest" | "rating" | "price";
  verifiedOnly: boolean;
  availableNow: boolean;
};

const defaultProviderFilters: ProviderFilters = {
  services: [],
  sortBy: "nearest",
  verifiedOnly: false,
  availableNow: false,
};

const filters = ["All", ...SERVICE_CATEGORIES.map((category) => category.shortName)];

function getTodayStart() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

function isFutureVisit(start: Date) {
  return start.getTime() > Date.now();
}

export default function UserSearchScreen() {
  const { q, category, service } = useLocalSearchParams<{ q?: string; category?: ServiceCategoryId; service?: string }>();
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(user)/(tabs)/(main)/home" },
      { path: "/(root)/(user)/(tabs)/(main)/search" },
      { path: "/(root)/(user)/(tabs)/(main)/group" },
      { path: "/(root)/(user)/(tabs)/(main)/bookings" },
      { path: "/(root)/(user)/(tabs)/userProfile" },
    ],
    "/(root)/(user)/(tabs)/(main)/search",
  );
  const router = expoRouter as any;
  const { user } = useUser();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const supabase = useSupabase();
  const { fetchAddressFromGps, isLocating } = useGpsLocation();
  const routeKey = `${q || ""}|${category || ""}|${service || ""}`;
  const [queryEdit, setQueryEdit] = useState<{ key: string; value: string } | null>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [filterEdit, setFilterEdit] = useState<{ key: string; value: string } | null>(null);
  const [serviceEdit, setServiceEdit] = useState<{ key: string; value: string | null } | null>(null);
  const [providerFilterEdit, setProviderFilterEdit] = useState<{ key: string; value: ProviderFilters } | null>(null);
  const [draftProviderFilters, setDraftProviderFilters] = useState<ProviderFilters>(defaultProviderFilters);
  const [showProviderFilters, setShowProviderFilters] = useState(false);
  const searchQuery = queryEdit?.key === routeKey ? queryEdit.value : (q || "");
  const showLocationCard = !isSearchFocused && searchQuery.trim().length === 0;
  const selectedFilter = filterEdit?.key === routeKey ? filterEdit.value : SERVICE_CATEGORIES.find((item) => item.id === category)?.shortName || "All";
  const selectedService = serviceEdit?.key === routeKey ? serviceEdit.value : (service || null);
  const providerFilters = providerFilterEdit?.key === routeKey ? providerFilterEdit.value : defaultProviderFilters;
  const activeFilterCount = new Set([...providerFilters.services, ...(selectedService ? [selectedService] : [])]).size
    + Number(providerFilters.verifiedOnly)
    + Number(providerFilters.availableNow)
    + Number(providerFilters.sortBy !== "nearest");
  const setSearchQuery = (value: string) => setQueryEdit({ key: routeKey, value });
  const setSelectedFilter = (value: string) => setFilterEdit({ key: routeKey, value });
  const setSelectedService = (value: string | null) => setServiceEdit({ key: routeKey, value });
  const openProviderFilters = () => {
    setDraftProviderFilters({
      ...providerFilters,
      services: selectedService && !providerFilters.services.includes(selectedService)
        ? [...providerFilters.services, selectedService]
        : [...providerFilters.services],
    });
    setShowProviderFilters(true);
  };
  const toggleDraftService = (name: string) => setDraftProviderFilters((current) => ({
    ...current,
    services: current.services.includes(name)
      ? current.services.filter((item) => item !== name)
      : [...current.services, name],
  }));
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [locationChoice, setLocationChoice] = useState<"circle" | "saved" | "current" | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [savedLocation, setSavedLocation] = useState<Coordinates | null>(null);
  const [savedLocationLabel, setSavedLocationLabel] = useState("");
  const [circles, setCircles] = useState<CareCircle[]>([]);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const selectedCircleIdRef = useRef<string | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<SearchResult | null>(
    null,
  );
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [serviceDetails, setServiceDetails] = useState<ServiceDetailData | null>(null);
  const [detailsFromBookingSheet, setDetailsFromBookingSheet] = useState(false);
  const detailsTransitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (detailsTransitionTimer.current) clearTimeout(detailsTransitionTimer.current); }, []);
  const afterModalCloses = (callback: () => void) => {
    if (detailsTransitionTimer.current) clearTimeout(detailsTransitionTimer.current);
    detailsTransitionTimer.current = setTimeout(callback, 350);
  };
  const [offeredServices, setOfferedServices] = useState<OfferedService[]>([]);
  const [serviceRatings, setServiceRatings] = useState<Record<string, { average: number; count: number }>>({});
  const bookingHourlyRate = selectedHourlyRate(offeredServices, selectedServices);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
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
  const selectedCircle = circles.find((circle) => circle.id === selectedCircleId);
  useEffect(() => {
    if (!selectedProvider) return;
    void loadOfferedServices(supabase, selectedProvider.id).then(setOfferedServices).catch(() => setOfferedServices([]));
  }, [selectedProvider, supabase]);
  useFocusEffect(useCallback(() => {
    let live = true;
    void supabase.from("services").select("name, rating_avg, rating_count").then(({ data }) => {
      if (!live || !data) return;
      setServiceRatings(Object.fromEntries(data.map((item) => [item.name, { average: Number(item.rating_avg || 0), count: Number(item.rating_count || 0) }])));
    });
    return () => { live = false; };
  }, [supabase]));

  const selectedCategoryId = SERVICE_CATEGORIES.find((item) => item.shortName === selectedFilter)?.id;
  const visibleResults = useMemo(() => results
    .filter((provider) =>
      matchesProviderSearch(provider, searchQuery, selectedCategoryId) &&
      (!selectedService || provider.services.includes(selectedService)) &&
      providerFilters.services.every((name) => provider.services.includes(name)) &&
      (!providerFilters.verifiedOnly || provider.verified) &&
      (!providerFilters.availableNow || provider.isOnline),
    )
    .sort((a, b) => {
      if (providerFilters.sortBy === "rating") return b.rating - a.rating || b.reviews - a.reviews || a.distanceKm - b.distanceKm;
      if (providerFilters.sortBy === "price") return (a.rate || Number.POSITIVE_INFINITY) - (b.rate || Number.POSITIVE_INFINITY) || a.distanceKm - b.distanceKm;
      return a.distanceKm - b.distanceKm;
    }), [results, searchQuery, selectedCategoryId, selectedService, providerFilters]);
  const visibleServices = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query && !selectedCategoryId && !selectedService) return [];
    return SERVICE_CATALOG.filter((item) => {
      if (selectedCategoryId && item.categoryId !== selectedCategoryId) return false;
      if (selectedService && item.name !== selectedService) return false;
      const group = SERVICE_CATEGORIES.find((entry) => entry.id === item.categoryId);
      return !query || [item.name, item.description, ...item.tags, group?.name, group?.shortName, ...(group?.tags || [])]
        .some((text) => text?.toLocaleLowerCase().includes(query));
    });
  }, [searchQuery, selectedCategoryId, selectedService]);

  useFocusEffect(useCallback(() => {
    let mounted = true;
    async function loadCircles() {
      if (!user?.id) return;
      const { data, error: circlesError } = await supabase.rpc("get_my_care_circles");
      if (circlesError || !mounted) return;
      const loaded = (data || []) as CareCircle[];
      setCircles(loaded);
      const preferred = loaded.find((circle) => circle.id === selectedCircleIdRef.current);
      const first = preferred || loaded.find((circle) =>
        typeof circle.latitude === "number" && typeof circle.longitude === "number",
      );
      if (first) {
        selectedCircleIdRef.current = first.id;
        setSelectedCircleId(first.id);
        setLocation({ latitude: first.latitude!, longitude: first.longitude! });
        setLocationChoice("circle");
        setLocationLabel(first.service_address || first.name);
      }
    }
    void loadCircles();
    return () => { mounted = false; };
  }, [supabase, user?.id]));

  const chooseCircle = (circle: CareCircle) => {
    if (typeof circle.latitude !== "number" || typeof circle.longitude !== "number") {
      Alert.alert("Home location needed", "This circle needs a saved home location before finding care nearby.");
      return;
    }
    selectedCircleIdRef.current = circle.id;
    setSelectedCircleId(circle.id);
    setLocation({ latitude: circle.latitude, longitude: circle.longitude });
    setLocationChoice("circle");
    setLocationLabel(circle.service_address || circle.name);
    setShowLocationPicker(false);
  };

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
      if (coords) setLocationLabel((current) => current || label || "Saved profile location");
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
    selectedCircleIdRef.current = null;
    setSelectedCircleId(null);
    setLocation(savedLocation);
    setLocationChoice("saved");
    setLocationLabel(savedLocationLabel || "Saved profile location");
    setShowLocationPicker(false);
  };

  const chooseCurrentLocation = useCallback(async () => {
    const address = await fetchAddressFromGps();
    if (!address?.coords) return;
    selectedCircleIdRef.current = null;
    setSelectedCircleId(null);
    setLocation(address.coords);
    setLocationChoice("current");
    setLocationLabel(
      address.formattedAddress ||
        [address.city, address.state].filter(Boolean).join(", ") ||
        "Current location",
    );
    setShowLocationPicker(false);
  }, [fetchAddressFromGps]);

  const handleBookCare = (provider: SearchResult) => {
    setSelectedProvider(provider);
    router.push({
      pathname: "/(root)/(user)/provider/[id]",
      params: { id: provider.id, circleId: selectedCircleId || "", ...(selectedService ? { service: selectedService } : {}) },
    });
  };

  const submitBooking = async () => {
    if (!user?.id || !selectedProvider || !selectedCircle) return;
    if (!selectedCircle.elder_id || typeof selectedCircle.latitude !== "number" || typeof selectedCircle.longitude !== "number") {
      Alert.alert("Elder location needed", "This circle needs an elder profile and saved home location.");
      return;
    }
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
    if (!isFutureVisit(start)) {
      Alert.alert("Choose a future visit", "You cannot request a service for a past date or time.");
      return;
    }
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
        caretaker_id: selectedProvider.id,
        carefamily_id: selectedCircle.id,
        elder_id: selectedCircle.elder_id,
        service_id: selectedServiceIds[0] || null,
        service_address: selectedCircle.service_address,
        service_latitude: selectedCircle.latitude,
        service_longitude: selectedCircle.longitude,
        allowed_radius_m: allowedRadiusM,
        service_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        hours: durationHours,
        total_amount: calculateServiceBill(bookingHourlyRate, durationHours * 3600, 0).total,
        hourly_rate: bookingHourlyRate,
        special_instructions: [specialInstructions.trim(), selectedAddOns.length ? `Requested add-ons: ${selectedAddOns.join(", ")}` : ""].filter(Boolean).join("\n") || null,
        status: "requested",
      })
      .select("id")
      .single();
    if (bookingError || !booking?.id) {
      setIsBooking(false);
      Alert.alert("Could not send request", bookingError?.message || "Please try again.");
      return;
    }
    if (selectedServiceIds.length > 0) {
      const { error: servicesError } = await supabase
        .from("booking_services")
        .insert(
          selectedServiceIds.map((service_id) => ({
            booking_id: booking.id,
            service_id,
          })),
        );
      if (servicesError) {
        const { error: cancelError } = await supabase.from("bookings").update({ status: "cancelled", cancel_reason: "Selected services could not be saved" }).eq("id", booking.id).eq("family_id", user.id);
        const { error: deleteError } = cancelError ? { error: cancelError } : await supabase.from("bookings").delete().eq("id", booking.id).eq("family_id", user.id);
        setIsBooking(false);
        Alert.alert("Could not save selected services", deleteError ? `${servicesError.message} The request may still be visible in Bookings.` : `${servicesError.message} Please try again.`);
        return;
      }
    }
    setIsBooking(false);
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
        "search_service_providers",
        {
          p_latitude: location.latitude,
          p_longitude: location.longitude,
        },
      );
      if (caretakerError) throw caretakerError;
      const nextResults = (caretakers || [])
        .flatMap((caretaker: any) => {
          const distanceKm = Number(caretaker.distance_km || 0);
          const serviceNames = caretaker.service_names || [];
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
              bio: caretaker.bio || null,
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
  }, [location, supabase]);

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
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabSwipe.panHandlers}
    >
      <GradientBackdrop />
      <View className="px-5 pt-3 pb-2">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-2xl font-bold text-white">
            Find Services & Providers
          </Text>
          <TouchableOpacity
            onPress={() => setShowLocationPicker(true)}
            className="p-2"
          >
            <SymbolView name="location.fill" size={19} tintColor="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          onPress={() => setShowLocationPicker(true)}
          className="flex-row items-center bg-surfaceLight dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark rounded-xl px-3 py-2 mb-3"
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
        <View className="h-10 flex-row items-center bg-surfaceLight dark:bg-surfaceDark border rounded-2xl px-3 mb-3 shadow-sm border-surfaceBorderLight dark:border-surfaceBorderDark">
          <FontAwesome5 name="search" size={15} color="#8E939C" />
          <TextInput
            placeholder="Search services, categories, providers..."
            placeholderTextColor="#8E939C"
            selectionColor={isDark ? "#C73D17" : "#5C4033"}
            cursorColor={isDark ? "#C73D17" : "#5C4033"}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            className="flex-1 ml-3 text-textLight dark:text-textDark text-sm"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => { setSearchQuery(""); Keyboard.dismiss(); setIsSearchFocused(false); }}>
              <SymbolView
                name="xmark.circle.fill"
                size={16}
                tintColor="#8E939C"
              />
            </TouchableOpacity>
          )}
        </View>
        {showLocationCard && <View className="mb-3 rounded-2xl border border-brown/20 bg-brown/5 p-4 dark:border-orangeRed/30 dark:bg-orangeRed/10">
            <Text className="text-sm font-semibold text-textLight dark:text-textDark">
              Choose a location to find nearby providers
            </Text>
            <Text className="mt-1 text-xs text-[#FDF6E9] dark:text-mutedDark">
              Search near an elder’s care circle home, your saved location, or your current location.
            </Text>
            <View className="mt-3 flex-row gap-2">
              {savedLocation && (
                <TouchableOpacity
                  onPress={chooseSavedLocation}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: locationChoice === "saved" }}
                  className={`flex-1 items-center rounded-xl border px-3 py-2.5 ${locationChoice === "saved" ? "border-brown bg-brown dark:border-orangeRed dark:bg-orangeRed" : "border-white/45 bg-brown/70 dark:border-orangeRed/40 dark:bg-transparent"}`}
                >
                  <Text className={`text-xs font-bold ${locationChoice === "saved" ? "text-white" : "text-[#FDF6E9] dark:text-orangeRed"}`}>
                    Use saved location
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={chooseCurrentLocation}
                disabled={isLocating}
                accessibilityRole="radio"
                accessibilityState={{ selected: locationChoice === "current" }}
                className={`flex-1 items-center rounded-xl border px-3 py-2.5 ${locationChoice === "current" ? "border-brown bg-brown dark:border-orangeRed dark:bg-orangeRed" : "border-white/45 bg-brown/70 dark:border-orangeRed/40 dark:bg-transparent"}`}
              >
                {isLocating ? (
                  <ActivityIndicator color="#A24B2A" />
                ) : (
                  <Text className={`text-xs font-bold ${locationChoice === "current" ? "text-white" : "text-[#FDF6E9] dark:text-orangeRed"}`}>
                    Use current location
                  </Text>
                )}
              </TouchableOpacity>
            </View>
        </View>}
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
                onPress={() => {
                  setSelectedFilter(filter);
                  setSelectedService(null);
                  setProviderFilterEdit({ key: routeKey, value: { ...providerFilters, services: [] } });
                }}
                className={`py-2 px-3.5 rounded-full mr-2 border ${selected ? "bg-brown dark:bg-actionDark border-brown dark:border-[#eb6b31]" : "bg-brown/70 border-white/40 dark:bg-surfaceDark dark:border-[#8E939C]/30"}`}
              >
                <Text
                  className={`text-xs font-semibold ${selected ? "text-white" : "text-[#FDF6E9] dark:text-textDark"}`}
                >
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <View className="mt-1 flex-row items-center justify-between">
          <TouchableOpacity
            onPress={openProviderFilters}
            accessibilityRole="button"
            accessibilityLabel={`Filter providers${activeFilterCount ? `, ${activeFilterCount} active filters` : ""}`}
            className="flex-row items-center rounded-xl border border-surfaceBorderLight bg-surfaceLight px-3 py-2.5 dark:border-surfaceBorderDark dark:bg-surfaceDark"
          >
            <FontAwesome5 name="sliders-h" size={14} color={isDark ? "#F28B64" : "#5C4033"} />
            <Text className="ml-2 text-xs font-bold text-textLight dark:text-textDark">
              Services & filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
            </Text>
          </TouchableOpacity>
          <Text className="ml-3 text-xs font-medium text-white/80">
            {location && !isLoading ? `${visibleResults.length} members` : ""}
          </Text>
        </View>
        {(providerFilters.services.length > 0 || selectedService) && (
          <Text numberOfLines={2} className="mt-2 text-xs font-medium text-white/90">
            Must offer: {[...new Set([...providerFilters.services, ...(selectedService ? [selectedService] : [])])].join(", ")}
          </Text>
        )}
      </View>

      {visibleServices.length > 0 && (
        <View className="px-5 pb-3">
          <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">Services</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="max-h-28">
            {visibleServices.map((item) => (
              <TouchableOpacity key={item.name} onPress={() => setServiceDetails({ ...item, ratingAvg: serviceRatings[item.name]?.average, ratingCount: serviceRatings[item.name]?.count })} className={`mr-2 w-64 flex-row items-center rounded-2xl border border-surfaceBorderLight p-3 dark:border-surfaceBorderDark ${selectedService === item.name ? "bg-brown/20 dark:bg-actionDark/25" : "bg-surfaceLight dark:bg-surfaceDark"}`}>
                <View className="h-11 w-11 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/20"><ServiceIcon name={item.icon} size={18} /></View>
                <View className="mx-3 w-px self-stretch bg-white/50" />
                <View className="flex-1">
                <Text numberOfLines={2} className="text-sm font-bold text-textLight dark:text-textDark">{item.name}</Text>
                <Text className="mt-1 text-xs font-semibold text-brown dark:text-orangeRed">{serviceRatings[item.name]?.count ? `★ ${serviceRatings[item.name].average.toFixed(1)} (${serviceRatings[item.name].count} reviews)` : "No reviews yet"}</Text>
                <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">~{item.estimatedMinutes} min · From ₹{item.baseHourlyRate}/hr</Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {selectedService && <TouchableOpacity onPress={() => setSelectedService(null)} className="self-start pt-2"><Text className="text-xs font-semibold text-brown dark:text-orangeRed">Clear service: {selectedService} ×</Text></TouchableOpacity>}
        </View>
      )}

      {isLoading ? (
        <View className="mx-5 flex-1 items-center justify-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <ActivityIndicator color="#A24B2A" />
          <Text className="mt-3 text-sm text-mutedLight dark:text-mutedDark">
            Finding nearby providers...
          </Text>
        </View>
      ) : error ? (
        <View className="mx-5 mt-6 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-5 dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <Text className="text-center text-sm text-red-500">{error}</Text>
        </View>
      ) : !location ? (
        <View className="mx-5 mt-6 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-5 dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <Text className="text-center text-sm text-mutedLight dark:text-mutedDark">
            Choose a location to see available CareFamily providers nearby.
          </Text>
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={visibleResults}
          keyExtractor={(item) => item.id}
          contentContainerClassName="px-5 pt-2 pb-24"
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Text className="mt-8 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-5 text-center text-sm text-textLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-textDark">
              {searchQuery.trim() || selectedService || selectedCategoryId || activeFilterCount
                ? "No nearby members match these requirements. Try fewer services or adjust your filters and location."
                : "No providers are available within their service area for this location."}
            </Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={() => router.push({ pathname: "/(root)/(user)/provider/[id]", params: { id: item.id, circleId: selectedCircleId || "", ...(selectedService ? { service: selectedService } : {}) } })}
              className="bg-surfaceLight dark:bg-surfaceDark rounded-2xl p-4 border mb-3 shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark"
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
                  <Text className="text-xs text-mutedLight dark:text-mutedDark mt-0.5">
                    {item.specialty} · {item.experience}
                  </Text>
                  <Text className="text-xs text-mutedLight dark:text-mutedDark mt-1">
                    {item.distanceKm < 1
                      ? "Less than 1 km away"
                      : `${item.distanceKm.toFixed(1)} km away`}
                    {item.city ? ` · ${item.city}` : ""}
                  </Text>
                </View>
                <View className="items-end ml-2">
                  <View className="flex-row items-center bg-brown/10 dark:bg-orangeRed/15 border border-brown/25 dark:border-orangeRed/30 px-2 py-0.5 rounded-md">
                    <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                      ★ {item.rating ? item.rating.toFixed(1) : "New"}
                    </Text>
                    {item.reviews > 0 && (
                      <Text className="text-[10px] text-mutedLight dark:text-mutedDark ml-1">
                        ({item.reviews})
                      </Text>
                    )}
                  </View>
                  <Text className="font-bold text-base text-brown dark:text-orangeRed">
                    ₹{item.rate}/hr
                  </Text>
                  <Text
                    className={`text-[11px] font-medium ${item.isOnline ? "text-green-600 dark:text-green-400" : "text-mutedLight dark:text-mutedDark"}`}
                  >
                    {item.isOnline ? "Available now" : "Available on request"}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center justify-between pt-3 mt-2 border-t border-[#8E939C]/15">
                <View className="flex-row items-center">
                  <Text className="text-xs font-bold text-brown dark:text-orangeRed mr-1">
                    ★
                  </Text>
                  <Text className="text-xs font-bold text-textLight dark:text-textDark">
                    {item.rating ? item.rating.toFixed(1) : "New"}
                  </Text>
                  <Text className="text-xs text-mutedLight dark:text-mutedDark ml-1">
                    ({item.reviews} reviews)
                  </Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <TouchableOpacity
                    onPress={(event) => { event.stopPropagation(); handleBookCare(item); }}
                    className="bg-brown dark:bg-orangeRed py-1.5 px-3 rounded-full"
                  >
                    <Text className="text-xs font-bold text-white">
                      Book Service
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <Modal
        visible={showProviderFilters}
        transparent
        animationType="slide"
        onRequestClose={() => setShowProviderFilters(false)}
      >
        <SafeAreaView edges={["top", "bottom"]} className="flex-1 justify-end bg-black/45">
          <Pressable
            className="absolute inset-0"
            onPress={() => setShowProviderFilters(false)}
            accessibilityLabel="Close provider filters"
          />
          <View className="h-[88%] rounded-t-3xl border border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <View className="flex-row items-center justify-between border-b border-surfaceBorderLight px-5 py-4 dark:border-surfaceBorderDark">
              <View className="mr-2 flex-1">
                <Text className="text-lg font-bold text-textLight dark:text-textDark">Find the right member</Text>
                <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">Members must offer every service you select.</Text>
              </View>
              <TouchableOpacity onPress={() => setShowProviderFilters(false)} accessibilityRole="button" accessibilityLabel="Close filters" className="p-2">
                <SymbolView name="xmark.circle.fill" size={21} tintColor={isDark ? "#F28B64" : "#5C4033"} />
              </TouchableOpacity>
            </View>
            <ScrollView className="flex-1" contentContainerClassName="px-5 pb-5" showsVerticalScrollIndicator={false}>
              <Text className="mb-2 mt-4 text-sm font-bold text-textLight dark:text-textDark">Required services</Text>
              {SERVICE_CATEGORIES.filter((group) => !selectedCategoryId || group.id === selectedCategoryId).map((group) => (
                <View key={group.id} className="mb-4">
                  <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-brown dark:text-orangeRed">{group.shortName}</Text>
                  {SERVICE_CATALOG.filter((item) => item.categoryId === group.id).map((item) => {
                    const checked = draftProviderFilters.services.includes(item.name);
                    return (
                      <TouchableOpacity
                        key={item.name}
                        onPress={() => toggleDraftService(item.name)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked }}
                        className={`mb-2 flex-row items-center rounded-xl border px-3 py-3 ${checked ? "border-brown bg-brown/10 dark:border-orangeRed dark:bg-orangeRed/15" : "border-surfaceBorderLight bg-white/30 dark:border-surfaceBorderDark dark:bg-white/5"}`}
                      >
                        <View className={`mr-3 h-5 w-5 items-center justify-center rounded-md border ${checked ? "border-brown bg-brown dark:border-orangeRed dark:bg-orangeRed" : "border-mutedLight dark:border-mutedDark"}`}>
                          {checked && <FontAwesome5 name="check" size={11} color="#FFFFFF" />}
                        </View>
                        <Text className="flex-1 text-sm font-semibold text-textLight dark:text-textDark">{item.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
              <Text className="mb-2 text-sm font-bold text-textLight dark:text-textDark">Sort members by</Text>
              <View className="mb-4 flex-row flex-wrap">
                {([
                  { key: "nearest", label: "Nearest" },
                  { key: "rating", label: "Top rated" },
                  { key: "price", label: "Lowest hourly rate" },
                ] as const).map((option) => (
                  <TouchableOpacity
                    key={option.key}
                    onPress={() => setDraftProviderFilters((current) => ({ ...current, sortBy: option.key }))}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: draftProviderFilters.sortBy === option.key }}
                    className={`mb-2 mr-2 rounded-full border px-3 py-2 ${draftProviderFilters.sortBy === option.key ? "border-brown bg-brown dark:border-orangeRed dark:bg-orangeRed" : "border-surfaceBorderLight bg-white/30 dark:border-surfaceBorderDark dark:bg-white/5"}`}
                  >
                    <Text className={`text-xs font-semibold ${draftProviderFilters.sortBy === option.key ? "text-white" : "text-textLight dark:text-textDark"}`}>{option.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {([
                { key: "verifiedOnly", label: "Verified members only" },
                { key: "availableNow", label: "Available now" },
              ] as const).map((option) => (
                <TouchableOpacity
                  key={option.key}
                  onPress={() => setDraftProviderFilters((current) => ({ ...current, [option.key]: !current[option.key] }))}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: draftProviderFilters[option.key] }}
                  className="mb-2 flex-row items-center justify-between rounded-xl border border-surfaceBorderLight bg-white/30 px-3 py-3 dark:border-surfaceBorderDark dark:bg-white/5"
                >
                  <Text className="text-sm font-semibold text-textLight dark:text-textDark">{option.label}</Text>
                  <FontAwesome5 name={draftProviderFilters[option.key] ? "check-circle" : "circle"} solid={draftProviderFilters[option.key]} size={19} color={draftProviderFilters[option.key] ? (isDark ? "#F28B64" : "#5C4033") : "#8E939C"} />
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View className="flex-row border-t border-surfaceBorderLight px-5 py-4 dark:border-surfaceBorderDark">
              <TouchableOpacity onPress={() => setDraftProviderFilters(defaultProviderFilters)} accessibilityRole="button" className="mr-3 items-center justify-center rounded-xl border border-surfaceBorderLight px-5 dark:border-surfaceBorderDark">
                <Text className="text-sm font-bold text-brown dark:text-orangeRed">Clear</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setProviderFilterEdit({ key: routeKey, value: draftProviderFilters });
                  setSelectedService(null);
                  setShowProviderFilters(false);
                }}
                accessibilityRole="button"
                className="flex-1 items-center rounded-xl bg-brown py-3.5 dark:bg-actionDark"
              >
                <Text className="text-sm font-bold text-white">Show matching members</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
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
            <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
              {selectedProvider?.name}
            </Text>
            <Text className="mt-4 text-sm font-semibold text-textLight dark:text-textDark">Care for {selectedCircle?.elder_name || "your loved one"}</Text>
            <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{selectedCircle?.name} · {selectedCircle?.service_address}</Text>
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
            {selectedProvider?.services.length ? (
              <>
                <Text className="mt-5 mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
                  Select a service
                </Text>
                <View>
                  {selectedProvider.services.map((service) => (
                    <ServiceSelectCard
                      key={service}
                      name={service}
                      rate={offeredServices.find((item) => item.name === service)?.hourly_rate}
                      ratingAvg={offeredServices.find((item) => item.name === service)?.rating_avg}
                      ratingCount={offeredServices.find((item) => item.name === service)?.rating_count}
                      selected={selectedServices.includes(service)}
                      onPress={() => {
                        setShowBookingSheet(false);
                        setDetailsFromBookingSheet(true);
                        afterModalCloses(() => setServiceDetails({ name: service, baseHourlyRate: offeredServices.find((item) => item.name === service)?.hourly_rate, ratingAvg: offeredServices.find((item) => item.name === service)?.rating_avg, ratingCount: offeredServices.find((item) => item.name === service)?.rating_count }));
                      }}
                    />
                  ))}
                </View>
                {selectedServices.map((serviceName) => {
                  const item = getCatalogService(serviceName);
                  return item ? (
                    <View key={serviceName} className="mt-3">
                      <Text className="text-xs text-mutedLight dark:text-mutedDark">{serviceName} · ~{item.estimatedMinutes} min · Catalog from ₹{item.baseHourlyRate}/hr</Text>
                      {item.addOns?.map((addOn) => {
                        const key = `${serviceName}: ${addOn}`;
                        return <TouchableOpacity key={key} onPress={() => setSelectedAddOns((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])} className="flex-row items-center py-2">
                          <Text className="mr-2 text-brown dark:text-orangeRed">{selectedAddOns.includes(key) ? "☑" : "☐"}</Text>
                          <Text className="text-sm text-textLight dark:text-textDark">{addOn}</Text>
                        </TouchableOpacity>;
                      })}
                    </View>
                  ) : null;
                })}
                {selectedAddOns.length > 0 && <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">Ask the provider to confirm add-on availability and price.</Text>}
              </>
            ) : null}
            <Text className="mt-5 mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
              Instructions for the provider (optional)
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
            <View className="mt-5 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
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
                <Text className="mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">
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
            <ServiceRadiusPicker value={allowedRadiusM} onChange={setAllowedRadiusM} />
            {selectedProvider && (
              <View className="mt-4 rounded-2xl bg-brown/10 dark:bg-orangeRed/15 p-4">
                <Text className="text-sm text-mutedLight dark:text-mutedDark">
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
                <Text className="text-sm text-mutedLight dark:text-mutedDark">Estimated price</Text>
                <Text className="mt-1 text-2xl font-bold text-brown dark:text-orangeRed">
                  ₹{(() => {
                    const [sh, sm] = startTime.split(":").map(Number);
                    const [eh, em] = endTime.split(":").map(Number);
                    let hours = (eh * 60 + em - (sh * 60 + sm)) / 60;
                    if (hours <= 0) hours += 24;
                    return calculateServiceBill(bookingHourlyRate, Math.min(hours, 12) * 3600, 0).total.toFixed(2);
                  })()}
                </Text>
                <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                  ₹{selectedProvider.rate}/hr with a 1-hour minimum. Extra time is pro-rata; unapproved delay adds a 15% surcharge. Add-ons need provider confirmation.
                </Text>
              </View>
            )}
            <TouchableOpacity
              onPress={submitBooking}
              disabled={isBooking}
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
          minimumDate={timePickerTarget === "date" ? getTodayStart() : undefined}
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
        onRequestClose={() => setShowLocationPicker(false)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <ScrollView
            className="mb-16 max-h-[85%] rounded-t-3xl bg-surfaceLight dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark"
            contentContainerClassName="px-5 pt-6 pb-8"
            keyboardShouldPersistTaps="handled"
          >
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              Where do you need care?
            </Text>
            <Text className="text-sm text-mutedLight dark:text-mutedDark mt-1 mb-5">
              We’ll show providers who serve that area.
            </Text>
            {circles.map((circle) => (
              <TouchableOpacity key={circle.id} onPress={() => chooseCircle(circle)} className="flex-row items-center rounded-2xl border border-brown/30 p-4 mb-3">
                <SymbolView name="person.2.fill" size={20} tintColor="#A24B2A" />
                <View className="flex-1 ml-3">
                  <Text className="font-semibold text-textLight dark:text-textDark">{circle.elder_name || circle.name}’s care circle</Text>
                  <Text numberOfLines={2} className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{circle.service_address || "Home location needed"}</Text>
                </View>
              </TouchableOpacity>
            ))}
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
                    className="text-xs text-mutedLight dark:text-mutedDark mt-1"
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
            <TouchableOpacity
              onPress={() => setShowLocationPicker(false)}
              className="items-center mt-4"
            >
              <Text className="text-sm font-semibold text-brown dark:text-orangeRed">
                Cancel
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
      <ServiceDetailsModal
        service={serviceDetails}
        onClose={() => {
          setServiceDetails(null);
          if (detailsFromBookingSheet) {
            setDetailsFromBookingSheet(false);
            afterModalCloses(() => setShowBookingSheet(true));
          }
        }}
        onBookNow={(chosen) => {
          setServiceDetails(null);
          if (detailsFromBookingSheet && selectedProvider?.services.includes(chosen.name)) {
            setDetailsFromBookingSheet(false);
            setSelectedAddOns([]);
            setSelectedServices([chosen.name]);
            afterModalCloses(() => setShowBookingSheet(true));
            return;
          }
          setSelectedFilter(SERVICE_CATEGORIES.find((group) => group.id === chosen.categoryId)?.shortName || "All");
          setSelectedService(chosen.name);
          setProviderFilterEdit({ key: routeKey, value: { ...providerFilters, services: [] } });
        }}
      />
    </SafeAreaView>
  );
}
