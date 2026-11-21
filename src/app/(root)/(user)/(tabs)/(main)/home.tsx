import { useUser } from "@clerk/expo";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UserHomeScreen() {
  const { user } = useUser();
  const router = useRouter();

  const firstName = user?.firstName || "there";

  const categories = [
    { title: "Elderly Care", icon: "heart.fill", count: "48 nearby" },
    { title: "Special Needs", icon: "hands.sparkles.fill", count: "32 nearby" },
    { title: "Companion", icon: "figure.2.arms.open", count: "65 nearby" },
    { title: "Nursing Care", icon: "cross.case.fill", count: "19 nearby" },
  ];

  const featuredFamilies = [
    {
      name: "The Sharma Care Network",
      rating: "4.9",
      reviews: 124,
      specialty: "Comprehensive Elderly & Memory Care",
      rate: "$28/hr",
      distance: "1.8 miles away",
    },
    {
      name: "ComfortNest Caregivers",
      rating: "4.8",
      reviews: 89,
      specialty: "Physical Assistance & Daily Companion",
      rate: "$25/hr",
      distance: "2.5 miles away",
    },
    {
      name: "Evergreen Family Haven",
      rating: "5.0",
      reviews: 47,
      specialty: "Post-Operative & Mobility Support",
      rate: "$32/hr",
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
        {/* Header Greeting */}
        <View className="flex-row items-center justify-between mb-5">
          <View>
            <Text className="text-sm font-medium text-[#8E939C]">
              Welcome back,
            </Text>
            <Text className="text-2xl font-bold text-textLight dark:text-textDark">
              Hello, {firstName} 👋
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(user)/(tabs)/profile")}
            className="h-11 w-11 rounded-full bg-brown/15 dark:bg-orangeRed/20 items-center justify-center border border-brown/20 dark:border-orangeRed/30"
          >
            <SymbolView name="person.fill" size={20} tintColor="#5C4033" />
          </TouchableOpacity>
        </View>

        {/* Search Shortcut Bar */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push("/(root)/(user)/(tabs)/(main)/search")}
          className="flex-row items-center bg-white dark:bg-[#0A1634] border border-[#8E939C]/25 rounded-2xl px-4 py-3.5 mb-6 shadow-sm"
        >
          <SymbolView
            name="magnifyingglass"
            size={18}
            tintColor="#8E939C"
          />
          <Text className="text-[#8E939C] text-sm ml-3 flex-1 font-normal">
            Search caregiver families, services, skills...
          </Text>
        </TouchableOpacity>

        {/* Active Care Reminder Card */}
        <View className="bg-brown dark:bg-[#102047] rounded-3xl p-5 mb-6 shadow-md">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center">
              <View className="h-2 w-2 rounded-full bg-green-400 mr-2" />
              <Text className="text-xs uppercase tracking-wider font-bold text-[#FDF6E9]/80">
                Next Scheduled Session
              </Text>
            </View>
            <Text className="text-xs font-semibold text-[#FDF6E9]/90 bg-white/15 px-2.5 py-1 rounded-full">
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
            className="bg-[#FDF6E9] dark:bg-orangeRed py-2.5 px-4 rounded-full self-start"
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
                className="w-[48%] bg-white dark:bg-[#0A1634] p-4 rounded-2xl border border-[#8E939C]/20 shadow-sm"
              >
                <View className="h-10 w-10 rounded-xl bg-brown/10 dark:bg-orangeRed/15 items-center justify-center mb-2">
                  <SymbolView name={cat.icon as any} size={20} tintColor="#5C4033" />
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
              className="bg-white dark:bg-[#0A1634] rounded-2xl p-4 border border-[#8E939C]/20 mb-3 shadow-sm"
            >
              <View className="flex-row justify-between items-start mb-1">
                <Text className="font-bold text-base text-textLight dark:text-textDark flex-1">
                  {fam.name}
                </Text>
                <View className="flex-row items-center bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md">
                  <Text className="text-xs font-bold text-amber-600">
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
              <View className="flex-row items-center justify-between pt-2 border-t border-[#8E939C]/15">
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
