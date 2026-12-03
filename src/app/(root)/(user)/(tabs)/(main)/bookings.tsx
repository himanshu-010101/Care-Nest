import { useState } from "react";
import { SymbolView } from "expo-symbols";
import {
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UserBookingsScreen() {
  const [filter, setFilter] = useState<"upcoming" | "past">("upcoming");

  const bookings = [
    {
      id: "b1",
      provider: "The Sharma Care Network",
      caregiver: "Asha Sharma",
      service: "Daily Medication & Companion Care",
      date: "Nov 22, 2026",
      time: "10:00 AM - 1:00 PM",
      status: "Confirmed",
      isPast: false,
    },
    {
      id: "b2",
      provider: "ComfortNest Caregivers",
      caregiver: "Marcus Vance",
      service: "Mobility Exercise & Walking Support",
      date: "Nov 25, 2026",
      time: "2:00 PM - 5:00 PM",
      status: "Confirmed",
      isPast: false,
    },
    {
      id: "b3",
      provider: "Sarah Jenkins, RN",
      caregiver: "Sarah Jenkins",
      service: "Wound Dressing & Vitals Check",
      date: "Nov 14, 2026",
      time: "9:00 AM - 11:00 AM",
      status: "Completed",
      isPast: true,
    },
  ];

  const displayedBookings = bookings.filter((b) =>
    filter === "upcoming" ? !b.isPast : b.isPast,
  );

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-bgLight dark:bg-bgDark"
    >
      <View className="px-5 pt-3 pb-2">
        <Text className="text-2xl font-bold text-textLight dark:text-textDark mb-1">
          My Care Bookings
        </Text>
        <Text className="text-xs text-[#8E939C] mb-4">
          Track upcoming visits and review previous care appointments
        </Text>

        {/* Tab Toggle */}
        <View className="flex-row bg-[#8E939C]/15 p-1 rounded-2xl mb-3">
          <TouchableOpacity
            onPress={() => setFilter("upcoming")}
            className={`flex-1 py-2 rounded-xl items-center ${
              filter === "upcoming"
                ? "bg-white dark:bg-[#0A1634] shadow-sm"
                : ""
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                filter === "upcoming"
                  ? "text-brown dark:text-orangeRed"
                  : "text-[#8E939C]"
              }`}
            >
              Upcoming
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFilter("past")}
            className={`flex-1 py-2 rounded-xl items-center ${
              filter === "past"
                ? "bg-white dark:bg-[#0A1634] shadow-sm"
                : ""
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                filter === "past"
                  ? "text-brown dark:text-orangeRed"
                  : "text-[#8E939C]"
              }`}
            >
              Past Visits
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={displayedBookings}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-5 pt-2 pb-12"
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View className="items-center py-16">
            <SymbolView name="calendar.badge.clock" size={48} tintColor="#8E939C" />
            <Text className="font-bold text-base text-textLight dark:text-textDark mt-3">
              No bookings found
            </Text>
            <Text className="text-xs text-[#8E939C] text-center mt-1 px-8">
              You do not have any {filter} appointments right now.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl p-4 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-3 shadow-md">
            <View className="flex-row justify-between items-start mb-2">
              <View className="flex-1 mr-2">
                <Text className="font-bold text-base text-textLight dark:text-textDark">
                  {item.provider}
                </Text>
                <Text className="text-xs text-[#8E939C]">
                  Caregiver: {item.caregiver}
                </Text>
              </View>
              <View
                className={`px-2.5 py-1 rounded-full ${
                  item.status === "Confirmed"
                    ? "bg-green-100 dark:bg-green-950/60"
                    : "bg-gray-100 dark:bg-gray-800"
                }`}
              >
                <Text
                  className={`text-[10px] font-bold ${
                    item.status === "Confirmed"
                      ? "text-green-700 dark:text-green-300"
                      : "text-gray-600 dark:text-gray-300"
                  }`}
                >
                  {item.status}
                </Text>
              </View>
            </View>

            <View className="bg-[#8E939C]/10 dark:bg-white/5 p-3 rounded-xl mb-3">
              <Text className="text-xs font-semibold text-textLight dark:text-textDark mb-1">
                {item.service}
              </Text>
              <View className="flex-row items-center">
                <SymbolView name="clock.fill" size={12} tintColor="#8E939C" />
                <Text className="text-xs text-[#8E939C] ml-1.5 font-medium">
                  {item.date} • {item.time}
                </Text>
              </View>
            </View>

            <View className="flex-row gap-2">
              <TouchableOpacity className="flex-1 py-2.5 rounded-full border border-brown/30 dark:border-orangeRed/30 items-center">
                <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                  {item.isPast ? "Book Again" : "Reschedule"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity className="flex-1 py-2.5 rounded-full bg-brown dark:bg-[#eb6b31] items-center">
                <Text className="text-xs font-bold text-[#FDF6E9]">
                  {item.isPast ? "Review Care" : "Contact Caregiver"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
