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

export default function CareFamilyDashboardScreen() {
  const { user } = useUser();
  const router = useRouter();

  const familyName =
    user?.unsafeMetadata?.role === "careFamily" && user?.firstName
      ? `${user.firstName}'s Care Family`
      : user?.fullName || "Care Family Provider";

  const metrics = [
    { label: "Active Clients", value: "8", icon: "person.2.fill" },
    { label: "Weekly Hours", value: "32h", icon: "clock.fill" },
    { label: "This Month", value: "$2,840", icon: "dollarsign.circle.fill" },
    { label: "Provider Rating", value: "4.9 ★", icon: "star.fill" },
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
        {/* Header */}
        <View className="flex-row items-center justify-between mb-5">
          <View>
            <Text className="text-xs font-bold uppercase tracking-wider text-brown dark:text-orangeRed mb-0.5">
              Care Family Portal
            </Text>
            <Text className="text-2xl font-bold text-textLight dark:text-textDark">
              {familyName}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(careFamily)/(tabs)/profile")}
            className="h-11 w-11 rounded-full bg-brown/15 dark:bg-orangeRed/20 items-center justify-center border border-brown/20 dark:border-orangeRed/30"
          >
            <SymbolView name="building.2.fill" size={20} tintColor="#5C4033" />
          </TouchableOpacity>
        </View>

        {/* Metrics Grid */}
        <View className="flex-row flex-wrap justify-between gap-y-3 mb-6">
          {metrics.map((m, idx) => (
            <View
              key={idx}
              className="w-[48%] bg-white dark:bg-[#0A1634] p-4 rounded-2xl border border-[#8E939C]/20 shadow-sm"
            >
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-xs text-[#8E939C] font-medium">
                  {m.label}
                </Text>
                <SymbolView
                  name={m.icon as any}
                  size={16}
                  tintColor="#5C4033"
                />
              </View>
              <Text className="text-xl font-bold text-textLight dark:text-textDark">
                {m.value}
              </Text>
            </View>
          ))}
        </View>

        {/* Quick Action Banner */}
        <View className="bg-brown dark:bg-[#102047] rounded-3xl p-5 mb-6 shadow-md">
          <Text className="text-lg font-bold text-[#FDF6E9] mb-1">
            New Client Requests Available
          </Text>
          <Text className="text-xs text-[#FDF6E9]/80 mb-4 leading-relaxed">
            There are 4 new care inquiries in your area matching your certifications.
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(careFamily)/(tabs)/(main)/jobs")}
            className="bg-[#FDF6E9] dark:bg-orangeRed py-2.5 px-4 rounded-full self-start"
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
              className="bg-white dark:bg-[#0A1634] rounded-2xl p-4 border border-[#8E939C]/20 mb-3 shadow-sm"
            >
              <View className="flex-row justify-between items-start mb-1">
                <Text className="font-bold text-base text-textLight dark:text-textDark flex-1 mr-2">
                  {session.client}
                </Text>
                <View
                  className={`px-2.5 py-0.5 rounded-full ${
                    session.status === "In Progress"
                      ? "bg-blue-100 dark:bg-blue-950/60"
                      : "bg-amber-100 dark:bg-amber-950/60"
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

              <View className="flex-row items-center justify-between pt-2 border-t border-[#8E939C]/15">
                <View className="flex-row items-center">
                  <SymbolView name="clock.fill" size={12} tintColor="#8E939C" />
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
