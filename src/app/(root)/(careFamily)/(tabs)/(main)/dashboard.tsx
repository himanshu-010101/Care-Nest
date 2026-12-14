import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { useUser } from "@clerk/expo";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  Image,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function CareFamilyDashboardScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/(main)/dashboard",
  );
  const { user } = useUser();
  const supabase = useSupabase();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  const appNameSource = isDark
    ? require("@/assets/images/appNameLight.png")
    : require("@/assets/images/appNameDark.png");

  const [address, setAddress] = useState<string>("");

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

  const familyName =
    user?.unsafeMetadata?.role === "careFamily" && user?.firstName
      ? `${user.firstName}'s Care Family`
      : user?.fullName || "Care Family Provider";

  const agencyAddress =
    address ||
    (user?.unsafeMetadata?.city as string) ||
    "Dispatch Office Base";

  const metrics = [
    { label: "Active Clients", value: "8", icon: "people" },
    { label: "Weekly Hours", value: "32h", icon: "time" },
    { label: "This Month", value: "₹45,800", icon: "cash" },
    { label: "Provider Rating", value: "4.9 ★", icon: "star" },
  ];

  const todaySessions = [
    {
      id: "s1",
      client: "Arthur & Margaret Pendelton",
      service: "Daily Living & Medication Support",
      time: "9:00 AM - 12:00 PM",
      status: "In Progress",
      address: "244 Maple Ave",
    },
    {
      id: "s2",
      client: "Robert Chen",
      service: "Physical Mobility & Walking Routine",
      time: "2:00 PM - 4:30 PM",
      status: "Upcoming",
      address: "118 Birch Lane",
    },
  ];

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
            className="h-10 w-10 rounded-full bg-white/15 items-center justify-center border border-white/40"
          >
            <Ionicons
              name="business"
              size={18}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => router.push("/(root)/(careFamily)/(tabs)/(main)/groups")}
          accessibilityRole="button"
          accessibilityLabel="Open CareFamily groups and chats"
          className="mb-5 flex-row items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark"
        >
          <Ionicons name="chatbubbles-outline" size={24} color={isDark ? "#e08b65" : "#5C4033"} />
          <View className="ml-3 flex-1">
            <Text className="text-base font-bold text-textLight dark:text-textDark">CareFamily Groups & Chats</Text>
            <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">Open chats with your care clients</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#8E939C" />
        </TouchableOpacity>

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

        {/* Metrics Grid */}
        <View className="flex-row flex-wrap justify-between gap-y-3 mb-6">
          {metrics.map((m, idx) => (
            <View
              key={idx}
              className="w-[48%] bg-surfaceLight dark:bg-surfaceDark p-4 rounded-2xl border shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark"
            >
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs text-mutedLight dark:text-mutedDark font-medium">
                  {m.label}
                </Text>
                <Ionicons
                  name={m.icon as any}
                  size={16}
                  color={isDark ? "#e08b65" : "#5C4033"}
                />
              </View>
              <Text className="text-xl font-bold text-textLight dark:text-textDark">
                {m.value}
              </Text>
            </View>
          ))}
        </View>

        {/* Quick Action Banner */}
        <View className="mb-6 rounded-3xl border border-surfaceBorderLight bg-brown/90 p-5 shadow-xl dark:border-surfaceBorderDark dark:bg-navy/90">
          <Text className="text-lg font-bold text-white mb-1">
            New Client Requests Available
          </Text>
          <Text className="text-xs text-white/80 mb-4 leading-relaxed">
            There are 4 new care inquiries in your area matching your certifications.
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(careFamily)/(tabs)/(main)/jobs")}
            className="bg-[#FDF6E9] dark:bg-actionDark py-2.5 px-4 rounded-full self-start shadow-sm"
          >
            <Text className="text-xs font-bold text-brown dark:text-textDark">
              Review Open Requests
            </Text>
          </TouchableOpacity>
        </View>

        {/* Today's Schedule */}
        <View className="mb-6">
          <View className="mb-3 flex-row items-center justify-between rounded-xl border border-surfaceBorderLight bg-surfaceLight px-3 py-2 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-lg font-bold text-textLight dark:text-textDark">
              {"Today's Care Schedule"}
            </Text>
            <Text className="text-xs font-semibold text-mutedLight dark:text-mutedDark">
              2 sessions
            </Text>
          </View>

          {todaySessions.map((session) => (
            <View
              key={session.id}
              className="bg-surfaceLight dark:bg-surfaceDark rounded-2xl p-4 border mb-3 shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark"
            >
              <View className="flex-row justify-between items-start mb-1">
                <Text className="font-bold text-base text-textLight dark:text-textDark flex-1 mr-2">
                  {session.client}
                </Text>
                <View
                  className={`px-2.5 py-0.5 rounded-full border ${
                    session.status === "In Progress"
                      ? "bg-blue-100 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700/50"
                      : "bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700/50"
                  }`}
                >
                  <Text
                    className={`text-[10px] font-bold ${
                      session.status === "In Progress"
                        ? "text-blue-700 dark:text-blue-300"
                        : "text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {session.status}
                  </Text>
                </View>
              </View>

              <Text className="text-xs text-mutedLight dark:text-mutedDark mb-2">
                {session.service}
              </Text>

              <View className="flex-row items-center justify-between pt-2 border-t border-brown/20 dark:border-orangeRed/25">
                <View className="flex-row items-center">
                  <Ionicons name="time" size={12} color="#8E939C" />
                  <Text className="text-xs font-medium text-mutedLight dark:text-mutedDark ml-1.5">
                    {session.time}
                  </Text>
                </View>
                <Text className="text-xs text-mutedLight dark:text-mutedDark">
                  {session.address}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
