import { useClerk, useUser } from "@clerk/expo";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeInUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UserProfileScreen() {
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
      className="flex-1 bg-bgLight dark:bg-bgDark"
    >
      {/* Reanimated Animated.View for distinct smooth transition effect */}
      <Animated.View
        entering={FadeInUp.duration(350).springify()}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-5 pt-3 pb-12"
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-2xl font-bold text-textLight dark:text-textDark mb-4">
            My Profile
          </Text>

          {/* User Card */}
          <View className="bg-[#F3E2C8] dark:bg-[#162752] rounded-3xl p-5 border-[1.5px] border-brown/25 dark:border-orangeRed/35 mb-6 shadow-md items-center">
            <View className="h-20 w-20 rounded-full bg-brown/20 dark:bg-orangeRed/20 items-center justify-center mb-3 border-2 border-brown dark:border-orangeRed">
              <SymbolView name="person.fill" size={36} tintColor="#5C4033" />
            </View>
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              {user?.fullName || "CareNest Member"}
            </Text>
            <Text className="text-xs text-[#8E939C] mt-0.5">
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
              <Text className="text-xs font-bold uppercase tracking-wider text-[#8E939C] mb-2 px-1">
                {section.title}
              </Text>
              <View className="bg-[#F3E2C8] dark:bg-[#162752] rounded-2xl border-[1.5px] border-brown/25 dark:border-orangeRed/35 overflow-hidden shadow-md">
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
