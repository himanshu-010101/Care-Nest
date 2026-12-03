import { useState } from "react";
import { SymbolView } from "expo-symbols";
import {
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UserGroupScreen() {
  const [activeTab, setActiveTab] = useState<"joined" | "discover">("joined");

  const groups = [
    {
      id: "1",
      title: "Alzheimer's & Dementia Family Circle",
      members: "1.2k members",
      category: "Memory Care",
      lastPost: "Tips for evening calming routines without distress",
      isJoined: true,
    },
    {
      id: "2",
      title: "Elderly Independence & Nutrition Hub",
      members: "850 members",
      category: "Nutrition & Mobility",
      lastPost: "Easy balanced meal plans for low-appetite seniors",
      isJoined: true,
    },
    {
      id: "3",
      title: "Family Caregiver Wellness & Respite",
      members: "2.4k members",
      category: "Mental Health",
      lastPost: "Weekly virtual check-in this Thursday at 7 PM",
      isJoined: false,
    },
    {
      id: "4",
      title: "Post-Stroke Recovery Advocates",
      members: "610 members",
      category: "Rehabilitation",
      lastPost: "Speech and motor skill progress exercises at home",
      isJoined: false,
    },
  ];

  const displayedGroups =
    activeTab === "joined"
      ? groups.filter((g) => g.isJoined)
      : groups;

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-bgLight dark:bg-bgDark"
    >
      <View className="px-5 pt-3 pb-2">
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <Text className="text-2xl font-bold text-textLight dark:text-textDark">
              Care Circles & Groups
            </Text>
            <Text className="text-xs text-[#8E939C]">
              Connect with families sharing similar care journeys
            </Text>
          </View>
          <TouchableOpacity className="h-9 w-9 rounded-full bg-brown/15 dark:bg-orangeRed/20 items-center justify-center">
            <SymbolView name="plus" size={18} tintColor="#5C4033" />
          </TouchableOpacity>
        </View>

        {/* Tab Switcher */}
        <View className="flex-row bg-[#8E939C]/15 p-1 rounded-2xl mb-3">
          <TouchableOpacity
            onPress={() => setActiveTab("joined")}
            className={`flex-1 py-2 rounded-xl items-center ${
              activeTab === "joined"
                ? "bg-[#F3E2C8] dark:bg-[#162752] shadow-sm"
                : ""
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                activeTab === "joined"
                  ? "text-brown dark:text-orangeRed"
                  : "text-[#8E939C]"
              }`}
            >
              My Circles
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setActiveTab("discover")}
            className={`flex-1 py-2 rounded-xl items-center ${
              activeTab === "discover"
                ? "bg-[#F3E2C8] dark:bg-[#162752] shadow-sm"
                : ""
            }`}
          >
            <Text
              className={`text-xs font-bold ${
                activeTab === "discover"
                  ? "text-brown dark:text-orangeRed"
                  : "text-[#8E939C]"
              }`}
            >
              Discover All
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={displayedGroups}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-5 pt-2 pb-12"
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl p-4 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-3 shadow-md">
            <View className="flex-row justify-between items-start mb-2">
              <View className="flex-1 mr-2">
                <Text className="text-xs uppercase font-bold text-brown dark:text-orangeRed mb-0.5">
                  {item.category}
                </Text>
                <Text className="font-bold text-base text-textLight dark:text-textDark">
                  {item.title}
                </Text>
              </View>
              <Text className="text-xs text-[#8E939C]">{item.members}</Text>
            </View>

            <View className="bg-[#8E939C]/10 dark:bg-white/5 p-3 rounded-xl mb-3">
              <Text className="text-xs font-medium text-textLight dark:text-textDark" numberOfLines={2}>
                💬 {item.lastPost}
              </Text>
            </View>

            <View className="flex-row items-center justify-between">
              <Text className="text-[11px] text-[#8E939C]">
                Active discussion today
              </Text>
              <TouchableOpacity
                className={`py-1.5 px-4 rounded-full border ${
                  item.isJoined
                    ? "bg-transparent border-brown/30 dark:border-orangeRed/40"
                    : "bg-brown dark:bg-[#eb6b31] border-transparent"
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    item.isJoined
                      ? "text-brown dark:text-orangeRed"
                      : "text-[#FDF6E9]"
                  }`}
                >
                  {item.isJoined ? "Open Circle" : "Join Circle"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
