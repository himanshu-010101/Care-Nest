import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useClerk, useUser } from "@clerk/expo";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { useRouter } from "expo-router";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import {
  Alert,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UserProfileScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(user)/(tabs)/(main)/home" },
      { path: "/(root)/(user)/(tabs)/(main)/search" },
      { path: "/(root)/(user)/(tabs)/(main)/group" },
      { path: "/(root)/(user)/(tabs)/(main)/bookings" },
      { path: "/(root)/(user)/(tabs)/userProfile" },
    ],
    "/(root)/(user)/(tabs)/userProfile",
  );
  const { user } = useUser();
  const { signOut } = useClerk();
  const router = useRouter();

  const handleSignOut = async () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/(auth)/(user)/userSignIn");
        },
      },
    ]);
  };

  const sections = [
    {
      title: "Care & Health",
      items: [
        { label: "Emergency Contacts", icon: "phone.fill" },
        { label: "Medical & Care Notes", icon: "doc.text.fill" },
        { label: "Preferred Caregivers", icon: "heart.fill" },
      ],
    },
    {
      title: "Account & Security",
      items: [
        { label: "Personal Information", icon: "person.text.rectangle.fill" },
        { label: "Two-Factor Authentication", icon: "lock.shield.fill" },
        { label: "Payment Methods", icon: "creditcard.fill" },
      ],
    },
    {
      title: "Support",
      items: [
        { label: "Help Center", icon: "questionmark.circle.fill" },
        { label: "Terms of Service", icon: "shield.lefthalf.filled" },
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
            My Profile
          </Text>

          {/* User Card */}
          <View className="bg-surfaceLight dark:bg-surfaceDark rounded-3xl p-5 border mb-6 shadow-md items-center border-surfaceBorderLight dark:border-surfaceBorderDark">
            <View className="h-20 w-20 rounded-full bg-brown/20 dark:bg-orangeRed/20 items-center justify-center mb-3 border-2 border-brown dark:border-orangeRed">
              <SymbolView name="person.fill" size={36} tintColor="#5C4033" />
            </View>
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              {user?.fullName || "CareNest Member"}
            </Text>
            <Text className="text-xs text-mutedLight dark:text-mutedDark mt-0.5">
              {user?.primaryEmailAddress?.emailAddress}
            </Text>
            <View className="bg-brown/10 dark:bg-orangeRed/15 px-3 py-1 rounded-full mt-3">
              <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                Individual User Account
              </Text>
            </View>
          </View>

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
    </SafeAreaView>
  );
}
