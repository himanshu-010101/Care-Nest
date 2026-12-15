import { GradientBackdrop } from "@/components/GradientBackdrop";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const FAQS = [
  {
    question: "How do I book a CareFamily member?",
    answer:
      "Search for a service or member, open their profile, choose one or more services, and review your visit on Checkout. Sending the request does not confirm the visit; the member must accept it.",
  },
  {
    question: "Where can I see my visit status?",
    answer:
      "Open My Bookings to see upcoming requests and visits. Completed and cancelled visits appear under Past Visits.",
  },
  {
    question: "How do care chats work?",
    answer:
      "Use the Groups tab to open your care circle and CareFamily chats. A service chat is available when a care visit is arranged.",
  },
  {
    question: "Can I change my profile or emergency contact?",
    answer:
      "Open My Profile and choose Personal information or Emergency contact. Tap the plus badge on your avatar to manage your photo.",
  },
  {
    question: "Is the Checkout amount final?",
    answer:
      "Checkout shows an estimate based on the selected services and visit time. Add-ons need member confirmation. Extra time and delay charges, if any, are calculated after the visit.",
  },
];

const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();

export default function HelpScreen() {
  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
      <ScrollView contentContainerClassName="px-5 pb-12">
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          className="flex-row items-center py-4"
        >
          <SymbolView name="chevron.left" size={14} tintColor="#fff" />
          <Text className="ml-2 font-semibold text-white">Back to profile</Text>
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-white">Help & FAQs</Text>
        <Text className="mb-5 mt-1 text-sm text-white/80">
          Find answers and get to the right part of CareNest.
        </Text>
        <View className="rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <Text className="mb-2 text-base font-bold text-textLight dark:text-textDark">
            Quick actions
          </Text>
          {[
            {
              label: "Find care",
              icon: "magnifyingglass",
              route: "/(root)/(user)/(tabs)/(main)/search" as const,
            },
            {
              label: "View bookings",
              icon: "calendar.badge.clock",
              route: "/(root)/(user)/(tabs)/(main)/bookings" as const,
            },
            {
              label: "Open care chats",
              icon: "person.3.fill",
              route: "/(root)/(user)/(tabs)/(main)/group" as const,
            },
          ].map((action) => (
            <TouchableOpacity
              key={action.label}
              onPress={() => router.push(action.route)}
              accessibilityRole="button"
              className="flex-row items-center border-t border-surfaceBorderLight py-3 dark:border-surfaceBorderDark"
            >
              <SymbolView name={action.icon} size={16} tintColor="#A24B2A" />
              <Text className="ml-3 flex-1 text-sm font-semibold text-textLight dark:text-textDark">
                {action.label}
              </Text>
              <SymbolView name="chevron.right" size={13} tintColor="#8E939C" />
            </TouchableOpacity>
          ))}
        </View>
        <Text className="mb-2 mt-6 px-1 text-xs font-bold uppercase tracking-wider text-white">
          Frequently asked questions
        </Text>
        {FAQS.map((item) => (
          <View
            key={item.question}
            className="mb-3 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark"
          >
            <Text className="text-sm font-bold text-textLight dark:text-textDark">
              {item.question}
            </Text>
            <Text className="mt-2 text-sm leading-5 text-mutedLight dark:text-mutedDark">
              {item.answer}
            </Text>
          </View>
        ))}
        {supportEmail ? (
          <TouchableOpacity
            onPress={() =>
              void Linking.openURL(
                `mailto:${supportEmail}?subject=CareNest%20support`,
              )
            }
            accessibilityRole="button"
            className="mt-2 flex-row items-center justify-center rounded-2xl border border-surfaceBorderLight bg-brown py-3.5 dark:border-surfaceBorderDark dark:bg-actionDark"
          >
            <SymbolView name="envelope.fill" size={16} tintColor="#fff" />
            <Text className="ml-2 font-bold text-white">Email support</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
