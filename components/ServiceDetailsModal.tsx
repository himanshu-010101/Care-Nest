import { ServiceIcon } from "@/components/ServiceIcon";
import { getCatalogService, SERVICE_CATEGORIES } from "@/lib/serviceCatalog";
import { getServiceIllustration } from "@/lib/serviceIllustrations";
import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { Image } from "expo-image";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export type ServiceDetailData = {
  name: string;
  categoryId?: string;
  description?: string;
  baseHourlyRate?: number;
  estimatedMinutes?: number;
  ratingAvg?: number;
  ratingCount?: number;
};

const SERVICE_CONTENT: Record<string, { description: string; included: string[] }> = {
  Caretaking: { description: "Daily living support at home, tailored to the person's routines, comfort and mobility needs.", included: ["Daily routine assistance", "Meal and hydration reminders"] },
  Grooming: { description: "Gentle personal grooming and hygiene support adapted to each person's comfort and mobility.", included: ["Personal grooming", "Comfort-focused hygiene"] },
  Cleaning: { description: "Household cleaning focused on keeping priority living areas tidy, comfortable and safe.", included: ["Priority room cleaning", "Home tidying"] },
  Physiotherapy: { description: "At-home mobility and rehabilitation support shaped around your care goals and provider's qualifications.", included: ["Guided movement", "Exercise and progress notes"] },
  Nursing: { description: "At-home nursing assistance for routine health needs, with the clinical scope agreed before the visit.", included: ["Routine nursing support", "Care observations"] },
  Companionship: { description: "Friendly company and meaningful social time through conversation and shared activities at home.", included: ["Conversation", "Social activities and check-ins"] },
  "Classic Manicure": { description: "A classic manicure with nail shaping, cuticle care and a neat polish finish.", included: ["Nail and cuticle care", "Classic polish finish"] },
  "Spa Manicure": { description: "An extended hand-care session with manicure essentials, exfoliation and a relaxing massage.", included: ["Nail care", "Exfoliation and hand massage"] },
  "Classic Pedicure": { description: "A complete foot-care refresh with soaking, nail shaping and a tidy polish finish.", included: ["Foot soak and nail shaping", "Cuticle care and polish"] },
  "Spa Pedicure": { description: "An extended pedicure with exfoliation and foot massage for a restorative treatment.", included: ["Foot and nail care", "Exfoliation and massage"] },
  "Gel Polish & Nail Extensions": { description: "Long-wear nail styling with gel polish or extensions, tailored to your chosen finish.", included: ["Nail preparation", "Gel or extension application"] },
  "Men's Hand & Foot Detailing": { description: "Practical hand and foot grooming for clean nails, neat cuticles and comfortable skin.", included: ["Hand and foot nail care", "Cuticle detailing"] },
  "Eyebrow Threading & Waxing": { description: "Precise brow shaping and facial hair removal, with your preferred shape agreed first.", included: ["Brow shaping", "Threading or waxing"] },
  "Facials & Skin Cleanup": { description: "An at-home skin-care session focused on cleansing and a fresh, comfortable finish.", included: ["Skin cleansing", "Facial care"] },
  "De-Tan & Glow Packs": { description: "A brightening skin-care treatment to refresh dull skin, with products checked for suitability.", included: ["Skin preparation", "De-tan treatment"] },
  "Hair Wash/Blow-Dry & Styling": { description: "Hair washing, blow drying and styling at home for your preferred finished look.", included: ["Hair wash and dry", "Finish styling"] },
  "Hair Spa": { description: "A conditioning hair and scalp treatment that leaves hair feeling refreshed and cared for.", included: ["Scalp treatment", "Conditioning finish"] },
  "Event/Party Makeup & Draping": { description: "Occasion-ready makeup and outfit draping tailored to your event, outfit and chosen look.", included: ["Event makeup", "Outfit draping"] },
  "Haircut & Styling": { description: "An at-home haircut with the desired shape agreed before starting and a neat styling finish.", included: ["Haircut", "Final styling"] },
  "Beard Trim & Shaping": { description: "A precise beard trim and shape-up tailored to your preferred length and outline.", included: ["Beard trimming", "Edge detailing"] },
  "Hot-Towel Shave": { description: "A traditional hot-towel shave with careful preparation and a clean finishing touch.", included: ["Hot-towel preparation", "Shave and finish"] },
  "Grooming Combos": { description: "A combined haircut, beard and shave appointment with the exact combination agreed first.", included: ["Hair and beard grooming", "Shave or finish"] },
  "Head/Neck/Shoulder Massage": { description: "A focused relaxation massage for the head, neck and shoulders at your preferred pressure.", included: ["Focused massage", "Comfort-led pressure adjustment"] },
  "Gentle Assisted Senior Grooming": { description: "Gentle grooming for older adults with pacing and mobility support adapted to their routine.", included: ["Assisted grooming", "Mobility-aware support"] },
};

export function ServiceDetailsModal({ service, onClose, onBookNow }: {
  service: ServiceDetailData | null;
  onClose: () => void;
  onBookNow: (service: ServiceDetailData) => void;
}) {
  const { colorScheme } = useColorScheme();
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const catalog = service ? getCatalogService(service.name) : undefined;
  const illustration = service ? getServiceIllustration(service.name) : undefined;
  const categoryId = service?.categoryId || catalog?.categoryId;
  const category = SERVICE_CATEGORIES.find((item) => item.id === categoryId);
  const rate = service?.baseHourlyRate || catalog?.baseHourlyRate || 0;
  const rating = Number(service?.ratingAvg || 0);
  const reviews = Number(service?.ratingCount || 0);
  const content = service ? SERVICE_CONTENT[service.name] : undefined;
  const isFavorite = Boolean(service && favorites.has(service.name));
  const toggleFavorite = () => {
    if (!service) return;
    setFavorites((current) => {
      const next = new Set(current);
      if (next.has(service.name)) next.delete(service.name); else next.add(service.name);
      return next;
    });
  };
  const features = categoryId === "care"
    ? [...(content?.included || []), "Verified caregivers", "CareFamily group chat", "Location-verified timer and quick check-in"]
    : [...(content?.included || []), "Verified providers", "CareFamily group chat", "Location-verified timer and quick check-in"];

  return (
    <Modal visible={Boolean(service)} transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 justify-end bg-black/45" edges={["top"]}>
        <Pressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Close service details" />
        <View className="max-h-[92%] rounded-t-3xl border border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <ScrollView contentContainerClassName="px-5 pb-7 pt-5" showsVerticalScrollIndicator={false}>
            {service && (
              <>
                <View className="mb-4 flex-row items-center justify-between">
                  <Text className="text-xs font-bold uppercase tracking-wider text-brown dark:text-orangeRed">Service Details</Text>
                  <View className="flex-row items-center gap-2">
                    <TouchableOpacity onPress={toggleFavorite} accessibilityRole="button" accessibilityLabel={isFavorite ? "Remove from favorites" : "Add to favorites"} className="h-10 w-10 items-center justify-center rounded-full border border-surfaceBorderLight bg-white/30 dark:border-surfaceBorderDark dark:bg-white/5">
                      <FontAwesome5 name="heart" solid={isFavorite} size={17} color={colorScheme === "dark" ? "#FDF6E9" : "#5C4033"} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close service details" className="rounded-full border border-surfaceBorderLight px-3 py-1.5 dark:border-surfaceBorderDark">
                      <Text className="font-bold text-textLight dark:text-textDark">Close</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <View className="flex-row items-center gap-4">
                  <View className="h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                    {illustration ? <Image source={illustration} contentFit="contain" cachePolicy="memory-disk" style={{ width: "100%", height: "100%" }} /> : <ServiceIcon name={catalog?.icon || "heart"} size={54} />}
                  </View>
                  <View className="min-w-0 flex-1 justify-center">
                    <Text className="text-lg font-bold leading-6 text-textLight dark:text-textDark">{service.name}</Text>
                    <Text className="mt-1 self-start rounded-full bg-brown/10 px-2 py-1 text-[11px] font-bold text-brown dark:bg-orangeRed/15 dark:text-orangeRed">{category?.name || "At-home service"}</Text>
                    <Text className="mt-2 text-sm font-bold text-brown dark:text-orangeRed">{rate > 0 ? `From ₹${rate}/hr` : "Price confirmed by provider"}</Text>
                    <Text className="mt-0.5 text-xs text-mutedLight dark:text-mutedDark">1 hour minimum</Text>
                    <Text className="mt-1 text-xs font-semibold text-brown dark:text-orangeRed">{reviews > 0 ? `★ ${rating.toFixed(1)} · ${reviews} reviews` : "No reviews yet"}</Text>
                  </View>
                </View>
                <View className="mt-5 rounded-2xl border border-surfaceBorderLight bg-white/30 p-4 dark:border-surfaceBorderDark dark:bg-white/5">
                  <Text className="text-base font-bold text-textLight dark:text-textDark">About this service</Text>
                  <Text className="mt-2 text-sm leading-6 text-mutedLight dark:text-mutedDark">
                    {content?.description || service.description || catalog?.description || "Personalized at-home support from a CareFamily member."} Your provider will confirm the visit plan, service location, and final rate before the booking is accepted.
                  </Text>
                  {catalog?.tags?.length ? <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">Service focus: {catalog.tags.join(" · ")}</Text> : null}
                  {catalog?.estimatedMinutes ? <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">Typical service time: about {catalog.estimatedMinutes} minutes. Booking minimum: 1 hour.</Text> : null}
                </View>
                <View className="mt-4 rounded-2xl border border-surfaceBorderLight bg-white/30 p-4 dark:border-surfaceBorderDark dark:bg-white/5">
                  <Text className="text-base font-bold text-textLight dark:text-textDark">{"What's Included / Key Features"}</Text>
                  {features.map((feature) => <Text key={feature} className="mt-2 text-sm text-textLight dark:text-textDark">• {feature}</Text>)}
                  {catalog?.addOns?.length ? <Text className="mt-3 text-xs text-mutedLight dark:text-mutedDark">Optional add-ons: {catalog.addOns.join(", ")}. Ask your provider to confirm availability and price.</Text> : null}
                </View>
                <TouchableOpacity onPress={() => onBookNow(service)} accessibilityRole="button" className="mt-5 items-center rounded-2xl bg-brown py-3.5 dark:bg-actionDark">
                  <Text className="text-base font-bold text-white">Book Now</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
