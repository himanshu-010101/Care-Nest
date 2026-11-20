import { useClerk, useUser } from "@clerk/expo";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function HomeIndex() {
  const { user } = useUser();
  const { signOut } = useClerk();

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-gray-50 px-6">
      <View className="items-center mb-8">
        <Text className="text-3xl font-bold text-gray-900 mb-2">CareNest Home</Text>
        <Text className="text-base text-gray-600 text-center">
          {user?.primaryEmailAddress?.emailAddress
            ? `Logged in as ${user.primaryEmailAddress.emailAddress}`
            : "Welcome to CareNest!"}
        </Text>
      </View>

      <Pressable
        onPress={() => signOut()}
        className="rounded-xl bg-red-500 px-6 py-3.5 active:bg-red-600 shadow-sm"
      >
        <Text className="font-semibold text-white text-base">Sign Out</Text>
      </Pressable>
    </SafeAreaView>
  );
}
