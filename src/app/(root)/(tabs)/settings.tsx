import { useClerk } from "@clerk/expo";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const { signOut } = useClerk();

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-gray-50 px-6">
      <View className="items-center mb-8">
        <Text className="text-3xl font-bold text-gray-900 mb-2">Settings</Text>
        <Text className="text-base text-gray-600 text-center">
          Manage your account and preferences
        </Text>
      </View>

      <Pressable
        onPress={() => signOut()}
        className="rounded-xl bg-gray-200 px-6 py-3.5 active:bg-gray-300"
      >
        <Text className="font-semibold text-gray-800 text-base">Sign Out</Text>
      </Pressable>
    </SafeAreaView>
  );
}
