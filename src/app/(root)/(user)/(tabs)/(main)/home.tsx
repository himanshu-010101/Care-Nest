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

export default function UserHomeScreen() {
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
        const { data: addrData } = await (supabase as any)
          .from("addresses")
          .select("address_line, landmark, city, state, pincode")
          .eq("user_id", user.id)
          .order("is_default", { ascending: false })
          .limit(1)
          .maybeSingle();

        const typedAddr = addrData as any;
        if (typedAddr && isMounted) {
          const parts = [
            typedAddr.address_line,
            typedAddr.landmark,
            typedAddr.city,
            typedAddr.state,
          ].filter(Boolean);
          if (parts.length > 0) {
            setAddress(parts.join(", "));
            return;
          }
        }

        const { data: profData } = await (supabase as any)
          .from("profiles")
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
        console.warn("Could not load user address:", e);
      }
    }
    fetchAddress();
    return () => {
      isMounted = false;
    };
  }, [user?.id, supabase]);

  const userName =
    user?.fullName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.firstName ||
    "CareNest Member";

  const userAddress =
    address ||
    (user?.unsafeMetadata?.city as string) ||
    "Add care delivery address";

  const categories = [
    { title: "Elderly Care", icon: "heart", count: "48 nearby" },
    { title: "Special Needs", icon: "sparkles", count: "32 nearby" },
    { title: "Companion", icon: "people", count: "65 nearby" },
    { title: "Nursing Care", icon: "medkit", count: "19 nearby" },
  ];

  const featuredFamilies = [
    {
      name: "The Sharma Care Network",
      rating: "4.9",
      reviews: 124,
      specialty: "Comprehensive Elderly & Memory Care",
      rate: "₹450/hr",
      distance: "1.8 miles away",
    },
    {
      name: "ComfortNest Caregivers",
      rating: "4.8",
      reviews: 89,
      specialty: "Physical Assistance & Daily Companion",
      rate: "₹350/hr",
      distance: "2.5 miles away",
    },
    {
      name: "Evergreen Family Haven",
      rating: "5.0",
      reviews: 47,
      specialty: "Post-Operative & Mobility Support",
      rate: "₹500/hr",
      distance: "3.1 miles away",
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
              router.push("/(root)/(user)/(tabs)/userProfile" as any)
            }
            className="h-10 w-10 rounded-full bg-brown/15 dark:bg-orangeRed/20 items-center justify-center border border-brown/20 dark:border-orangeRed/30"
          >
            <Ionicons
              name="person"
              size={18}
              color={isDark ? "#e08b65" : "#5C4033"}
            />
          </TouchableOpacity>
        </View>

        {/* User Name & Address */}
        <View className="mb-5">
          <Text className="text-2xl font-extrabold text-textLight dark:text-textDark tracking-tight">
            Hello, {userName} 👋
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
              {userAddress}
            </Text>
          </View>
        </View>

        {/* Search Shortcut Bar */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push("/(root)/(user)/(tabs)/(main)/search")}
          className="flex-row items-center bg-[#F3E2C8] dark:bg-[#162752] border-[1.5px] border-brown/30 dark:border-orangeRed/40 rounded-2xl px-4 py-3.5 mb-6 shadow-sm"
        >
          <Ionicons
            name="search"
            size={18}
            color={isDark ? "#e08b65" : "#5C4033"}
          />
          <Text className="text-[#8E939C] text-sm ml-3 flex-1 font-normal">
            Search caregiver families, services, skills...
          </Text>
        </TouchableOpacity>

        {/* Active Care Reminder Card */}
        <View className="bg-brown dark:bg-[#1C3268] border-[1.5px] border-brown/40 dark:border-orangeRed/60 rounded-3xl p-5 mb-6 shadow-xl">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center">
              <View className="h-2 w-2 rounded-full bg-green-400 mr-2" />
              <Text className="text-xs uppercase tracking-wider font-bold text-[#FDF6E9]/80">
                Next Scheduled Session
              </Text>
            </View>
            <Text className="text-xs font-semibold text-[#FDF6E9]/90 bg-white/20 dark:bg-orangeRed/25 px-2.5 py-1 rounded-full">
              Tomorrow, 10:00 AM
            </Text>
          </View>
          <Text className="text-xl font-bold text-[#FDF6E9] mb-1">
            Comfort Care Companion
          </Text>
          <Text className="text-sm text-[#FDF6E9]/80 mb-4">
            With Caregiver David M. • 3 hours
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(user)/(tabs)/(main)/bookings")}
            className="bg-[#FDF6E9] dark:bg-[#eb6b31] py-2.5 px-4 rounded-full self-start shadow-sm"
          >
            <Text className="text-xs font-bold text-brown dark:text-textDark">
              View Booking Details
            </Text>
          </TouchableOpacity>
        </View>

        {/* Care Categories */}
        <View className="mb-6">
          <Text className="text-lg font-bold text-textLight dark:text-textDark mb-3">
            Explore Care Services
          </Text>
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {categories.map((cat, idx) => (
              <TouchableOpacity
                key={idx}
                onPress={() => router.push("/(root)/(user)/(tabs)/(main)/search")}
                className="w-[48%] bg-[#F3E2C8] dark:bg-[#162752] p-4 rounded-2xl border-[1.5px] border-brown/25 dark:border-orangeRed/35 shadow-md"
              >
                <View className="h-10 w-10 rounded-xl bg-brown/15 dark:bg-orangeRed/25 items-center justify-center mb-2">
                  <Ionicons
                    name={cat.icon as any}
                    size={20}
                    color={isDark ? "#e08b65" : "#5C4033"}
                  />
                </View>
                <Text className="font-bold text-textLight dark:text-textDark text-sm">
                  {cat.title}
                </Text>
                <Text className="text-xs text-[#8E939C] mt-0.5">
                  {cat.count}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Top Care Families */}
        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-lg font-bold text-textLight dark:text-textDark">
              Recommended Care Families
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(root)/(user)/(tabs)/(main)/search")}
            >
              <Text className="text-xs font-semibold text-brown dark:text-orangeRed">
                See All
              </Text>
            </TouchableOpacity>
          </View>

          {featuredFamilies.map((fam, idx) => (
            <View
              key={idx}
              className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl p-4 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-3 shadow-md"
            >
              <View className="flex-row justify-between items-start mb-1">
                <Text className="font-bold text-base text-textLight dark:text-textDark flex-1">
                  {fam.name}
                </Text>
                <View className="flex-row items-center bg-amber-100/90 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/50 px-2 py-0.5 rounded-md">
                  <Text className="text-xs font-bold text-amber-600 dark:text-amber-400">
                    ★ {fam.rating}
                  </Text>
                  <Text className="text-[10px] text-[#8E939C] ml-1">
                    ({fam.reviews})
                  </Text>
                </View>
              </View>
              <Text className="text-xs text-[#8E939C] mb-3">
                {fam.specialty}
              </Text>
              <View className="flex-row items-center justify-between pt-2 border-t border-brown/20 dark:border-orangeRed/25">
                <Text className="text-xs font-semibold text-[#8E939C]">
                  {fam.distance}
                </Text>
                <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                  {fam.rate}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
