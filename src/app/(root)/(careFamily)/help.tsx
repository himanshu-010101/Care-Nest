import { GradientBackdrop } from "@/components/GradientBackdrop";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { Alert, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const FAQS = [
  { question: "How do I respond to a care request?", answer: "Open Jobs to review incoming requests. Open a request card for the visit details, then accept or decline it." },
  { question: "What if the requested time conflicts with another visit?", answer: "Review the service date and time before accepting. Decline the request if you are unavailable, or contact the requester through the request chat." },
  { question: "Where can I manage services and rates?", answer: "Open CareFamily Profile and choose Manage Services & Pricing to review your offered services and rates." },
  { question: "How do I control whether users can find me?", answer: "Use the Available for new requests switch on your profile. Turning it off hides you from new search results." },
  { question: "Can I message in completed service chats?", answer: "Completed service chats remain available to read, but messaging is disabled after the service is complete." },
  { question: "Where can I check my profile verification?", answer: "Open CareFamily Profile, then Certifications & Verification to see the saved verification state and any uploaded document links." },
];

const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();

export default function CareFamilyHelpScreen() {
  const contactSupport = () => {
    if (!supportEmail) {
      Alert.alert("Support email unavailable", "Support email is not configured in this app build.");
      return;
    }
    void Linking.openURL(`mailto:${supportEmail}?subject=CareNest%20CareFamily%20support`).catch(() => {
      Alert.alert("Could not open email", "Please contact support from your device's email app.");
    });
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
      <ScrollView contentContainerClassName="px-5 pb-12" showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" className="flex-row items-center py-4">
          <SymbolView name="chevron.left" size={14} tintColor="#fff" />
          <Text className="ml-2 font-semibold text-white">Back to profile</Text>
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-white">CareFamily Help & Support</Text>
        <Text className="mb-5 mt-1 text-sm text-white/80">Guidance for managing requests, visits, and your provider profile.</Text>
        <View className="mb-5 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <Text className="mb-2 text-base font-bold text-textLight dark:text-textDark">Quick links</Text>
          {[
            { label: "Open Jobs", icon: "briefcase.fill", route: "/(root)/(careFamily)/(tabs)/(main)/jobs" as const },
            { label: "Open care groups", icon: "person.3.fill", route: "/(root)/(careFamily)/(tabs)/(main)/groups" as const },
            { label: "CareFamily Profile", icon: "person.crop.circle", route: "/(root)/(careFamily)/(tabs)/careProfile" as const },
          ].map((item) => (
            <TouchableOpacity key={item.label} onPress={() => router.push(item.route)} accessibilityRole="button" className="flex-row items-center border-t border-surfaceBorderLight py-3 dark:border-surfaceBorderDark">
              <SymbolView name={item.icon} size={16} tintColor="#A24B2A" />
              <Text className="ml-3 flex-1 text-sm font-semibold text-textLight dark:text-textDark">{item.label}</Text>
              <SymbolView name="chevron.right" size={13} tintColor="#8E939C" />
            </TouchableOpacity>
          ))}
        </View>
        <Text className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-white">Frequently asked questions</Text>
        {FAQS.map((faq) => (
          <View key={faq.question} className="mb-3 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-sm font-bold text-textLight dark:text-textDark">{faq.question}</Text>
            <Text className="mt-2 text-sm leading-5 text-mutedLight dark:text-mutedDark">{faq.answer}</Text>
          </View>
        ))}
        <TouchableOpacity onPress={contactSupport} accessibilityRole="button" className="mt-2 flex-row items-center justify-center rounded-2xl border border-surfaceBorderLight bg-brown py-3.5 dark:border-surfaceBorderDark dark:bg-actionDark">
          <SymbolView name="envelope.fill" size={16} tintColor="#fff" />
          <Text className="ml-2 font-bold text-white">Email CareNest support</Text>
        </TouchableOpacity>
        {!supportEmail ? <Text className="mt-2 text-center text-xs text-white/75">Support contact is not configured in this build.</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
