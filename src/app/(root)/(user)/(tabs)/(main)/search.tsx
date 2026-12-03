import { useState } from "react";
import { SymbolView } from "expo-symbols";
import {
  FlatList,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UserSearchScreen() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState("All");

  const filters = [
    "All",
    "Elderly Care",
    "Companion",
    "Special Needs",
    "Top Rated",
    "Under ₹400/hr",
  ];

  const results = [
    {
      id: "1",
      name: "The Sharma Care Network",
      rating: 4.9,
      reviews: 124,
      specialty: "Elderly & Dementia Care",
      rate: "₹450/hr",
      experience: "8 yrs exp",
      verified: true,
      availability: "Available Tomorrow",
    },
    {
      id: "2",
      name: "Sarah Jenkins, RN",
      rating: 5.0,
      reviews: 62,
      specialty: "Post-Surgical Nursing & Mobility",
      rate: "₹550/hr",
      experience: "12 yrs exp",
      verified: true,
      availability: "Available Today",
    },
    {
      id: "3",
      name: "ComfortNest Caregivers",
      rating: 4.8,
      reviews: 89,
      specialty: "Companion & Daily Assistance",
      rate: "₹350/hr",
      experience: "5 yrs exp",
      verified: true,
      availability: "Flexible schedule",
    },
    {
      id: "4",
      name: "Grace Haven Senior Aid",
      rating: 4.7,
      reviews: 43,
      specialty: "Alzheimer's & Memory Support",
      rate: "₹400/hr",
      experience: "7 yrs exp",
      verified: true,
      availability: "Available Weekends",
    },
  ];

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-bgLight dark:bg-bgDark"
    >
      <View className="px-5 pt-3 pb-2">
        <Text className="text-2xl font-bold text-textLight dark:text-textDark mb-3">
          Find Care Providers
        </Text>

        {/* Search Input */}
        <View className="flex-row items-center bg-[#F3E2C8] dark:bg-[#162752] border-[1.5px] border-brown/30 dark:border-orangeRed/40 rounded-2xl px-4 py-3 mb-3 shadow-sm">
          <SymbolView name="magnifyingglass" size={18} tintColor="#8E939C" />
          <TextInput
            placeholder="Search by name, specialty, location..."
            placeholderTextColor="#8E939C"
            value={searchQuery}
            onChangeText={setSearchQuery}
            className="flex-1 ml-3 text-textLight dark:text-textDark text-sm"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <SymbolView
                name="xmark.circle.fill"
                size={16}
                tintColor="#8E939C"
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="flex-row mb-2"
        >
          {filters.map((filter) => {
            const isSelected = selectedFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                onPress={() => setSelectedFilter(filter)}
                className={`py-2 px-3.5 rounded-full mr-2 border ${
                  isSelected
                    ? "bg-brown dark:bg-[#eb6b31] border-brown dark:border-[#eb6b31]"
                    : "bg-white dark:bg-[#0A1634] border-[#8E939C]/30"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isSelected
                      ? "text-[#FDF6E9]"
                      : "text-textLight dark:text-textDark"
                  }`}
                >
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Results List */}
      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-5 pt-2 pb-12"
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl p-4 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-3 shadow-md">
            <View className="flex-row justify-between items-start mb-1.5">
              <View className="flex-1 mr-2">
                <View className="flex-row items-center">
                  <Text className="font-bold text-base text-textLight dark:text-textDark mr-1.5">
                    {item.name}
                  </Text>
                  {item.verified && (
                    <SymbolView
                      name="checkmark.seal.fill"
                      size={14}
                      tintColor="#3b82f6"
                    />
                  )}
                </View>
                <Text className="text-xs text-[#8E939C] mt-0.5">
                  {item.specialty} • {item.experience}
                </Text>
              </View>

              <View className="items-end">
                <Text className="font-bold text-base text-brown dark:text-orangeRed">
                  {item.rate}
                </Text>
                <Text className="text-[11px] text-green-600 dark:text-green-400 font-medium">
                  {item.availability}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center justify-between pt-3 mt-2 border-t border-[#8E939C]/15">
              <View className="flex-row items-center">
                <Text className="text-xs font-bold text-amber-500 mr-1">★</Text>
                <Text className="text-xs font-bold text-textLight dark:text-textDark">
                  {item.rating}
                </Text>
                <Text className="text-xs text-[#8E939C] ml-1">
                  ({item.reviews} reviews)
                </Text>
              </View>

              <TouchableOpacity className="bg-brown/10 dark:bg-orangeRed/15 py-1.5 px-4 rounded-full border border-brown/20 dark:border-orangeRed/30">
                <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                  Book Care
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
