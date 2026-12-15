import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { useUser } from "@clerk/expo";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { useFocusEffect, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Booking } from "@/lib/schemas/supabase";

const CARE_FAMILY_BANNERS = [
  require("@/assets/images/featureImg5.png"),
  require("@/assets/images/featureImg6.png"),
  require("@/assets/images/featureImg7.png"),
  require("@/assets/images/featureImg8.png"),
] as const;
const BANNER_ASPECT_RATIO = 3061 / 1312;

type DashboardBooking = Pick<
  Booking,
  "id" | "family_id" | "start_time" | "end_time" | "hours" | "total_amount" | "payment" | "status" | "service_timezone"
>;

type DashboardRequest = {
  id: string;
  family_id: string;
  family_name: string;
  elder_name: string | null;
  service_address: string | null;
  start_time: string;
  end_time: string;
  status: string;
  service_name: string | null;
  service_timezone: string;
  special_instructions: string | null;
};

function startOfWeek(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - start.getDay());
  return start;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function serviceDateKey(date: Date, timezone: string) {
  const values = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: "year" | "month" | "day") =>
    values.find((value) => value.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function formatSessionTime(start: string, end: string, timezone: string) {
  const startDate = new Date(start);
  const endDate = new Date(end);
  return `${startDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: timezone })} - ${endDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: timezone })}`;
}

export default function CareFamilyDashboardScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const bannerWidth = Math.max(0, windowWidth - 40);
  const bannerHeight = bannerWidth / BANNER_ASPECT_RATIO;
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/charts" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/(main)/dashboard",
  );
  const { user } = useUser();
  const userId = user?.id;
  const supabase = useSupabase();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const iconColor = isDark ? "#F28B64" : "#5C4033";

  const appNameSource = isDark
    ? require("@/assets/images/appNameLight.png")
    : require("@/assets/images/appNameDark.png");

  const [address, setAddress] = useState<string>("");
  const [bookings, setBookings] = useState<DashboardBooking[]>([]);
  const [requests, setRequests] = useState<DashboardRequest[]>([]);
  const [providerRating, setProviderRating] = useState({ average: 0, count: 0 });
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveBannerIndex((index) => (index + 1) % CARE_FAMILY_BANNERS.length);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function fetchAddress() {
      if (!user?.id) return;
      try {
        const { data: profData } = await supabase
          .from("caretaker_profiles")
          .select("address_line, city, state")
          .eq("id", user.id)
          .maybeSingle();

        if (profData && isMounted) {
          const parts = [profData.address_line, profData.city, profData.state].filter(Boolean);
          if (parts.length > 0) {
            setAddress(parts.join(", "));
            return;
          }
        }
      } catch (e) {
        console.warn("Could not load agency address:", e);
      }
    }
    fetchAddress();
    return () => {
      isMounted = false;
    };
  }, [user?.id, supabase]);

  const loadDashboard = useCallback(async () => {
    if (!userId) {
      setDashboardLoading(false);
      return;
    }
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const [bookingsResult, requestsResult, profileResult] = await Promise.all([
        supabase
          .from("bookings")
          .select("id, family_id, start_time, end_time, hours, total_amount, payment, status, service_timezone")
          .eq("caretaker_id", userId),
        supabase.rpc("get_care_requests_for_caretaker", {
          p_caretaker_id: userId,
        }),
        supabase
          .from("caretaker_profiles")
          .select("rating_avg, rating_count")
          .eq("id", userId)
          .maybeSingle(),
      ]);

      const queryError = bookingsResult.error || requestsResult.error || profileResult.error;
      if (queryError) throw queryError;
      const bookingRows = (bookingsResult.data || []) as DashboardBooking[];
      setBookings(bookingRows);
      const timezoneByBooking = new Map(
        bookingRows.map((booking) => [booking.id, booking.service_timezone || "Asia/Kolkata"]),
      );
      setRequests(
        ((requestsResult.data || []) as unknown as DashboardRequest[]).map((request) => ({
          ...request,
          service_timezone: timezoneByBooking.get(request.id) || "Asia/Kolkata",
        })),
      );
      setProviderRating({
        average: Number(profileResult.data?.rating_avg || 0),
        count: Number(profileResult.data?.rating_count || 0),
      });
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Could not load dashboard data.",
      );
    } finally {
      setDashboardLoading(false);
    }
  }, [supabase, userId]);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
      if (!userId) return;
      const channel = supabase
        .channel(`carefamily-dashboard-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "bookings",
            filter: `caretaker_id=eq.${userId}`,
          },
          () => void loadDashboard(),
        )
        .subscribe();
      return () => {
        void supabase.removeChannel(channel);
      };
    }, [loadDashboard, supabase, userId]),
  );

  const familyName =
    user?.unsafeMetadata?.role === "careFamily" && user?.firstName
      ? `${user.firstName}'s Care Family`
      : user?.fullName || "Care Family Provider";

  const agencyAddress =
    address ||
    (user?.unsafeMetadata?.city as string) ||
    "Dispatch Office Base";

  const metrics = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeek(now);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const activeBookings = bookings.filter((booking) =>
      ["accepted", "ongoing"].includes(booking.status || ""),
    );
    const weeklyHours = bookings.reduce((sum, booking) => {
      const startsAt = new Date(booking.start_time);
      return startsAt >= weekStart && startsAt < weekEnd &&
        ["accepted", "ongoing", "completed"].includes(booking.status || "")
        ? sum + Number(booking.hours || 0)
        : sum;
    }, 0);
    const monthlyEarnings = bookings.reduce((sum, booking) => {
      const startsAt = new Date(booking.start_time);
      return startsAt >= monthStart && startsAt <= now &&
        booking.status === "completed" && booking.payment === "paid"
        ? sum + Number(booking.total_amount || 0)
        : sum;
    }, 0);
    return [
      {
        label: "Active Clients",
        value: new Set(activeBookings.map((booking) => booking.family_id)).size.toString(),
        icon: "person.2.fill",
        route: "/(root)/(careFamily)/(tabs)/(main)/jobs",
      },
      {
        label: "Weekly Hours",
        value: `${weeklyHours.toFixed(1)}h`,
        icon: "clock.fill",
        route: "/(root)/(careFamily)/(tabs)/(main)/jobs",
      },
      {
        label: "Monthly Earnings",
        value: formatCurrency(monthlyEarnings),
        icon: "banknote.fill",
        route: "/(root)/(careFamily)/(tabs)/(main)/jobs",
      },
      {
        label: "Provider Rating",
        value: providerRating.count
          ? `${providerRating.average.toFixed(1)} (${providerRating.count})`
          : "No ratings yet",
        icon: "checkmark.seal.fill",
        route: "/(root)/(careFamily)/(tabs)/careProfile",
      },
    ];
  }, [bookings, providerRating]);

  const requestedCount = requests.filter((request) => request.status === "requested").length;
  const todaySessions = useMemo(() => {
    const now = new Date();
    return requests
      .filter((request) => {
        return serviceDateKey(new Date(request.start_time), request.service_timezone) ===
            serviceDateKey(now, request.service_timezone) &&
          ["requested", "accepted", "ongoing", "completed"].includes(request.status);
      })
      .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
  }, [requests]);

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabSwipe.panHandlers}
    >
      <GradientBackdrop />
      <ScrollView
        contentContainerClassName="px-5 pt-4 pb-12"
        contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
        showsVerticalScrollIndicator={false}
      >
        {/* Header: App Logo Name Image */}
        <View className="flex-row items-center justify-between mb-3">
          <Image
            source={appNameSource}
            className="h-8 w-36"
            resizeMode="contain"
          />
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() =>
              router.push("/(root)/(careFamily)/(tabs)/careProfile" as any)
            }
            className="h-10 w-10 overflow-hidden rounded-full bg-white/15 items-center justify-center border border-white/60"
          >
            {user?.hasImage && user.imageUrl ? (
              <Image source={{ uri: user.imageUrl }} className="h-full w-full" resizeMode="cover" />
            ) : (
              <Text className="text-xs font-bold text-white">
                {(user?.fullName || "CF").trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Agency Provider Name & Address */}
        <View className="mb-5">
          <Text className="text-2xl font-extrabold text-white tracking-tight">
            {familyName}
          </Text>
          <View className="flex-row items-center mt-1">
            <Ionicons
              name="location-sharp"
              size={15}
              color="#FFFFFF"
            />
            <Text
              className="text-xs font-semibold text-white/80 ml-1 flex-1"
              numberOfLines={1}
            >
              {agencyAddress}
            </Text>
          </View>
        </View>

        <View
          style={{
            width: "100%",
            height: bannerHeight,
            marginTop: 14,
            marginBottom: 20,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.55)",
            overflow: "hidden",
          }}
        >
          <Image
            key={activeBannerIndex}
            source={CARE_FAMILY_BANNERS[activeBannerIndex]}
            resizeMode="cover"
            style={{ width: "100%", height: "100%" }}
            accessible={false}
          />
        </View>

        {/* Metrics Grid */}
        <View className="flex-row flex-wrap justify-between gap-y-3 mb-6">
          {metrics.map((metric) => (
            <TouchableOpacity
              key={metric.label}
              activeOpacity={0.8}
              onPress={() => router.push(metric.route as any)}
              accessibilityRole="button"
              accessibilityLabel={`${metric.label}: ${dashboardLoading ? "loading" : metric.value}`}
              className="w-[48%] flex-row items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-3 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark"
            >
              <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                <SymbolView name={metric.icon} size={18} tintColor={iconColor} />
              </View>
              <View className="mx-2.5 h-11 w-px bg-brown/20 dark:bg-orangeRed/25" />
              <View className="min-w-0 flex-1">
                <Text numberOfLines={2} className="text-[11px] font-medium text-mutedLight dark:text-mutedDark">
                  {metric.label}
                </Text>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} className="mt-1 text-base font-bold text-textLight dark:text-textDark">
                  {dashboardLoading ? "—" : metric.value}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {dashboardError && (
          <View className="mb-5 rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/30">
            <Text className="text-sm font-semibold text-red-700 dark:text-red-300">Dashboard data could not be loaded.</Text>
            <Text className="mt-1 text-xs text-red-700 dark:text-red-300">{dashboardError}</Text>
            <TouchableOpacity onPress={() => void loadDashboard()} className="mt-3 self-start rounded-lg bg-red-700 px-3 py-2">
              <Text className="text-xs font-bold text-white">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Client Requests */}
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => router.push("/(root)/(careFamily)/(tabs)/(main)/jobs")}
          accessibilityRole="button"
          accessibilityLabel="Open client requests"
          className="mb-6 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark"
        >
          <View className="flex-row items-center">
            <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
              <SymbolView name="envelope.fill" size={17} tintColor={iconColor} />
            </View>
            <View className="ml-3 min-w-0 flex-1">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                Client Requests
              </Text>
              <Text numberOfLines={2} className="mt-1 text-xs leading-4 text-mutedLight dark:text-mutedDark">
                {dashboardLoading
                  ? "Loading your latest requests…"
                  : requestedCount > 0
                    ? `${requestedCount} ${requestedCount === 1 ? "request is" : "requests are"} waiting for your response.`
                    : "No new requests are waiting for your response."}
              </Text>
            </View>
            <View className="ml-2 min-w-[42px] items-center rounded-full border border-surfaceBorderLight bg-brown/10 px-2.5 py-1 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
              {dashboardLoading ? (
                <ActivityIndicator size="small" color={iconColor} />
              ) : (
                <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                  {requestedCount}
                </Text>
              )}
            </View>
          </View>
          <View className="mt-4 flex-row items-center justify-between border-t border-brown/20 pt-3 dark:border-orangeRed/25">
            <Text className="text-xs font-semibold text-mutedLight dark:text-mutedDark">
              {requestedCount > 0 ? "Review and respond to requests" : "Browse available jobs"}
            </Text>
            <View className="flex-row items-center">
              <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                Open Requests
              </Text>
              <Ionicons name="chevron-forward" size={14} color={iconColor} />
            </View>
          </View>
        </TouchableOpacity>

        {/* Today's Schedule */}
        <View className="mb-6">
          <View style={{ marginBottom: 12, alignItems: "center", borderBottomWidth: 1, borderBottomColor: iconColor }}>
            <View style={{ minHeight: 43, paddingHorizontal: 15, justifyContent: "center", marginBottom: -1, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: iconColor, borderTopLeftRadius: 12, borderTopRightRadius: 12, backgroundColor: isDark ? "rgba(7,19,45,0.9)" : "rgba(255,252,246,0.9)" }}>
              <Text style={{ color: iconColor, fontSize: 13, fontWeight: "700", textAlign: "center" }}>
                Today&apos;s Care Schedule
              </Text>
            </View>
          </View>
          <View className="mb-3 items-center">
            <Text className="text-xs font-semibold text-mutedLight dark:text-mutedDark">
              {dashboardLoading ? "Loading sessions…" : `${todaySessions.length} ${todaySessions.length === 1 ? "session" : "sessions"} today`}
            </Text>
          </View>

          {!dashboardLoading && todaySessions.length === 0 && !dashboardError && (
            <View className="mb-3 items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-5 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <View className="mb-2 h-10 w-10 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                <SymbolView name="calendar" size={18} tintColor={iconColor} />
              </View>
              <Text className="text-sm font-semibold text-textLight dark:text-textDark">No sessions scheduled today</Text>
              <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">Accepted sessions will appear here.</Text>
            </View>
          )}

          {dashboardLoading && <ActivityIndicator className="mb-4" color={iconColor} />}

          {todaySessions.map((session) => (
            <TouchableOpacity
              key={session.id}
              activeOpacity={0.8}
              onPress={() => router.push("/(root)/(careFamily)/(tabs)/(main)/jobs")}
              className="mb-3 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark"
            >
              <View className="flex-row justify-between items-start mb-1">
                <Text className="font-bold text-base text-textLight dark:text-textDark flex-1 mr-2">
                  {session.elder_name || session.family_name}
                </Text>
                <View
                  className={`px-2.5 py-0.5 rounded-full border ${
                    session.status === "ongoing"
                      ? "bg-blue-100 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700/50"
                      : "bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700/50"
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      session.status === "ongoing"
                        ? "text-blue-700 dark:text-blue-300"
                        : "text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {session.status === "ongoing"
                      ? "In Progress"
                      : session.status === "completed"
                        ? "Completed"
                        : session.status === "requested"
                          ? "Requested"
                          : "Upcoming"}
                  </Text>
                </View>
              </View>

              <Text className="text-xs text-mutedLight dark:text-mutedDark mb-2">
                {session.service_name || "Care session"}
              </Text>

              {session.special_instructions ? (
                <View className="mb-3 rounded-xl border border-brown/15 bg-brown/5 p-3 dark:border-orangeRed/20 dark:bg-orangeRed/10">
                  <Text className="text-[11px] font-bold text-brown dark:text-orangeRed">
                    Note from client
                  </Text>
                  <Text numberOfLines={3} className="mt-1 text-xs leading-4 text-textLight dark:text-textDark">
                    {session.special_instructions}
                  </Text>
                </View>
              ) : null}

              <View className="flex-row items-center justify-between gap-3 pt-2 border-t border-brown/20 dark:border-orangeRed/25">
                <View className="flex-row shrink-0 items-center">
                  <Ionicons name="time" size={12} color="#8E939C" />
                  <Text className="text-xs font-medium text-mutedLight dark:text-mutedDark ml-1.5">
                    {formatSessionTime(session.start_time, session.end_time, session.service_timezone)}
                  </Text>
                </View>
                <View className="min-w-0 flex-1 flex-row items-center justify-end">
                  <Ionicons name="location-sharp" size={12} color="#8E939C" />
                  <Text numberOfLines={1} className="ml-1 text-right text-xs text-mutedLight dark:text-mutedDark">
                  {session.service_address || "Address not provided"}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
