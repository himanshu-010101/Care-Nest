import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { useUser } from "@clerk/expo";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function JoinCircleOnboardingScreen() {
  const { user } = useUser();
  const supabase = useSupabase();
  const router = useRouter();
  const [name, setName] = useState(user?.fullName || "");
  const [phone, setPhone] = useState(user?.primaryPhoneNumber?.phoneNumber || "");
  const [code, setCode] = useState("");
  const [role, setRole] = useState<"family" | "friend">("family");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const join = async () => {
    if (!user) return;
    if (name.trim().length < 2 || phone.trim().length < 7 || !code.trim()) {
      Alert.alert("Complete your details", "Enter your name, mobile number, and the care circle code.");
      return;
    }
    setIsSubmitting(true);
    try {
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: user.id,
        role: "family",
        full_name: name.trim(),
        phone: phone.trim(),
        email: user.primaryEmailAddress?.emailAddress || null,
        avatar_url: user.imageUrl || null,
        onboarding_done: true,
      }, { onConflict: "id" });
      if (profileError) throw profileError;
      const { error: joinError } = await supabase.rpc("join_private_care_circle", {
        p_code: code.trim(),
        p_role: role,
      });
      if (joinError) throw joinError;
      await user.update({
        unsafeMetadata: { ...user.unsafeMetadata, role: "user", onboarding_done: true },
      });
      router.replace({ pathname: "/(root)/(user)/(tabs)/(main)/group", params: { page: "friends" } });
    } catch (error) {
      Alert.alert("Could not join circle", error instanceof Error ? error.message : "Please check the code and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-transparent">
      <GradientBackdrop />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1">
        <ScrollView contentContainerClassName="mx-4 my-5 flex-grow rounded-3xl border border-surfaceBorderLight bg-surfaceLight px-5 py-6 dark:border-surfaceBorderDark dark:bg-surfaceDark" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <Text className="text-3xl font-bold text-textLight dark:text-textDark">Join their care circle</Text>
          <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">Create your CareNest profile and join a parent’s, relative’s, or friend’s care group. You can see its members and visits together.</Text>
          <Text className="mt-8 mb-2 text-xs font-bold text-textLight dark:text-textDark">Your name</Text>
          <TextInput value={name} onChangeText={setName} autoCapitalize="words" placeholder="Full name" placeholderTextColor="#8E939C" className="rounded-2xl border border-brown/30 px-4 py-3 text-base text-textLight dark:text-textDark" />
          <Text className="mt-5 mb-2 text-xs font-bold text-textLight dark:text-textDark">Mobile number</Text>
          <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Mobile number" placeholderTextColor="#8E939C" className="rounded-2xl border border-brown/30 px-4 py-3 text-base text-textLight dark:text-textDark" />
          <Text className="mt-5 mb-2 text-xs font-bold text-textLight dark:text-textDark">Care circle code</Text>
          <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={32} placeholder="Code from the organizer" placeholderTextColor="#8E939C" className="rounded-2xl border border-brown/30 px-4 py-3 text-base text-textLight dark:text-textDark" />
          <Text className="mt-5 mb-2 text-xs font-bold text-textLight dark:text-textDark">Your relationship</Text>
          <View className="flex-row gap-2">
            {(["family", "friend"] as const).map((value) => (
              <TouchableOpacity key={value} onPress={() => setRole(value)} className={`flex-1 items-center rounded-xl border py-3 ${role === value ? "border-brown bg-brown/10 dark:border-orangeRed" : "border-[#8E939C]/30"}`}>
                <Text className="font-semibold capitalize text-textLight dark:text-textDark">{value}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity onPress={() => void join()} disabled={isSubmitting} className="mt-8 w-2/3 self-center items-center rounded-2xl border border-surfaceBorderLight bg-brown py-4 dark:border-surfaceBorderDark dark:bg-actionDark">
            {isSubmitting ? <ActivityIndicator color="#FDF6E9" /> : <Text className="font-bold text-white">Join care circle</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.back()} className="mt-4 items-center py-2">
            <Text className="font-semibold text-brown dark:text-orangeRed">Set up my own elder profile</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
