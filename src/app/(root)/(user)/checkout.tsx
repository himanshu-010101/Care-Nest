import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceRadiusPicker } from "@/components/ServiceRadiusPicker";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { useSupabase } from "@/hooks/useSupabase";
import type { CareCircle } from "@/lib/careCircles";
import { getCatalogService, SERVICE_CATEGORIES } from "@/lib/serviceCatalog";
import { calculateServiceBill } from "@/lib/serviceLifecycle";
import {
  loadOfferedServices,
  selectedHourlyRate,
  type OfferedService,
} from "@/lib/servicePricing";
import { useUser } from "@clerk/expo";
import NativeDateTimePicker from "@expo/ui/community/datetime-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function parseServices(value: string | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    return Array.isArray(parsed)
      ? [
          ...new Set(
            parsed.filter(
              (name): name is string =>
                typeof name === "string" && name.trim().length > 0,
            ),
          ),
        ]
      : [];
  } catch {
    return [];
  }
}

function visitWindow(date: Date, startTime: string, endTime: string) {
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  const start = new Date(date);
  start.setHours(startHour, startMinute, 0, 0);
  const end = new Date(start);
  end.setHours(endHour, endMinute, 0, 0);
  if (end <= start) end.setDate(end.getDate() + 1);
  return { start, end, hours: (end.getTime() - start.getTime()) / 3_600_000 };
}

function isFutureVisit(start: Date) {
  return start.getTime() > Date.now();
}

function getTodayStart() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

export default function CheckoutScreen() {
  const {
    id,
    services: servicesParam,
    circleId,
  } = useLocalSearchParams<{
    id: string;
    services?: string;
    circleId?: string;
  }>();
  const selectedServices = useMemo(
    () => parseServices(servicesParam),
    [servicesParam],
  );
  const { user } = useUser();
  const supabase = useSupabase();
  const [providerName, setProviderName] = useState("");
  const [offeredServices, setOfferedServices] = useState<OfferedService[]>([]);
  const [circles, setCircles] = useState<CareCircle[]>([]);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(
    circleId || null,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [visitDate, setVisitDate] = useState(
    () => new Date(Date.now() + 86_400_000),
  );
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:00");
  const [timePickerTarget, setTimePickerTarget] = useState<
    "date" | "start" | "end" | null
  >(null);
  const [allowedRadiusM, setAllowedRadiusM] = useState<100 | 150 | 200>(150);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id || selectedServices.length === 0) return;
    let active = true;
    void Promise.all([
      supabase.rpc("get_caretaker_profile", { p_caretaker_id: id }),
      loadOfferedServices(supabase, id),
      supabase.rpc("get_my_care_circles"),
    ])
      .then(([profileResult, offers, circleResult]) => {
        if (!active) return;
        if (profileResult.error || circleResult.error)
          throw profileResult.error || circleResult.error;
        if (
          selectedServices.some(
            (name) => !offers.some((offer) => offer.name === name),
          )
        )
          throw new Error(
            "A selected service is no longer offered by this member.",
          );
        const profile = Array.isArray(profileResult.data)
          ? profileResult.data[0]
          : profileResult.data;
        setProviderName(
          String(
            (profile as { name?: string } | null)?.name || "CareFamily member",
          ),
        );
        setOfferedServices(offers);
        const loaded = (circleResult.data || []) as CareCircle[];
        setCircles(loaded);
        setSelectedCircleId((current) =>
          current && loaded.some((circle) => circle.id === current)
            ? current
            : loaded.find((circle) => circle.id === circleId)?.id ||
              loaded[0]?.id ||
              null,
        );
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load checkout.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [id, selectedServices, circleId, supabase]);

  const selectedCircle = circles.find(
    (circle) => circle.id === selectedCircleId,
  );
  const hourlyRate = selectedHourlyRate(offeredServices, selectedServices);
  const { start, end, hours } = visitWindow(visitDate, startTime, endTime);
  const billableHours = Math.max(1, hours);
  const estimatedTotal = calculateServiceBill(
    hourlyRate,
    hours * 3600,
    0,
  ).total;
  const lineItems = selectedServices.map((name) => {
    const rate =
      offeredServices.find((offer) => offer.name === name)?.hourly_rate || 0;
    return {
      name,
      rate,
      amount: calculateServiceBill(rate, hours * 3600, 0).total,
    };
  });
  const servicesSubtotal =
    Math.round(lineItems.reduce((sum, item) => sum + item.amount, 0) * 100) /
    100;
  const roundingAdjustment =
    Math.round((estimatedTotal - servicesSubtotal) * 100) / 100;
  const pickerDate = new Date();
  const [pickerHour, pickerMinute] = (
    timePickerTarget === "end" ? endTime : startTime
  )
    .split(":")
    .map(Number);
  pickerDate.setHours(pickerHour || 0, pickerMinute || 0, 0, 0);

  const submitBooking = async () => {
    if (submitting || !id || !user?.id || !selectedCircle) return;
    if (
      !selectedCircle.elder_id ||
      typeof selectedCircle.latitude !== "number" ||
      typeof selectedCircle.longitude !== "number"
    ) {
      Alert.alert(
        "Elder location needed",
        "This care circle needs an elder profile and saved home location before booking.",
      );
      return;
    }
    if (!isFutureVisit(start) || hours > 12 || hours <= 0) {
      Alert.alert(
        "Check the visit time",
        "Choose a date and time in the future for a visit of up to 12 hours.",
      );
      return;
    }
    const selectedOffers = selectedServices.map((name) =>
      offeredServices.find((offer) => offer.name === name),
    );
    if (selectedOffers.some((offer) => !offer) || hourlyRate <= 0) {
      Alert.alert(
        "Price unavailable",
        "One of the selected services is no longer available.",
      );
      return;
    }
    setSubmitting(true);
    try {
      const serviceIds = selectedOffers.map((offer) => offer!.service_id);
      const { data: booking, error: bookingError } = await supabase
        .from("bookings")
        .insert({
          family_id: user.id,
          caretaker_id: id,
          carefamily_id: selectedCircle.id,
          elder_id: selectedCircle.elder_id,
          service_id: serviceIds[0],
          service_address: selectedCircle.service_address,
          service_latitude: selectedCircle.latitude,
          service_longitude: selectedCircle.longitude,
          allowed_radius_m: allowedRadiusM,
          service_timezone:
            Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          hours,
          hourly_rate: hourlyRate,
          total_amount: estimatedTotal,
          special_instructions:
            [
              specialInstructions.trim(),
              selectedAddOns.length
                ? `Requested add-ons: ${selectedAddOns.join(", ")}`
                : "",
            ]
              .filter(Boolean)
              .join("\n") || null,
          status: "requested",
        })
        .select("id")
        .single();
      if (bookingError || !booking?.id)
        throw bookingError || new Error("Could not create the booking.");
      const { error: servicesError } = await supabase
        .from("booking_services")
        .insert(
          serviceIds.map((service_id) => ({
            booking_id: booking.id,
            service_id,
          })),
        );
      if (servicesError) {
        const { error: cancelError } = await supabase
          .from("bookings")
          .update({
            status: "cancelled",
            cancel_reason: "Selected services could not be saved",
          })
          .eq("id", booking.id)
          .eq("family_id", user.id);
        const { error: deleteError } = cancelError
          ? { error: cancelError }
          : await supabase
              .from("bookings")
              .delete()
              .eq("id", booking.id)
              .eq("family_id", user.id);
        throw new Error(
          deleteError
            ? `${servicesError.message} The incomplete request may still appear in Bookings.`
            : servicesError.message,
        );
      }
      Alert.alert(
        "Request sent",
        `${providerName} can now review your request.`,
        [
          {
            text: "View Bookings",
            onPress: () =>
              router.replace("/(root)/(user)/(tabs)/(main)/bookings"),
          },
        ],
      );
    } catch (error) {
      Alert.alert(
        "Could not send request",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
      <ScrollView
        contentContainerClassName="px-5 pb-12"
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity onPress={() => router.back()} className="py-4">
          <Text className="font-semibold text-white">‹ Back to services</Text>
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-white">Checkout</Text>
        <Text className="mb-5 mt-1 text-sm text-white/80">
          Review your care visit before sending the request.
        </Text>
        {!id || selectedServices.length === 0 ? (
          <View className="rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-5 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-sm text-red-600 dark:text-red-400">
              Choose a service before checkout.
            </Text>
          </View>
        ) : loading ? (
          <ActivityIndicator color="#A24B2A" />
        ) : loadError ? (
          <View className="rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-5 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-sm text-red-600 dark:text-red-400">
              {loadError}
            </Text>
          </View>
        ) : (
          <>
            <View className="rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                Your services
              </Text>
              <Text className="mb-3 mt-1 text-xs text-mutedLight dark:text-mutedDark">
                With {providerName} · {selectedServices.length} service
                {selectedServices.length === 1 ? "" : "s"}
              </Text>
              {selectedServices.map((name) => {
                const category = SERVICE_CATEGORIES.find(
                  (item) => item.id === getCatalogService(name)?.categoryId,
                );
                return (
                  <View
                    key={name}
                    className="border-t border-surfaceBorderLight py-3 dark:border-surfaceBorderDark"
                  >
                    <Text className="text-sm font-bold text-textLight dark:text-textDark">
                      {name}
                    </Text>
                    <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                      {category?.name || "Care service"}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View className="mt-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                Service address
              </Text>
              <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                Choose the care circle and home address for this visit.
              </Text>
              {circles.length === 0 ? (
                <Text className="mt-3 text-sm text-mutedLight dark:text-mutedDark">
                  No care circle found. Set up an elder profile or join a care
                  circle first.
                </Text>
              ) : (
                circles.map((circle) => (
                  <TouchableOpacity
                    key={circle.id}
                    onPress={() => setSelectedCircleId(circle.id)}
                    className={`mt-3 rounded-xl border p-3 ${selectedCircleId === circle.id ? "border-brown bg-brown/10 dark:border-orangeRed dark:bg-orangeRed/15" : "border-surfaceBorderLight dark:border-surfaceBorderDark"}`}
                  >
                    <Text className="font-semibold text-textLight dark:text-textDark">
                      {circle.elder_name || circle.name}
                    </Text>
                    <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                      {circle.name} ·{" "}
                      {circle.service_address || "No home address"}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
            <View className="mt-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                Visit schedule
              </Text>
              <TouchableOpacity
                onPress={() => setTimePickerTarget("date")}
                className="mt-3 flex-row items-center justify-between rounded-xl border border-brown/30 px-4 py-3"
              >
                <Text className="text-sm text-textLight dark:text-textDark">
                  {visitDate.toLocaleDateString()}
                </Text>
                <SymbolView name="calendar" size={17} tintColor="#A24B2A" />
              </TouchableOpacity>
              <View className="mt-3 flex-row gap-3">
                <TouchableOpacity
                  onPress={() => setTimePickerTarget("start")}
                  className="flex-1 rounded-xl border border-brown/30 px-4 py-3"
                >
                  <Text className="text-xs text-mutedLight dark:text-mutedDark">
                    Start
                  </Text>
                  <Text className="mt-1 text-sm text-textLight dark:text-textDark">
                    {startTime}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setTimePickerTarget("end")}
                  className="flex-1 rounded-xl border border-brown/30 px-4 py-3"
                >
                  <Text className="text-xs text-mutedLight dark:text-mutedDark">
                    End
                  </Text>
                  <Text className="mt-1 text-sm text-textLight dark:text-textDark">
                    {endTime}
                  </Text>
                </TouchableOpacity>
              </View>
              <ServiceRadiusPicker
                value={allowedRadiusM}
                onChange={setAllowedRadiusM}
              />
              <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">
                {hours.toFixed(1)} hours · one-hour minimum
              </Text>
            </View>
            {selectedServices.some(
              (name) => getCatalogService(name)?.addOns?.length,
            ) ? (
              <View className="mt-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
                <Text className="text-base font-bold text-textLight dark:text-textDark">
                  Optional add-ons
                </Text>
                {selectedServices
                  .flatMap((name) =>
                    (getCatalogService(name)?.addOns || []).map(
                      (addOn) => `${name}: ${addOn}`,
                    ),
                  )
                  .map((key) => (
                    <TouchableOpacity
                      key={key}
                      onPress={() =>
                        setSelectedAddOns((current) =>
                          current.includes(key)
                            ? current.filter((item) => item !== key)
                            : [...current, key],
                        )
                      }
                      className="flex-row items-center py-2"
                    >
                      <Text className="mr-2 text-brown dark:text-orangeRed">
                        {selectedAddOns.includes(key) ? "☑" : "☐"}
                      </Text>
                      <Text className="flex-1 text-sm text-textLight dark:text-textDark">
                        {key}
                      </Text>
                    </TouchableOpacity>
                  ))}
                <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">
                  Availability and price require member confirmation.
                </Text>
              </View>
            ) : null}
            <View className="mt-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                Care instructions
              </Text>
              <TextInput
                value={specialInstructions}
                onChangeText={setSpecialInstructions}
                multiline
                maxLength={500}
                textAlignVertical="top"
                placeholder="Share routines or mobility needs (optional)"
                placeholderTextColor="#8E939C"
                className="mt-3 min-h-[88px] rounded-xl border border-brown/30 px-4 py-3 text-sm text-textLight dark:text-textDark"
              />
            </View>
            <View className="mt-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                Price details
              </Text>
              <Text className="mb-2 mt-1 text-xs text-mutedLight dark:text-mutedDark">
                Estimated for {billableHours.toFixed(1)} billable hour
                {billableHours === 1 ? "" : "s"} · one-hour minimum
              </Text>
              {lineItems.map((item) => (
                <View
                  key={item.name}
                  className="flex-row justify-between border-t border-surfaceBorderLight py-3 dark:border-surfaceBorderDark"
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                      {item.name}
                    </Text>
                    <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                      ₹{item.rate.toFixed(2)}/hr × {billableHours.toFixed(1)} hr
                    </Text>
                  </View>
                  <Text className="text-sm font-bold text-textLight dark:text-textDark">
                    ₹{item.amount.toFixed(2)}
                  </Text>
                </View>
              ))}
              <View className="mt-1 border-t border-surfaceBorderLight pt-3 dark:border-surfaceBorderDark">
                <View className="flex-row justify-between">
                  <Text className="text-sm text-mutedLight dark:text-mutedDark">
                    Services subtotal
                  </Text>
                  <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                    ₹{servicesSubtotal.toFixed(2)}
                  </Text>
                </View>
                {roundingAdjustment !== 0 ? (
                  <View className="mt-2 flex-row justify-between">
                    <Text className="text-sm text-mutedLight dark:text-mutedDark">
                      Rounding
                    </Text>
                    <Text className="text-sm text-textLight dark:text-textDark">
                      ₹{roundingAdjustment.toFixed(2)}
                    </Text>
                  </View>
                ) : null}
                <Text className="mt-4 text-sm font-bold text-textLight dark:text-textDark">
                  Other charges
                </Text>
                <View className="mt-2 flex-row justify-between">
                  <Text className="text-sm text-mutedLight dark:text-mutedDark">
                    Extra time
                  </Text>
                  <Text className="text-sm text-mutedLight dark:text-mutedDark">
                    ₹0.00 now
                  </Text>
                </View>
                <View className="mt-2 flex-row justify-between">
                  <Text className="text-sm text-mutedLight dark:text-mutedDark">
                    Delay surcharge
                  </Text>
                  <Text className="text-sm text-mutedLight dark:text-mutedDark">
                    ₹0.00 now
                  </Text>
                </View>
                {selectedAddOns.length ? (
                  <View className="mt-2 flex-row justify-between">
                    <Text className="flex-1 pr-3 text-sm text-mutedLight dark:text-mutedDark">
                      {selectedAddOns.length} add-on
                      {selectedAddOns.length === 1 ? "" : "s"}
                    </Text>
                    <Text className="text-sm text-mutedLight dark:text-mutedDark">
                      Price to confirm
                    </Text>
                  </View>
                ) : null}
                <View className="mt-3 flex-row justify-between">
                  <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                    Other charges included now
                  </Text>
                  <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                    ₹0.00
                  </Text>
                </View>
              </View>
              <View className="mt-4 flex-row items-center justify-between border-t border-surfaceBorderLight pt-4 dark:border-surfaceBorderDark">
                <Text className="text-base font-bold text-textLight dark:text-textDark">
                  Estimated total
                </Text>
                <Text className="text-xl font-bold text-brown dark:text-orangeRed">
                  ₹{estimatedTotal.toFixed(2)}
                </Text>
              </View>
              <Text className="mt-3 text-xs text-mutedLight dark:text-mutedDark">
                Add-ons, extra time, and delay charges are confirmed or
                calculated after the visit. No payment is collected now.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => void submitBooking()}
              disabled={submitting || !selectedCircle}
              className="mt-5 items-center rounded-2xl border border-surfaceBorderLight bg-brown py-4 dark:border-surfaceBorderDark dark:bg-actionDark"
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="font-bold text-white">
                  Send Service Request
                </Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
      {timePickerTarget && (
        <NativeDateTimePicker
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
                const value = `${String(changedDate.getHours()).padStart(2, "0")}:${String(changedDate.getMinutes()).padStart(2, "0")}`;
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
