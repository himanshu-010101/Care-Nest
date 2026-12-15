import { GradientBackdrop } from "@/components/GradientBackdrop";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { router } from "expo-router";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const SERVICE_TERMS = [
  {
    title: "Service requests",
    body: "Choosing a CareFamily member, services, care circle, and visit time sends a request. A visit is scheduled only after the member accepts the request. You can track its status in My Bookings.",
  },
  {
    title: "Prices and duration",
    body: "Checkout shows an estimate using the member's displayed hourly rates and a one-hour minimum. The final amount may change if the visit runs longer or a delay charge applies. Optional add-ons require the member to confirm availability and price.",
  },
  {
    title: "Changes and cancellation",
    body: "You can cancel a requested or accepted visit from My Bookings. Once a visit is in progress or completed, its status and billed time are handled through the care visit flow.",
  },
  {
    title: "Care information",
    body: "Keep your profile, emergency contact, care circle, and service address accurate so the member has the details needed for a visit. You can update your profile from My Profile.",
  },
  {
    title: "Reviews",
    body: "The person who booked a completed visit can submit a rating and review from Past Visits.",
  },
];

export default function TermsScreen() {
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
        <Text className="text-2xl font-bold text-white">Terms of Service</Text>
        <Text className="mb-5 mt-1 text-sm text-white/80">
          How CareNest service requests and visits work.
        </Text>
        <View className="mb-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <Text className="text-sm leading-5 text-textLight dark:text-textDark">
            CareNest helps you request in-home services from CareFamily members.
            Review the selected member, services, address, time, and estimate
            before sending a request. No payment is collected when the request
            is sent.
          </Text>
        </View>
        {SERVICE_TERMS.map((section) => (
          <View
            key={section.title}
            className="mb-3 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark"
          >
            <Text className="text-base font-bold text-textLight dark:text-textDark">
              {section.title}
            </Text>
            <Text className="mt-2 text-sm leading-5 text-mutedLight dark:text-mutedDark">
              {section.body}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
