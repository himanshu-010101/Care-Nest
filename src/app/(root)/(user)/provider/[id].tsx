import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceSelectCard } from "@/components/ServiceSelectCard";
import { useSupabase } from "@/hooks/useSupabase";
import { loadOfferedServices, type OfferedService } from "@/lib/servicePricing";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Provider = {
  name: string;
  bio: string | null;
  city: string | null;
  state: string | null;
  address_line: string | null;
  languages: string[];
  skills: string[];
  service_names: string[];
  experience_years: number;
  hourly_rate: number;
  is_online: boolean;
  police_verified: boolean;
  verification: string;
  rating_avg: number;
  rating_count: number;
};

type Review = {
  id: string;
  reviewer_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
  service_names: string[];
};

export default function ProviderProfileScreen() {
  const { id, circleId, service } = useLocalSearchParams<{
    id: string;
    circleId?: string;
    service?: string;
  }>();
  const supabase = useSupabase();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [offeredServices, setOfferedServices] = useState<OfferedService[]>([]);
  const [isLoadingOffers, setIsLoadingOffers] = useState(true);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showBookingSheet, setShowBookingSheet] = useState(false);
  const openBookingSheet = () => setShowBookingSheet(true);
  useEffect(() => {
    let mounted = true;
    async function loadProfile() {
      if (!id) return;
      const [
        { data, error: profileError },
        { data: reviewData, error: reviewError },
      ] = await Promise.all([
        supabase.rpc("get_caretaker_profile", { p_caretaker_id: id }),
        supabase.rpc("get_caretaker_reviews", { p_caretaker_id: id }),
      ]);
      if (!mounted) return;
      if (profileError) {
        setError(profileError.message || "Unable to load profile.");
        return;
      }
      if (reviewError)
        console.warn("Could not load provider reviews", reviewError);
      const loadedProvider = (
        Array.isArray(data) ? data[0] : data
      ) as Provider | null;
      setProvider(loadedProvider);
      setIsLoadingOffers(true);
      if (loadedProvider)
        void loadOfferedServices(supabase, id)
          .then((offers) => {
            if (!mounted) return;
            setOfferedServices(offers);
            setSelectedServices(
              service && offers.some((offer) => offer.name === service)
                ? [service]
                : [],
            );
            setIsLoadingOffers(false);
          })
          .catch((loadError: unknown) => {
            if (mounted) {
              setError(
                loadError instanceof Error
                  ? loadError.message
                  : "Could not load services.",
              );
              setIsLoadingOffers(false);
            }
          });
      setReviews(reviewError ? [] : ((reviewData || []) as Review[]));
    }
    loadProfile().catch(
      (loadError: any) =>
        mounted && setError(loadError?.message || "Unable to load profile."),
    );
    return () => {
      mounted = false;
    };
  }, [id, service, supabase]);

  const goToCheckout = () => {
    if (selectedServices.length === 0) return;
    setShowBookingSheet(false);
    router.push({
      pathname: "/(root)/(user)/checkout",
      params: {
        id,
        services: JSON.stringify(selectedServices),
        ...(circleId ? { circleId } : {}),
      },
    });
  };
  if (error)
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-transparent px-6">
        <GradientBackdrop />
        <Text className="text-center text-red-500">{error}</Text>
        <TouchableOpacity onPress={() => router.back()} className="mt-5">
          <Text className="font-bold text-brown dark:text-orangeRed">
            Go back
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  if (!provider)
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-transparent">
        <GradientBackdrop />
        <ActivityIndicator color="#A24B2A" />
      </SafeAreaView>
    );

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
      <ScrollView contentContainerClassName="px-5 pb-10">
        <TouchableOpacity onPress={() => router.back()} className="py-4">
          <Text className="font-semibold text-white">‹ Back to search</Text>
        </TouchableOpacity>
        <View className="items-center rounded-3xl bg-surfaceLight dark:bg-surfaceDark p-6 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-brown/15 dark:bg-orangeRed/20">
            <SymbolView name="person.fill" size={38} tintColor="#A24B2A" />
          </View>
          <Text className="mt-3 text-2xl font-bold text-center text-textLight dark:text-textDark">
            {provider.name}
          </Text>
          <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
            {provider.city || "Local provider"}
            {provider.state ? `, ${provider.state}` : ""}
          </Text>
          <Text
            className={`mt-3 text-sm font-semibold ${provider.is_online ? "text-green-600" : "text-mutedLight dark:text-mutedDark"}`}
          >
            {provider.is_online ? "Available now" : "Available on request"}
          </Text>
        </View>
        <View className="mt-4 flex-row gap-2">
          <View className="flex-1 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-4 border border-surfaceBorderLight dark:border-surfaceBorderDark">
            <Text className="text-xs text-mutedLight dark:text-mutedDark">
              Experience
            </Text>
            <Text className="mt-1 text-lg font-bold text-textLight dark:text-textDark">
              {provider.experience_years} years
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-4 border border-surfaceBorderLight dark:border-surfaceBorderDark">
            <Text className="text-xs text-mutedLight dark:text-mutedDark">
              Rate
            </Text>
            <Text className="mt-1 text-lg font-bold text-brown dark:text-orangeRed">
              From ₹
              {offeredServices.length
                ? Math.min(...offeredServices.map((item) => item.hourly_rate))
                : provider.hourly_rate}
              /hr
            </Text>
          </View>
          <View className="flex-1 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-4 border border-surfaceBorderLight dark:border-surfaceBorderDark">
            <Text className="text-xs text-mutedLight dark:text-mutedDark">
              Rating
            </Text>
            <Text className="mt-1 text-lg font-bold text-textLight dark:text-textDark">
              {provider.rating_avg ? provider.rating_avg.toFixed(1) : "New"}
            </Text>
            <Text className="text-[10px] text-mutedLight dark:text-mutedDark">
              {provider.rating_count} reviews
            </Text>
          </View>
        </View>
        <View className="mt-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-5 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <Text className="text-lg font-bold text-textLight dark:text-textDark">
            About
          </Text>
          <Text className="mt-2 leading-5 text-mutedLight dark:text-mutedDark">
            {provider.bio || "This provider has not added a bio yet."}
          </Text>
          {provider.police_verified && (
            <Text className="mt-3 font-semibold text-blue-600">
              ✓ Police verified
            </Text>
          )}
        </View>
        <View className="mt-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-5 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <Text className="text-lg font-bold text-textLight dark:text-textDark">
            Services
          </Text>
          <View className="mt-3">
            {isLoadingOffers ? (
              <ActivityIndicator color="#A24B2A" />
            ) : offeredServices.length === 0 ? (
              <Text className="text-sm text-mutedLight dark:text-mutedDark">
                No bookable services are listed yet.
              </Text>
            ) : (
              offeredServices.map((offer) => (
                <View
                  key={offer.service_id}
                  className="mb-2 flex-row items-center justify-between rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark"
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-bold text-textLight dark:text-textDark">
                      {offer.name}
                    </Text>
                    <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                      {offer.rating_count
                        ? `★ ${offer.rating_avg.toFixed(1)} · ${offer.rating_count} reviews`
                        : "No reviews yet"}
                    </Text>
                  </View>
                  <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                    ₹{offer.hourly_rate}/hr
                  </Text>
                </View>
              ))
            )}
          </View>
          <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
            Languages
          </Text>
          <Text className="mt-2 text-mutedLight dark:text-mutedDark">
            {provider.languages?.join(", ") || "Not specified"}
          </Text>
          {provider.address_line && (
            <>
              <Text className="mt-4 text-lg font-bold text-textLight dark:text-textDark">
                Service base
              </Text>
              <Text className="mt-2 text-mutedLight dark:text-mutedDark">
                {[provider.address_line, provider.city, provider.state]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
            </>
          )}
        </View>
        <View className="mt-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark p-5 border border-surfaceBorderLight dark:border-surfaceBorderDark">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold text-textLight dark:text-textDark">
              Reviews
            </Text>
            <Text className="text-sm font-semibold text-brown dark:text-orangeRed">
              {reviews.length} total
            </Text>
          </View>
          {reviews.length === 0 ? (
            <Text className="mt-3 text-mutedLight dark:text-mutedDark">
              No reviews yet. Reviews can be added after a completed booking.
            </Text>
          ) : (
            reviews.map((review) => (
              <View
                key={review.id}
                className="mt-4 border-t border-[#8E939C]/15 pt-3"
              >
                <View className="flex-row justify-between">
                  <Text className="font-semibold text-textLight dark:text-textDark">
                    {review.reviewer_name}
                  </Text>
                  <Text className="text-amber-500">
                    {"★".repeat(Math.max(0, Math.min(5, review.rating)))}
                  </Text>
                </View>
                {review.comment && (
                  <Text className="mt-1 leading-5 text-mutedLight dark:text-mutedDark">
                    {review.comment}
                  </Text>
                )}
                <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
                  {new Date(review.created_at).toLocaleDateString()}
                </Text>
              </View>
            ))
          )}
        </View>
        <TouchableOpacity
          onPress={openBookingSheet}
          disabled={isLoadingOffers || offeredServices.length === 0}
          className="mt-5 w-2/3 self-center items-center rounded-2xl border border-surfaceBorderLight bg-brown py-4 dark:border-surfaceBorderDark dark:bg-actionDark"
        >
          <Text className="font-bold text-white">
            {isLoadingOffers
              ? "Loading services..."
              : offeredServices.length
                ? "Book Service"
                : "No services available"}
          </Text>
        </TouchableOpacity>
      </ScrollView>
      <Modal
        visible={showBookingSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBookingSheet(false)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <Pressable
            className="absolute inset-0"
            onPress={() => setShowBookingSheet(false)}
          />
          <ScrollView
            className="max-h-[90%] rounded-t-3xl border border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark"
            contentContainerClassName="px-5 pb-8 pt-6"
          >
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              Select services
            </Text>
            <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
              Choose one or more services from {provider.name} for the same
              visit.
            </Text>
            <Text className="mb-4 mt-3 text-xs font-bold text-brown dark:text-orangeRed">
              {selectedServices.length} service
              {selectedServices.length === 1 ? "" : "s"} selected
            </Text>
            {offeredServices.map((offer) => (
              <ServiceSelectCard
                key={offer.service_id}
                name={offer.name}
                rate={offer.hourly_rate}
                ratingAvg={offer.rating_avg}
                ratingCount={offer.rating_count}
                selected={selectedServices.includes(offer.name)}
                onPress={() =>
                  setSelectedServices((current) =>
                    current.includes(offer.name)
                      ? current.filter((name) => name !== offer.name)
                      : [...current, offer.name],
                  )
                }
              />
            ))}
            <TouchableOpacity
              onPress={goToCheckout}
              disabled={selectedServices.length === 0}
              accessibilityRole="button"
              className={`mt-5 items-center rounded-2xl border border-surfaceBorderLight py-4 dark:border-surfaceBorderDark ${selectedServices.length ? "bg-brown dark:bg-actionDark" : "bg-[#8E939C]"}`}
            >
              <Text className="font-bold text-white">Continue to Checkout</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowBookingSheet(false)}
              className="mt-4 items-center"
              accessibilityRole="button"
            >
              <Text className="font-semibold text-brown dark:text-orangeRed">
                Cancel
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
