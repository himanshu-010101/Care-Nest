import { useSupabase } from "@/hooks/useSupabase";
import { useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function CareFamilyDashboardScreen() {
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
        const { data: profData } = await (supabase as any)
          .from("caretaker_profiles")
          .select("address_line, city, state")
          .eq("id", user.id)
          .maybeSingle();

        const typedProf = profData as any;
        if (typedProf && isMounted) {
          const parts = [typedProf.address_line, typedProf.city, typedProf.state].filter(Boolean);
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
      className="flex-1 bg-bgLight dark:bg-bgDark"
    >
      <ScrollView
        contentContainerClassName="px-5 pt-4 pb-12"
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
            className="h-10 w-10 rounded-full bg-brown/15 dark:bg-orangeRed/20 items-center justify-center border border-brown/20 dark:border-orangeRed/30"
          >
            <Ionicons
              name="business"
              size={18}
              color={isDark ? "#e08b65" : "#5C4033"}
            />
          </TouchableOpacity>
        </View>

        {/* Agency Provider Name & Address */}
        <View className="mb-5">
          <Text className="text-2xl font-extrabold text-textLight dark:text-textDark tracking-tight">
            {familyName}
          </Text>
          <View className="flex-row items-center mt-1">
            <Ionicons
              name="location-sharp"
              size={15}
              color={isDark ? "#e08b65" : "#5C4033"}
            />
            <Text
              className="text-xs font-semibold text-[#8E939C] ml-1 flex-1"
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
              className="w-[48%] bg-[#F3E2C8] dark:bg-[#162752] p-4 rounded-2xl border-[1.5px] border-brown/25 dark:border-orangeRed/35 shadow-md"
            >
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs text-[#8E939C] font-medium">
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
        <View className="bg-brown dark:bg-[#1C3268] border-[1.5px] border-brown/40 dark:border-orangeRed/60 rounded-3xl p-5 mb-6 shadow-xl">
          <Text className="text-lg font-bold text-[#FDF6E9] mb-1">
            New Client Requests Available
          </Text>
          <Text className="text-xs text-[#FDF6E9]/80 mb-4 leading-relaxed">
            There are 4 new care inquiries in your area matching your certifications.
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(careFamily)/(tabs)/(main)/jobs")}
            className="bg-[#FDF6E9] dark:bg-[#eb6b31] py-2.5 px-4 rounded-full self-start shadow-sm"
          >
            <Text className="text-xs font-bold text-brown dark:text-textDark">
              Review Open Requests
            </Text>
          </TouchableOpacity>
        </View>

        {/* Today's Schedule */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-lg font-bold text-textLight dark:text-textDark">
              {"Today's Care Schedule"}
            </Text>
            <Text className="text-xs font-semibold text-[#8E939C]">
              2 sessions
            </Text>
          </View>

          {todaySessions.map((session) => (
            <View
              key={session.id}
              className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl p-4 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-3 shadow-md"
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

              <Text className="text-xs text-[#8E939C] mb-2">
                {session.service}
              </Text>

              <View className="flex-row items-center justify-between pt-2 border-t border-brown/20 dark:border-orangeRed/25">
                <View className="flex-row items-center">
                  <Ionicons name="time" size={12} color="#8E939C" />
                  <Text className="text-xs font-medium text-[#8E939C] ml-1.5">
                    {session.time}
                  </Text>
                </View>
                <Text className="text-xs text-[#8E939C]">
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
