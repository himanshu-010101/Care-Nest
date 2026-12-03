import { useState } from "react";
import {
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function CareFamilyJobsScreen() {
  const [filter, setFilter] = useState<"available" | "active">("available");

  const jobs = [
    {
      id: "j1",
      family: "The Harrison Family",
      patient: "Eleanor (Age 82)",
      careType: "Companion & Memory Support",
      schedule: "Mon, Wed, Fri • 4 hrs/day",
      rate: "₹450/hr",
      location: "2.1 miles away",
      isActive: false,
    },
    {
      id: "j2",
      family: "David & Karen Wu",
      patient: "George (Age 76)",
      careType: "Post-Stroke Rehabilitation Care",
      schedule: "Tue & Thu • 3 hrs/day",
      rate: "₹550/hr",
      location: "3.5 miles away",
      isActive: false,
    },
    {
      id: "j3",
      family: "The Pendelton Family",
      patient: "Margaret Pendelton",
      careType: "Daily Living & Medication Aid",
      schedule: "Monday to Friday • 3 hrs/day",
      rate: "₹350/hr",
      location: "1.4 miles away",
      isActive: true,
    },
  ];

  const displayedJobs = jobs.filter((j) =>
    filter === "available" ? !j.isActive : j.isActive,
  );

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-bgLight dark:bg-bgDark"
    >
      <View className="px-5 pt-3 pb-2">
        <Text className="text-2xl font-bold text-textLight dark:text-textDark mb-1">
          Care Jobs & Requests
        </Text>
        <Text className="text-xs text-[#8E939C] mb-4">
          Manage your incoming care requests and ongoing client contracts
        </Text>

        {/* Tab Switcher */}
        <View className="flex-row bg-[#8E939C]/15 p-1 rounded-2xl mb-3">
          <TouchableOpacity
            onPress={() => setFilter("available")}
            className={`flex-1 py-2 rounded-xl items-center ${
              filter === "available"
                ? "bg-[#F3E2C8] dark:bg-[#162752] shadow-sm"
                : ""
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                filter === "available"
                  ? "text-brown dark:text-orangeRed"
                  : "text-[#8E939C]"
              }`}
            >
              Available Requests
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFilter("active")}
            className={`flex-1 py-2 rounded-xl items-center ${
              filter === "active"
                ? "bg-[#F3E2C8] dark:bg-[#162752] shadow-sm"
                : ""
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                filter === "active"
                  ? "text-brown dark:text-orangeRed"
                  : "text-[#8E939C]"
              }`}
            >
              Active Contracts
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={displayedJobs}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-5 pt-2 pb-12"
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl p-4 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-3 shadow-md">
            <View className="flex-row justify-between items-start mb-1.5">
              <View className="flex-1 mr-2">
                <Text className="font-bold text-base text-textLight dark:text-textDark">
                  {item.family}
                </Text>
                <Text className="text-xs font-medium text-brown dark:text-orangeRed">
                  Patient: {item.patient}
                </Text>
              </View>
              <Text className="font-bold text-base text-brown dark:text-orangeRed">
                {item.rate}
              </Text>
            </View>

            <View className="bg-[#8E939C]/10 dark:bg-white/5 p-3 rounded-xl mb-3">
              <Text className="text-xs font-semibold text-textLight dark:text-textDark mb-1">
                {item.careType}
              </Text>
              <Text className="text-xs text-[#8E939C]">
                📅 {item.schedule} • 📍 {item.location}
              </Text>
            </View>

            <View className="flex-row gap-2">
              <TouchableOpacity className="flex-1 py-2 rounded-full border border-brown/30 dark:border-orangeRed/30 items-center">
                <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                  {item.isActive ? "View Care Plan" : "Decline"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity className="flex-1 py-2 rounded-full bg-brown dark:bg-[#eb6b31] items-center">
                <Text className="text-xs font-bold text-[#FDF6E9]">
                  {item.isActive ? "Message Client" : "Accept Request"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
