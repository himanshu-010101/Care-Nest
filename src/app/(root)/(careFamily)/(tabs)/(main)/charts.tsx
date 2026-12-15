import { GradientBackdrop } from "@/components/GradientBackdrop";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { useUser } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type BookingRow = {
  id: string;
  family_id: string;
  start_time: string;
  hours: number | null;
  total_amount: number | null;
  payment: string | null;
  status: string | null;
};

type RatingRow = { rating_avg: number | null; rating_count: number | null };

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

function sixMonthWindow(now: Date) {
  return Array.from({ length: 6 }, (_, index) => {
    const month = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    return { date: month, key: `${month.getFullYear()}-${month.getMonth()}` };
  });
}

export default function CareFamilyChartsScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/charts" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/(main)/charts",
  );
  const { user } = useUser();
  const caretakerId = user?.id;
  const supabase = useSupabase();
  const { colorScheme } = useColorScheme();
  const dark = colorScheme === "dark";
  const accent = dark ? "#F28B64" : "#5C4033";
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [rating, setRating] = useState<RatingRow>({ rating_avg: 0, rating_count: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCharts = useCallback(async () => {
    if (!caretakerId) {
      setBookings([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const [bookingsResult, ratingResult] = await Promise.all([
      supabase
        .from("bookings")
        .select("id, family_id, start_time, hours, total_amount, payment, status")
        .eq("caretaker_id", caretakerId)
        .order("start_time", { ascending: false }),
      supabase
        .from("caretaker_profiles")
        .select("rating_avg, rating_count")
        .eq("id", caretakerId)
        .maybeSingle(),
    ]);
    if (bookingsResult.error || ratingResult.error) {
      setError((bookingsResult.error || ratingResult.error)?.message || "Could not load your earnings and activity.");
    } else {
      setBookings((bookingsResult.data || []) as BookingRow[]);
      setRating({
        rating_avg: Number(ratingResult.data?.rating_avg || 0),
        rating_count: Number(ratingResult.data?.rating_count || 0),
      });
    }
    setLoading(false);
  }, [caretakerId, supabase]);

  useFocusEffect(
    useCallback(() => {
      void loadCharts();
      if (!caretakerId) return;
      const channel = supabase
        .channel(`carefamily-charts-${caretakerId}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "bookings",
          filter: `caretaker_id=eq.${caretakerId}`,
        }, () => void loadCharts())
        .subscribe();
      return () => { void supabase.removeChannel(channel); };
    }, [caretakerId, loadCharts, supabase]),
  );

  const stats = useMemo(() => {
    const now = new Date();
    const months = sixMonthWindow(now).map(({ date, key }) => {
      const paid = bookings.filter((booking) => {
        const start = new Date(booking.start_time);
        return `${start.getFullYear()}-${start.getMonth()}` === key && booking.status === "completed" && booking.payment === "paid";
      });
      return {
        label: date.toLocaleDateString(undefined, { month: "short" }),
        amount: paid.reduce((sum, booking) => sum + Number(booking.total_amount || 0), 0),
        isCurrent: date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear(),
      };
    });
    const completed = bookings.filter((booking) => booking.status === "completed");
    const active = bookings.filter((booking) => ["accepted", "ongoing"].includes(booking.status || ""));
    const paidTotal = bookings.filter((booking) => booking.status === "completed" && booking.payment === "paid")
      .reduce((sum, booking) => sum + Number(booking.total_amount || 0), 0);
    return {
      months,
      maximum: Math.max(...months.map((month) => month.amount), 1),
      paidTotal,
      completedCount: completed.length,
      activeClients: new Set(active.map((booking) => booking.family_id)).size,
      completedHours: completed.reduce((sum, booking) => sum + Number(booking.hours || 0), 0),
      requestedCount: bookings.filter((booking) => booking.status === "requested").length,
    };
  }, [bookings]);

  const statCards = [
    { label: "Paid earnings", value: formatCurrency(stats.paidTotal), icon: "banknote.fill" },
    { label: "Completed sessions", value: String(stats.completedCount), icon: "checkmark.circle.fill" },
    { label: "Active clients", value: String(stats.activeClients), icon: "person.2.fill" },
    { label: "Completed hours", value: `${stats.completedHours.toFixed(1)} hrs`, icon: "clock.fill" },
  ];

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent" {...tabSwipe.panHandlers}>
      <GradientBackdrop />
      <ScrollView
        contentContainerClassName="px-5 pt-4 pb-12"
        contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
        showsVerticalScrollIndicator={false}
      >
        <Text className="text-2xl font-extrabold tracking-tight text-white">Earnings & Activity</Text>
        <Text className="mb-5 mt-1 text-sm text-white/80">A live summary of your completed CareFamily work.</Text>

        {error ? (
          <View className="mb-4 rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/30">
            <Text className="text-sm font-semibold text-red-700 dark:text-red-300">Charts could not be loaded.</Text>
            <Text className="mt-1 text-xs text-red-700 dark:text-red-300">{error}</Text>
            <TouchableOpacity onPress={() => void loadCharts()} className="mt-3 self-start rounded-lg bg-red-700 px-3 py-2">
              <Text className="text-xs font-bold text-white">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View className="mb-5 flex-row flex-wrap justify-between gap-y-3">
          {statCards.map((stat) => (
            <View key={stat.label} className="w-[48%] flex-row items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-3 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                <SymbolView name={stat.icon} size={18} tintColor={accent} />
              </View>
              <View className="mx-2.5 h-11 w-px bg-brown/20 dark:bg-orangeRed/25" />
              <View className="min-w-0 flex-1">
                <Text numberOfLines={2} className="text-[11px] font-medium text-mutedLight dark:text-mutedDark">{stat.label}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} className="mt-1 text-base font-bold text-textLight dark:text-textDark">
                  {loading ? "--" : stat.value}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View className="mb-5 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <View className="mb-1 flex-row items-start justify-between">
            <View>
              <Text className="text-base font-bold text-textLight dark:text-textDark">Monthly earnings</Text>
              <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">Completed, paid bookings · last 6 months</Text>
            </View>
            <Text className="text-sm font-bold text-brown dark:text-orangeRed">{loading ? "--" : formatCurrency(stats.paidTotal)}</Text>
          </View>
          {loading ? (
            <ActivityIndicator className="my-10" color={accent} />
          ) : (
            <View className="mt-5 h-44 flex-row items-end justify-between border-b border-surfaceBorderLight px-1 dark:border-surfaceBorderDark">
              {stats.months.map((month) => (
                <View key={`${month.label}-${month.isCurrent}`} className="h-full flex-1 items-center justify-end px-1">
                  <Text numberOfLines={1} className="mb-1 text-[9px] font-semibold text-mutedLight dark:text-mutedDark">
                    {month.amount ? formatCurrency(month.amount) : ""}
                  </Text>
                  <View
                    className={`w-full max-w-8 rounded-t-lg ${month.isCurrent ? "bg-brown dark:bg-orangeRed" : "bg-brown/40 dark:bg-orangeRed/40"}`}
                    style={{ height: Math.max(6, (month.amount / stats.maximum) * 112) }}
                  />
                  <Text className="mb-2 mt-2 text-[10px] font-medium text-mutedLight dark:text-mutedDark">{month.label}</Text>
                </View>
              ))}
            </View>
          )}
          {!loading && !error && stats.paidTotal === 0 ? (
            <Text className="mt-3 text-xs leading-5 text-mutedLight dark:text-mutedDark">Paid earnings from completed bookings will appear here.</Text>
          ) : null}
        </View>

        <View className="mb-5 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <Text className="mb-3 text-base font-bold text-textLight dark:text-textDark">Provider overview</Text>
          {[
            {
              label: "Provider rating",
              detail: "Member feedback",
              value: loading ? "--" : `${Number(rating.rating_avg || 0).toFixed(1)} (${rating.rating_count || 0})`,
              icon: "star.fill",
            },
            {
              label: "Requests awaiting response",
              detail: "Needs your attention",
              value: loading ? "--" : String(stats.requestedCount),
              icon: "hourglass",
            },
            {
              label: "All booking records",
              detail: "Across all visit statuses",
              value: loading ? "--" : String(bookings.length),
              icon: "calendar",
            },
          ].map((item, index, items) => (
            <View
              key={item.label}
              className={`flex-row items-center py-3 ${index < items.length - 1 ? "border-b border-surfaceBorderLight dark:border-surfaceBorderDark" : ""}`}
            >
              <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                <SymbolView name={item.icon} size={17} tintColor={accent} />
              </View>
              <View className="ml-3 min-w-0 flex-1">
                <Text className="text-sm font-semibold text-textLight dark:text-textDark">{item.label}</Text>
                <Text className="mt-0.5 text-xs text-mutedLight dark:text-mutedDark">{item.detail}</Text>
              </View>
              <View className="ml-2 min-w-[42px] items-center rounded-full border border-surfaceBorderLight bg-brown/10 px-2.5 py-1 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                <Text className="text-xs font-bold text-brown dark:text-orangeRed">{item.value}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
