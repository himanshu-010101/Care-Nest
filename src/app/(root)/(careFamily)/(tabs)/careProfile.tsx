import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ManageServicesPricing } from "@/components/ManageServicesPricing";
import { useClerk, useUser } from "@clerk/expo";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { useRouter } from "expo-router";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { Alert, Platform, ScrollView, Text, TouchableOpacity, View } from "react-native";
import Animated, { FadeInUp } from "react-native-reanimated";
import { useEffect, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";

export default function CareFamilyProfileScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/careProfile",
  );
  const { user } = useUser();
  const supabase = useSupabase();
  const { signOut } = useClerk();
  const router = useRouter();
  const [isAvailable, setIsAvailable] = useState(false);
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false);
  const [manageServicesVisible, setManageServicesVisible] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from("caretaker_profiles")
      .select("is_online")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (typeof data?.is_online === "boolean")
          setIsAvailable(data.is_online);
      });
  }, [supabase, user?.id]);

  const toggleAvailability = async () => {
    if (!user?.id || isUpdatingAvailability) return;
    const nextValue = !isAvailable;
    setIsUpdatingAvailability(true);
    const { error } = await supabase
      .from("caretaker_profiles")
      .update({ is_online: nextValue })
      .eq("id", user.id);
    setIsUpdatingAvailability(false);
    if (error) {
      Alert.alert("Could not update availability", error.message);
      return;
    }
    setIsAvailable(nextValue);
  };

  const handleSignOut = async () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/(auth)/(careFamily)/careFamilySignIn");
        },
      },
    ]);
  };

  const sections = [
    {
      title: "Care Provider Details",
      items: [
        { label: "Agency & Business Profile", icon: "building.2.fill" },
        { label: "Staff & Team Members", icon: "person.3.fill" },
        {
          label: "Certifications & State Licenses",
          icon: "checkmark.seal.fill",
        },
      ],
    },
    {
      title: "Rates & Services",
      items: [
        { label: "Service Catalog & Pricing", icon: "tag.fill" },
        { label: "Direct Deposit & Payout Settings", icon: "banknote.fill" },
        { label: "Coverage Zone & Radius", icon: "mappin.and.ellipse" },
      ],
    },
    {
      title: "Account & Compliance",
      items: [
        { label: "Two-Factor Authentication", icon: "lock.shield.fill" },
        { label: "Caregiver Insurance & Bond", icon: "shield.fill" },
        { label: "CareNest Partner Support", icon: "headphones" },
      ],
    },
  ];

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabSwipe.panHandlers}
    >
      <GradientBackdrop />
      {/* Reanimated Animated.View for distinct smooth transition effect */}
      <Animated.View
        entering={FadeInUp.duration(350).springify()}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-5 pt-3 pb-12"
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-2xl font-bold text-white mb-4">
            Care Family Profile
          </Text>

          {/* Agency Card */}
          <View className="bg-surfaceLight dark:bg-surfaceDark rounded-3xl p-5 border mb-6 shadow-md items-center border-surfaceBorderLight dark:border-surfaceBorderDark">
            <View className="h-20 w-20 rounded-full bg-brown/20 dark:bg-orangeRed/20 items-center justify-center mb-3 border-2 border-brown dark:border-orangeRed">
              <SymbolView
                name="building.2.crop.circle.fill"
                size={38}
                tintColor="#5C4033"
              />
            </View>
            <View className="flex-row items-center mb-0.5">
              <Text className="text-xl font-bold text-textLight dark:text-textDark mr-1">
                {user?.fullName || "Care Family Network"}
              </Text>
              <SymbolView
                name="checkmark.seal.fill"
                size={16}
                tintColor="#3b82f6"
              />
            </View>
            <Text className="text-xs text-mutedLight dark:text-mutedDark">
              {user?.primaryEmailAddress?.emailAddress}
            </Text>
            <View className="bg-brown/10 dark:bg-orangeRed/15 px-3 py-1 rounded-full mt-3">
              <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                Verified Care Family Partner
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={toggleAvailability}
            disabled={isUpdatingAvailability}
            className="flex-row items-center justify-between bg-surfaceLight dark:bg-surfaceDark rounded-2xl p-4 border mb-6 border-surfaceBorderLight dark:border-surfaceBorderDark"
          >
            <View className="flex-1 mr-4">
              <Text className="font-bold text-textLight dark:text-textDark">
                Available for new requests
              </Text>
              <Text className="text-xs text-mutedLight dark:text-mutedDark mt-1">
                {isAvailable
                  ? "Users can find and book you nearby."
                  : "You are hidden from new search results."}
              </Text>
            </View>
            <View
              className={`w-14 h-8 rounded-full p-1 ${isAvailable ? "bg-green-500" : "bg-[#8E939C]/40"}`}
            >
              <View
                className={`h-6 w-6 rounded-full bg-white ${isAvailable ? "ml-6" : "ml-0"}`}
              />
            </View>
          </TouchableOpacity>

          {/* Settings Sections */}
          {sections.map((section, sIdx) => (
            <View key={sIdx} className="mb-5">
              <Text className="text-xs font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark mb-2 px-1">
                {section.title}
              </Text>
              <View className="bg-surfaceLight dark:bg-surfaceDark rounded-2xl border overflow-hidden shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark">
                {section.items.map((item, iIdx) => (
                  <TouchableOpacity
                    key={iIdx}
                    onPress={item.label === "Service Catalog & Pricing" ? () => setManageServicesVisible(true) : undefined}
                    className={`flex-row items-center justify-between p-4 ${
                      iIdx !== section.items.length - 1
                        ? "border-b border-brown/15 dark:border-orangeRed/20"
                        : ""
                    }`}
                  >
                    <View className="flex-row items-center">
                      <SymbolView
                        name={item.icon as any}
                        size={18}
                        tintColor="#5C4033"
                      />
                      <Text className="text-sm font-semibold text-textLight dark:text-textDark ml-3">
                        {item.label}
                      </Text>
                    </View>
                    <SymbolView
                      name="chevron.right"
                      size={14}
                      tintColor="#8E939C"
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}

          {/* Sign Out Button */}
          <TouchableOpacity
            onPress={handleSignOut}
            className="w-full bg-red-500/10 dark:bg-red-950/30 border border-red-500/30 py-3.5 rounded-full items-center justify-center mt-2 mb-6"
          >
            <Text className="text-red-600 dark:text-red-400 font-bold text-sm">
              Sign Out
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </Animated.View>
      {user?.id && <ManageServicesPricing caretakerId={user.id} visible={manageServicesVisible} onClose={() => setManageServicesVisible(false)} onSaved={() => {}} />}
    </SafeAreaView>
  );
}
