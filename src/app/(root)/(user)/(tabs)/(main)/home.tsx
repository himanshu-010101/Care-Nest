import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceShelf, type ShelfService } from "@/components/ServiceShelf";
import { UserAvatar } from "@/components/UserAvatar";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import {
  selectHomeSession,
  selectPendingReview,
  type HomeBooking,
} from "@/lib/homeSession";
import {
  matchesProviderSearch,
  SERVICE_CATALOG,
  SERVICE_CATEGORIES,
  type ServiceCategoryId,
} from "@/lib/serviceCatalog";
import { getServiceIllustration } from "@/lib/serviceIllustrations";
import { useUser } from "@clerk/expo";
import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { BlurView } from "expo-blur";
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const CARETAKER_FEATURE_BANNERS = [
  {
    source: require("@/assets/images/featureImg1.png"),
    service: "Physiotherapy",
  },
  { source: require("@/assets/images/featureImg2.png"), service: "Nursing" },
  { source: require("@/assets/images/featureImg3.png"), service: "Caretaking" },
  {
    source: require("@/assets/images/featureImg4.png"),
    service: "Companionship",
  },
] as const;
const BANNER_ASPECT_RATIO = 3061 / 1312;

function formatTimeUntil(startTime: string, now: number) {
  const remainingMinutes = Math.max(
    0,
    Math.floor((Date.parse(startTime) - now) / 60_000),
  );
  if (!remainingMinutes) return "Starting soon";
  const days = Math.floor(remainingMinutes / 1440);
  const hours = Math.floor((remainingMinutes % 1440) / 60);
  const minutes = remainingMinutes % 60;
  if (days) return `Starts in ${days}d ${hours}h`;
  if (hours) return `Starts in ${hours}h ${minutes}m`;
  return `Starts in ${minutes}m`;
}

export default function UserHomeScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const bannerWidth = Math.max(0, windowWidth - 40);
  const bannerHeight = bannerWidth / BANNER_ASPECT_RATIO;
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(user)/(tabs)/(main)/home" },
      { path: "/(root)/(user)/(tabs)/(main)/search" },
      { path: "/(root)/(user)/(tabs)/(main)/group" },
      { path: "/(root)/(user)/(tabs)/(main)/bookings" },
      { path: "/(root)/(user)/(tabs)/userProfile" },
    ],
    "/(root)/(user)/(tabs)/(main)/home",
  );
  const { user } = useUser();
  const userId = user?.id;
  const supabase = useSupabase();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  const appNameSource = isDark
    ? require("@/assets/images/appNameLight.png")
    : require("@/assets/images/appNameDark.png");

  const [address, setAddress] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [nearbyProviders, setNearbyProviders] = useState<
    {
      id: string;
      name: string;
      avatarUrl: string | null;
      bio: string | null;
      skills: string[];
      services: string[];
      city?: string;
      rating: number;
      reviews: number;
      distanceKm: number;
      hourlyRate: number;
    }[]
  >([]);
  const [hasSearchLocation, setHasSearchLocation] = useState(false);
  const [nearbyLoading, setNearbyLoading] = useState(true);
  const [sessionBookings, setSessionBookings] = useState<HomeBooking[]>([]);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionNow, setSessionNow] = useState(0);
  const [reviewProviderPhoto, setReviewProviderPhoto] = useState<string | null>(
    null,
  );
  const [reviewProviderPhotoFailed, setReviewProviderPhotoFailed] = useState<
    string | null
  >(null);
  const [reviewRatingChoice, setReviewRatingChoice] = useState<{
    bookingId: string;
    rating: number;
  } | null>(null);
  const loadSessionBookings = useCallback(async () => {
    if (!userId) {
      setSessionBookings([]);
      setSessionLoading(false);
      return;
    }
    setSessionLoading(true);
    setSessionError(null);
    setSessionNow(Date.now());
    try {
      const { data, error } = await supabase.rpc("get_user_bookings", {
        p_family_id: userId,
      });
      if (error) throw error;
      setSessionBookings((data || []) as HomeBooking[]);
    } catch (error) {
      setSessionError(
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setSessionLoading(false);
    }
  }, [supabase, userId]);
  useFocusEffect(
    useCallback(() => {
      void loadSessionBookings();
      if (!userId) return;
      const channel = supabase
        .channel(`home-session-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "bookings",
            filter: `family_id=eq.${userId}`,
          },
          () => {
            void loadSessionBookings();
          },
        )
        .subscribe();
      return () => {
        void supabase.removeChannel(channel);
      };
    }, [loadSessionBookings, supabase, userId]),
  );
  useEffect(() => {
    const timer = setInterval(() => setSessionNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveBannerIndex(
        (currentIndex) => (currentIndex + 1) % CARETAKER_FEATURE_BANNERS.length,
      );
    }, 4000);
    return () => clearInterval(timer);
  }, [bannerWidth]);

  const matchingProviders = useMemo(
    () =>
      searchQuery.trim()
        ? nearbyProviders
            .filter((provider) => matchesProviderSearch(provider, searchQuery))
            .slice(0, 3)
        : [],
    [nearbyProviders, searchQuery],
  );
  const matchingServices = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return [];
    return SERVICE_CATALOG.filter((service) => {
      const category = SERVICE_CATEGORIES.find(
        (item) => item.id === service.categoryId,
      );
      return [
        service.name,
        service.description,
        ...service.tags,
        category?.name,
        category?.shortName,
      ].some((value) => value?.toLocaleLowerCase().includes(query));
    }).slice(0, 4);
  }, [searchQuery]);
  const openSearch = (
    category?: ServiceCategoryId,
    service?: string,
    query?: string,
  ) =>
    router.push({
      pathname: "/(root)/(user)/(tabs)/(main)/search",
      params: {
        ...(category ? { category } : {}),
        ...(service ? { service } : {}),
        ...(query ? { q: query } : {}),
      },
    });

  useEffect(() => {
    let isMounted = true;
    async function fetchAddress() {
      if (!user?.id) return;
      try {
        const { data: addrData } = await supabase
          .from("addresses")
          .select("address_line, landmark, city, state, pincode")
          .eq("user_id", user.id)
          .order("is_default", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (addrData && isMounted) {
          const parts = [
            addrData.address_line,
            addrData.landmark,
            addrData.city,
            addrData.state,
          ].filter(Boolean);
          if (parts.length > 0) {
            setAddress(parts.join(", "));
            return;
          }
        }

        const { data: profData } = await supabase
          .from("profiles")
          .select("address_line, city, state")
          .eq("id", user.id)
          .maybeSingle();

        if (profData && isMounted) {
          const parts = [
            profData.address_line,
            profData.city,
            profData.state,
          ].filter(Boolean);
          if (parts.length > 0) {
            setAddress(parts.join(", "));
            return;
          }
        }
        const { data: circles } = await supabase.rpc("get_my_care_circles");
        const circleAddress = circles?.[0]?.service_address;
        if (typeof circleAddress === "string" && circleAddress && isMounted) {
          setAddress(circleAddress);
        }
      } catch (e) {
        console.warn("Could not load user address:", e);
      }
    }
    fetchAddress();
    return () => {
      isMounted = false;
    };
  }, [user?.id, supabase]);

  useEffect(() => {
    let mounted = true;
    async function loadNearbyProviders() {
      if (!user?.id) {
        setNearbyLoading(false);
        return;
      }
      const { data: circles } = await supabase.rpc("get_my_care_circles");
      const circle = circles?.find(
        (item) =>
          typeof item.latitude === "number" &&
          typeof item.longitude === "number",
      );
      let latitude = circle?.latitude;
      let longitude = circle?.longitude;
      if (typeof latitude !== "number" || typeof longitude !== "number") {
        const { data: profile } = await supabase
          .from("profiles")
          .select("latitude, longitude")
          .eq("id", user.id)
          .maybeSingle();
        latitude = profile?.latitude;
        longitude = profile?.longitude;
      }
      if (typeof latitude !== "number" || typeof longitude !== "number") {
        if (mounted) {
          setHasSearchLocation(false);
          setNearbyLoading(false);
        }
        return;
      }
      if (mounted) setHasSearchLocation(true);
      const { data } = await supabase.rpc("search_service_providers", {
        p_latitude: latitude,
        p_longitude: longitude,
      });
      const providerRows = data || [];
      const providerIds = providerRows.map((provider) => String(provider.id));
      const { data: providerProfiles } = providerIds.length
        ? await supabase
            .from("profiles")
            .select("id, avatar_url")
            .in("id", providerIds)
        : { data: [] };
      const photosById = new Map(
        (providerProfiles || []).map((profile) => [
          profile.id,
          profile.avatar_url,
        ]),
      );
      if (mounted)
        setNearbyProviders(
          providerRows.map((provider) => ({
            id: String(provider.id),
            name: String(provider.name || "Provider"),
            avatarUrl: photosById.get(String(provider.id)) || null,
            bio: typeof provider.bio === "string" ? provider.bio : null,
            skills: Array.isArray(provider.skills) ? provider.skills : [],
            services: Array.isArray(provider.service_names)
              ? provider.service_names
              : [],
            city: typeof provider.city === "string" ? provider.city : "",
            rating: Number(provider.rating_avg || 0),
            reviews: Number(provider.rating_count || 0),
            distanceKm: Number(provider.distance_km || 0),
            hourlyRate: Number(provider.hourly_rate || 0),
          })),
        );
      if (mounted) setNearbyLoading(false);
    }
    void loadNearbyProviders().catch((loadError) => {
      console.warn("Could not load nearby providers", loadError);
      if (mounted) setNearbyLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [supabase, user?.id]);

  const userName =
    user?.fullName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.firstName ||
    "CareNest Member";

  const userAddress =
    address ||
    (user?.unsafeMetadata?.city as string) ||
    "Add care delivery address";
  const selectedSession = selectHomeSession(sessionBookings, sessionNow);
  const pendingReview = selectPendingReview(sessionBookings, userId);

  useEffect(() => {
    let mounted = true;
    if (!pendingReview?.caretaker_id)
      return () => {
        mounted = false;
      };
    void supabase
      .from("profiles")
      .select("avatar_url")
      .eq("id", pendingReview.caretaker_id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.warn("Could not load review provider photo", error);
        if (mounted) setReviewProviderPhoto(data?.avatar_url || null);
      });
    return () => {
      mounted = false;
    };
  }, [pendingReview?.caretaker_id, supabase]);

  const featuredFamilies = [
    {
      name: "The Sharma Care Network",
      rating: "4.9",
      reviews: 124,
      specialty: "Comprehensive Elderly & Memory Care",
      rate: "₹450/hr",
      distance: "1.8 miles away",
    },
    {
      name: "ComfortNest Caregivers",
      rating: "4.8",
      reviews: 89,
      specialty: "Physical Assistance & Daily Companion",
      rate: "₹350/hr",
      distance: "2.5 miles away",
    },
    {
      name: "Evergreen Family Haven",
      rating: "5.0",
      reviews: 47,
      specialty: "Post-Operative & Mobility Support",
      rate: "₹500/hr",
      distance: "3.1 miles away",
    },
  ];

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabSwipe.panHandlers}
    >
      <GradientBackdrop />
      <ScrollView
        contentContainerClassName="px-5 pt-4 pb-32"
        showsVerticalScrollIndicator={false}
      >
        {/* Header: App Logo Name Image */}
        <View className="mb-3 flex-row items-center justify-between">
          <Image
            source={appNameSource}
            className="h-8 w-36"
            resizeMode="contain"
          />
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() =>
              router.push("/(root)/(user)/(tabs)/userProfile" as any)
            }
            accessibilityRole="button"
            accessibilityLabel="Open profile"
          >
            <UserAvatar size={40} />
          </TouchableOpacity>
        </View>

        {/* User Name & Address */}
        <View className="mb-5">
          <Text className="text-2xl font-extrabold text-white tracking-tight">
            Hello, {userName}
          </Text>
          <View className="flex-row items-center mt-1">
            <Ionicons name="location-sharp" size={15} color="#FFFFFF" />
            <Text
              className="text-xs font-semibold text-white/80 ml-1 flex-1"
              numberOfLines={1}
            >
              {userAddress}
            </Text>
          </View>
        </View>

        <View className="h-[50px] flex-row items-center bg-surfaceLight dark:bg-surfaceDark border rounded-2xl px-3 mb-2 shadow-sm border-surfaceBorderLight dark:border-surfaceBorderDark">
          <FontAwesome5
            name="search"
            size={15}
            color={isDark ? "#e08b65" : "#5C4033"}
          />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={() =>
              openSearch(undefined, undefined, searchQuery.trim())
            }
            returnKeyType="search"
            placeholder="Search services, salons, providers..."
            placeholderTextColor="#8E939C"
            className="text-textLight dark:text-textDark text-sm ml-3 flex-1"
            accessibilityLabel="Search services and providers"
          />
          <TouchableOpacity
            onPress={() => openSearch(undefined, undefined, searchQuery.trim())}
            accessibilityLabel="Show provider search results"
          >
            <FontAwesome5
              name="arrow-right"
              size={15}
              color={isDark ? "#e08b65" : "#5C4033"}
            />
          </TouchableOpacity>
        </View>

        <View
          style={{
            width: "100%",
            height: bannerHeight,
            marginTop: 14,
            marginBottom: 20,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.55)",
            overflow: "hidden",
          }}
        >
          <TouchableOpacity
            key={activeBannerIndex}
            activeOpacity={0.95}
            onPress={() =>
              openSearch(
                "care",
                CARETAKER_FEATURE_BANNERS[activeBannerIndex].service,
              )
            }
            accessibilityRole="button"
            accessibilityLabel={`Explore ${CARETAKER_FEATURE_BANNERS[activeBannerIndex].service} care`}
            style={{ width: "100%", height: "100%" }}
          >
            <Image
              source={CARETAKER_FEATURE_BANNERS[activeBannerIndex].source}
              resizeMode="cover"
              style={{ width: "100%", height: "100%" }}
              accessible={false}
            />
          </TouchableOpacity>
        </View>

        {/* Search suggestions */}
        {searchQuery.trim() ? (
          <View className="mb-6 rounded-2xl bg-surfaceLight dark:bg-surfaceDark border p-2 border-surfaceBorderLight dark:border-surfaceBorderDark">
            {matchingServices.map((service) => (
              <TouchableOpacity
                key={service.name}
                onPress={() => openSearch(service.categoryId, service.name)}
                className="px-3 py-2.5"
              >
                <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                  {service.name}
                </Text>
                <Text className="text-xs text-mutedLight dark:text-mutedDark">
                  {
                    SERVICE_CATEGORIES.find(
                      (category) => category.id === service.categoryId,
                    )?.shortName
                  }
                </Text>
              </TouchableOpacity>
            ))}
            {!hasSearchLocation && matchingServices.length === 0 && (
              <Text className="px-3 py-2 text-xs text-mutedLight dark:text-mutedDark">
                Choose a location in Search to find nearby providers.
              </Text>
            )}
            {matchingProviders.length > 0 && (
              <Text className="px-3 pt-3 text-[11px] font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
                Nearby providers
              </Text>
            )}
            {matchingProviders.map((provider) => (
              <TouchableOpacity
                key={provider.id}
                onPress={() =>
                  router.push({
                    pathname: "/(root)/(user)/provider/[id]",
                    params: { id: provider.id },
                  })
                }
                className="px-3 py-2.5"
              >
                <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                  {provider.name}
                </Text>
                <Text
                  numberOfLines={1}
                  className="text-xs text-mutedLight dark:text-mutedDark"
                >
                  {provider.services.join(" · ") ||
                    provider.bio ||
                    "View provider"}
                </Text>
              </TouchableOpacity>
            ))}
            {hasSearchLocation &&
              matchingServices.length === 0 &&
              matchingProviders.length === 0 && (
                <Text className="px-3 py-2 text-xs text-mutedLight dark:text-mutedDark">
                  No nearby matches for this search.
                </Text>
              )}
            <TouchableOpacity
              onPress={() =>
                openSearch(undefined, undefined, searchQuery.trim())
              }
              className="px-3 py-2"
            >
              <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                Search all providers for “{searchQuery.trim()}”
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="mb-4" />
        )}

        <View
          className="mb-6 overflow-hidden rounded-3xl border p-5 shadow-md"
          style={{
            width: "100%",
            borderWidth: 1,
            borderColor: isDark
              ? "rgba(255,255,255,0.28)"
              : "rgba(255,255,255,0.88)",
            backgroundColor: isDark
              ? "rgba(7,19,45,0.90)"
              : "rgba(255,252,246,0.90)",
            borderRadius: 24,
          }}
        >
          {sessionLoading ? (
            <View className="min-h-24 flex-row items-center gap-4">
              <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brown/10 dark:bg-orangeRed/15">
                <ActivityIndicator color={isDark ? "#e08b65" : "#5C4033"} />
              </View>
              <View className="flex-1">
                <Text className="text-base font-bold text-textLight dark:text-textDark">
                  Your care schedule
                </Text>
                <Text className="mt-1 text-sm text-mutedLight dark:text-mutedDark">
                  Loading your sessions...
                </Text>
              </View>
            </View>
          ) : sessionError ? (
            <View className="min-h-24 justify-center">
              <Text className="text-base font-bold text-textLight dark:text-textDark">
                Could not load your sessions
              </Text>
              <Text className="mt-1 text-sm leading-5 text-mutedLight dark:text-mutedDark">
                {sessionError}
              </Text>
              <TouchableOpacity
                onPress={() => void loadSessionBookings()}
                className="mt-4 self-start flex-row items-center rounded-full bg-brown px-4 py-2.5 dark:bg-actionDark"
              >
                <FontAwesome5 name="redo-alt" size={12} color="#FFFFFF" />
                <Text className="ml-2 text-sm font-bold text-white">
                  Try again
                </Text>
              </TouchableOpacity>
            </View>
          ) : selectedSession.kind === "empty" ? (
            <View>
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center">
                  <View className="mr-3 h-11 w-11 items-center justify-center rounded-2xl bg-brown/10 dark:bg-orangeRed/15">
                    <FontAwesome5
                      name="calendar-plus"
                      size={19}
                      color={isDark ? "#e08b65" : "#5C4033"}
                    />
                  </View>
                  <View>
                    <Text className="text-lg font-bold text-textLight dark:text-textDark">
                      Book Next Session
                    </Text>
                    <Text className="mt-0.5 text-xs text-mutedLight dark:text-mutedDark">
                      Choose care for your family
                    </Text>
                  </View>
                </View>
                <FontAwesome5
                  name="arrow-right"
                  size={14}
                  color={isDark ? "#e08b65" : "#5C4033"}
                />
              </View>
              <View className="mt-4 flex-row flex-wrap gap-2">
                {SERVICE_CATALOG.filter(
                  (service) => service.categoryId === "care",
                )
                  .slice(0, 4)
                  .map((service) => (
                    <TouchableOpacity
                      key={service.name}
                      onPress={() =>
                        openSearch(service.categoryId, service.name)
                      }
                      className="rounded-full border border-surfaceBorderLight bg-white/40 px-3 py-2 dark:border-surfaceBorderDark dark:bg-white/5"
                    >
                      <Text className="text-xs font-semibold text-brown dark:text-orangeRed">
                        {service.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </View>
              <TouchableOpacity
                onPress={() => openSearch()}
                className="mt-4 self-start rounded-full bg-brown px-4 py-2.5 dark:bg-actionDark"
              >
                <Text className="text-sm font-bold text-white">
                  Browse all services
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View className="mb-3 flex-row items-center justify-between">
                <View className="flex-row items-center">
                  <FontAwesome5
                    name={
                      selectedSession.kind === "live"
                        ? "broadcast-tower"
                        : "calendar-alt"
                    }
                    size={15}
                    color={isDark ? "#e08b65" : "#5C4033"}
                  />
                  <Text className="ml-2 text-xs font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
                    {selectedSession.kind === "live"
                      ? "Care session"
                      : selectedSession.kind === "upcoming"
                        ? "Next Session"
                        : "Service request"}
                  </Text>
                </View>
                <View
                  className={`rounded-full px-3 py-1.5 ${selectedSession.kind === "live" ? "bg-green-100 dark:bg-green-950/50" : "bg-brown/10 dark:bg-orangeRed/15"}`}
                >
                  <Text
                    className={`text-xs font-bold uppercase tracking-wide ${selectedSession.kind === "live" ? "text-green-800 dark:text-green-300" : "text-brown dark:text-orangeRed"}`}
                  >
                    {selectedSession.kind === "live"
                      ? "Live now"
                      : selectedSession.kind === "upcoming"
                        ? "Scheduled"
                        : selectedSession.booking.status}
                  </Text>
                </View>
              </View>
              <View className="rounded-2xl bg-brown/5 p-3 dark:bg-white/5">
                <Text className="mb-2 text-[10px] font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
                  Service type
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  {(selectedSession.booking.service_name || "Care service")
                    .split(",")
                    .map((service) => service.trim())
                    .filter(Boolean)
                    .map((service) => {
                      const serviceImage = getServiceIllustration(service);
                      return (
                        <View
                          key={service}
                          className="flex-row items-center rounded-xl border border-surfaceBorderLight bg-surfaceLight px-2 py-1.5 dark:border-surfaceBorderDark dark:bg-surfaceDark"
                          style={{ maxWidth: "100%" }}
                        >
                          {serviceImage ? (
                            <ExpoImage
                              source={serviceImage}
                              contentFit="contain"
                              cachePolicy="memory-disk"
                              style={{
                                width: 32,
                                height: 32,
                                marginRight: 8,
                                borderRadius: 6,
                              }}
                            />
                          ) : (
                            <View className="mr-2 h-8 w-8 items-center justify-center rounded-md bg-brown/10 dark:bg-orangeRed/20">
                              <FontAwesome5
                                name="heart"
                                size={16}
                                color={isDark ? "#e08b65" : "#5C4033"}
                              />
                            </View>
                          )}
                          <Text
                            className="text-sm font-semibold text-textLight dark:text-textDark"
                            style={{ flexShrink: 1 }}
                          >
                            {service}
                          </Text>
                        </View>
                      );
                    })}
                </View>
              </View>
              <View className="mb-4 mt-3 flex-row items-center">
                <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-brown/10 dark:bg-orangeRed/15">
                  <FontAwesome5
                    name="user"
                    size={15}
                    color={isDark ? "#e08b65" : "#5C4033"}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
                    CareFamily member
                  </Text>
                  <Text className="mt-0.5 text-sm font-bold text-textLight dark:text-textDark">
                    {selectedSession.booking.provider_name ||
                      selectedSession.booking.circle_name ||
                      selectedSession.booking.elder_name ||
                      "Caregiver"}
                  </Text>
                  {selectedSession.kind === "upcoming" ? (
                    <>
                      <Text className="mt-0.5 text-xs text-mutedLight dark:text-mutedDark">
                        {new Date(
                          selectedSession.booking.start_time,
                        ).toLocaleDateString()}{" "}
                        at{" "}
                        {new Date(
                          selectedSession.booking.start_time,
                        ).toLocaleTimeString([], {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </Text>
                      <Text className="mt-1 text-xs font-semibold text-brown dark:text-orangeRed">
                        {formatTimeUntil(
                          selectedSession.booking.start_time,
                          sessionNow,
                        )}
                      </Text>
                    </>
                  ) : null}
                </View>
              </View>
              <View className="flex-row flex-wrap gap-2">
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: "/(root)/(user)/(tabs)/(main)/bookings",
                      params: {
                        homeFilter:
                          selectedSession.kind === "upcoming" ||
                          (selectedSession.kind === "request" &&
                            !["cancelled", "rejected"].includes(
                              selectedSession.booking.status.toLowerCase(),
                            ))
                            ? "upcoming"
                            : "past",
                      },
                    })
                  }
                  className="self-start flex-row items-center rounded-full bg-brown px-4 py-3 dark:bg-actionDark"
                >
                  <Text className="text-sm font-bold text-white">
                    {selectedSession.kind === "live"
                      ? "View Session Details"
                      : selectedSession.kind === "request"
                        ? "View Request"
                        : "View Booking Details"}
                  </Text>
                  <FontAwesome5
                    name="arrow-right"
                    size={12}
                    color="#FFFFFF"
                    style={{ marginLeft: 8 }}
                  />
                </TouchableOpacity>
                {selectedSession.booking.caretaker_id ? (
                  <TouchableOpacity
                    onPress={() =>
                      router.push({
                        pathname: "/(root)/(user)/provider/[id]",
                        params: {
                          id: String(selectedSession.booking.caretaker_id),
                        },
                      })
                    }
                    className="self-start rounded-full border border-brown/30 px-4 py-3 dark:border-orangeRed/40"
                  >
                    <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                      View Profile
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </>
          )}
        </View>

        {/* Legacy static card is replaced by the live booking state above. */}
        <View className="hidden mb-6 rounded-3xl border border-surfaceBorderLight bg-brown/90 p-5 shadow-xl dark:border-surfaceBorderDark dark:bg-navy/90">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center">
              <View className="h-2 w-2 rounded-full bg-green-400 mr-2" />
              <Text className="text-xs uppercase tracking-wider font-bold text-white/80">
                Next Scheduled Session
              </Text>
            </View>
            <Text className="text-xs font-semibold text-white/90 bg-white/20 dark:bg-orangeRed/25 px-2.5 py-1 rounded-full">
              Tomorrow, 10:00 AM
            </Text>
          </View>
          <Text className="text-xl font-bold text-white mb-1">
            Comfort Care Companion
          </Text>
          <Text className="text-sm text-white/80 mb-4">
            With Caregiver David M. • 3 hours
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(root)/(user)/(tabs)/(main)/bookings")}
            className="bg-[#FDF6E9] dark:bg-actionDark py-2.5 px-4 rounded-full self-start shadow-sm"
          >
            <Text className="text-xs font-bold text-brown dark:text-textDark">
              View Booking Details
            </Text>
          </TouchableOpacity>
        </View>

        <ServiceShelf
          onOpen={(service: ShelfService) =>
            openSearch(
              SERVICE_CATEGORIES.some(
                (category) => category.id === service.categoryId,
              )
                ? (service.categoryId as ServiceCategoryId)
                : undefined,
              SERVICE_CATALOG.some((item) => item.name === service.name)
                ? service.name
                : undefined,
              SERVICE_CATALOG.some((item) => item.name === service.name)
                ? undefined
                : service.name,
            )
          }
        />

        {pendingReview ? (
          <View
            className="mb-6 overflow-hidden rounded-3xl border p-5 shadow-md"
            style={{
              width: "100%",
              borderWidth: 1,
              borderColor: isDark
                ? "rgba(255,255,255,0.28)"
                : "rgba(255,255,255,0.88)",
              backgroundColor: isDark
                ? "rgba(7,19,45,0.90)"
                : "rgba(255,252,246,0.90)",
              borderRadius: 24,
            }}
          >
            <View className="flex-row items-center justify-between">
              <Text className="flex-1 text-base font-bold text-textLight dark:text-textDark">
                Rate Your Completed Session
              </Text>
              <FontAwesome5 name="star" solid size={18} color="#F59E0B" />
            </View>
            <View className="mt-3 flex-row items-center">
              <View className="mr-3 h-12 w-12 overflow-hidden rounded-full border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                {reviewProviderPhoto &&
                reviewProviderPhotoFailed !== reviewProviderPhoto ? (
                  <Image
                    source={{ uri: reviewProviderPhoto }}
                    onError={() =>
                      setReviewProviderPhotoFailed(reviewProviderPhoto)
                    }
                    resizeMode="cover"
                    style={{ width: "100%", height: "100%" }}
                  />
                ) : (
                  <View className="flex-1 items-center justify-center">
                    <Text className="text-base font-bold text-brown dark:text-orangeRed">
                      {(pendingReview.provider_name || "CF")
                        .split(/\s+/)
                        .map((part) => part[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>
              <View className="flex-1">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
                  CareFamily member
                </Text>
                <Text className="mt-0.5 text-sm font-bold text-textLight dark:text-textDark">
                  {pendingReview.provider_name || "CareFamily member"}
                </Text>
              </View>
            </View>
            <Text className="mt-3 text-[10px] font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
              Services completed
            </Text>
            <View className="mt-2 flex-row flex-wrap gap-2">
              {(pendingReview.service_name || "Completed service")
                .split(",")
                .map((service) => service.trim())
                .filter(Boolean)
                .map((service) => {
                  const serviceImage = getServiceIllustration(service);
                  return (
                    <View
                      key={service}
                      className="flex-row items-center rounded-xl border border-surfaceBorderLight bg-surfaceLight px-2 py-1.5 dark:border-surfaceBorderDark dark:bg-surfaceDark"
                      style={{ maxWidth: "100%" }}
                    >
                      {serviceImage ? (
                        <ExpoImage
                          source={serviceImage}
                          contentFit="contain"
                          cachePolicy="memory-disk"
                          style={{
                            width: 32,
                            height: 32,
                            marginRight: 8,
                            borderRadius: 6,
                          }}
                        />
                      ) : (
                        <View className="mr-2 h-8 w-8 items-center justify-center rounded-md bg-brown/10 dark:bg-orangeRed/20">
                          <FontAwesome5
                            name="heart"
                            size={16}
                            color={isDark ? "#e08b65" : "#5C4033"}
                          />
                        </View>
                      )}
                      <Text
                        className="text-sm font-semibold text-textLight dark:text-textDark"
                        style={{ flexShrink: 1 }}
                      >
                        {service}
                      </Text>
                    </View>
                  );
                })}
            </View>
            <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">
              Completed{" "}
              {new Date(
                pendingReview.actual_end_at || pendingReview.end_time,
              ).toLocaleDateString()}
            </Text>
            <View
              className="mt-4 flex-row items-center"
              accessibilityLabel="Choose a rating from one to five stars"
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() =>
                    setReviewRatingChoice({
                      bookingId: pendingReview.id,
                      rating: star,
                    })
                  }
                  accessibilityRole="radio"
                  accessibilityState={{
                    selected:
                      reviewRatingChoice?.bookingId === pendingReview.id &&
                      reviewRatingChoice.rating === star,
                  }}
                  accessibilityLabel={`${star} stars`}
                  className="mr-1 h-10 w-10 items-center justify-center"
                >
                  <FontAwesome5
                    name="star"
                    solid={
                      (reviewRatingChoice?.bookingId === pendingReview.id
                        ? reviewRatingChoice.rating
                        : 0) >= star
                    }
                    size={24}
                    color={
                      (reviewRatingChoice?.bookingId === pendingReview.id
                        ? reviewRatingChoice.rating
                        : 0) >= star
                        ? "#F59E0B"
                        : isDark
                          ? "#C6D2E1"
                          : "#8E939C"
                    }
                  />
                </TouchableOpacity>
              ))}
            </View>
            <View className="mt-4 flex-row flex-wrap gap-2">
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: "/(root)/(user)/(tabs)/(main)/bookings",
                    params: {
                      homeFilter: "past",
                      reviewBookingId: pendingReview.id,
                      initialReviewRating: String(
                        reviewRatingChoice?.bookingId === pendingReview.id
                          ? reviewRatingChoice.rating
                          : 0,
                      ),
                    },
                  })
                }
                className="flex-row items-center rounded-full bg-brown px-4 py-2.5 dark:bg-actionDark"
              >
                <Text className="text-sm font-bold text-white">
                  Write a Review
                </Text>
                <FontAwesome5
                  name="arrow-right"
                  size={12}
                  color="#FFFFFF"
                  style={{ marginLeft: 8 }}
                />
              </TouchableOpacity>
              {pendingReview.caretaker_id ? (
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: "/(root)/(user)/provider/[id]",
                      params: { id: String(pendingReview.caretaker_id) },
                    })
                  }
                  className="rounded-full border border-brown/30 px-4 py-2.5 dark:border-orangeRed/40"
                >
                  <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                    View Profile
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        <View className="mb-6">
          <View style={{ alignItems: "center" }}>
            <View
              style={{
                width: "100%",
                alignItems: "center",
                borderBottomWidth: 1,
                borderBottomColor: isDark ? "#C73D17" : "#5C4033",
              }}
            >
              <View
                style={{
                  height: 43,
                  paddingHorizontal: 15,
                  justifyContent: "center",
                  marginBottom: -1,
                  borderTopWidth: 1,
                  borderLeftWidth: 1,
                  borderRightWidth: 1,
                  borderColor: isDark ? "#C73D17" : "#5C4033",
                  borderTopLeftRadius: 12,
                  borderTopRightRadius: 12,
                  backgroundColor: isDark
                    ? "rgba(7,19,45,0.9)"
                    : "rgba(255,252,246,0.9)",
                }}
              >
                <Text
                  style={{
                    color: isDark ? "#C73D17" : "#5C4033",
                    fontWeight: "700",
                    fontSize: 13,
                  }}
                >
                  Nearby CareFamily Members
                </Text>
              </View>
            </View>
          </View>
          <View
            style={{
              marginTop: 10,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.55)",
              overflow: "hidden",
              backgroundColor: isDark
                ? "rgba(7,19,45,0.60)"
                : "rgba(255,252,246,0.56)",
            }}
          >
            <BlurView
              intensity={isDark ? 45 : 30}
              tint={isDark ? "dark" : "light"}
              blurMethod="dimezisBlurViewSdk31Plus"
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={
                isDark
                  ? ["rgba(1,8,28,0.66)", "rgba(16,32,71,0.14)"]
                  : ["rgba(92,64,51,0.28)", "rgba(255,252,246,0.10)"]
              }
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />
            {nearbyLoading ? (
              <View className="items-center rounded-2xl border border-white/55 bg-surfaceLight/60 py-6 dark:bg-surfaceDark/60">
                <ActivityIndicator color={isDark ? "#e08b65" : "#5C4033"} />
                <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">
                  Finding nearby members...
                </Text>
              </View>
            ) : !hasSearchLocation || nearbyProviders.length === 0 ? (
              <View className="rounded-2xl border border-white/55 bg-surfaceLight/60 p-4 dark:bg-surfaceDark/60">
                <Text className="text-sm text-mutedLight dark:text-mutedDark">
                  {hasSearchLocation
                    ? "No nearby CareFamily members found."
                    : "Add a service location to find nearby CareFamily members."}
                </Text>
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{
                  paddingTop: 16,
                  paddingBottom: 6,
                  paddingLeft: 12,
                }}
              >
                {nearbyProviders.map((provider) => (
                  <TouchableOpacity
                    key={provider.id}
                    onPress={() =>
                      router.push({
                        pathname: "/(root)/(user)/provider/[id]",
                        params: { id: provider.id },
                      })
                    }
                    className="p-2"
                    style={{
                      width: 144,
                      height: 250,
                      marginRight: 12,
                      marginBottom: 8,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.55)",
                      backgroundColor: isDark
                        ? "rgba(7,19,45,0.58)"
                        : "rgba(255,252,246,0.62)",
                      overflow: "hidden",
                    }}
                  >
                    <View className="h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-brown/10 dark:bg-orangeRed/15">
                      {provider.avatarUrl ? (
                        <Image
                          source={{ uri: provider.avatarUrl }}
                          resizeMode="cover"
                          style={{ width: "100%", height: "100%" }}
                        />
                      ) : (
                        <Text className="text-2xl font-bold text-brown dark:text-orangeRed">
                          {provider.name
                            .split(/\s+/)
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <Text
                      numberOfLines={1}
                      className="mt-2 text-center text-sm font-bold text-textLight dark:text-textDark"
                    >
                      {provider.name}
                    </Text>
                    <Text
                      numberOfLines={2}
                      className="mt-1 text-center text-xs text-mutedLight dark:text-mutedDark"
                    >
                      {provider.services.join(" · ") ||
                        provider.bio ||
                        "CareFamily member"}
                    </Text>
                    <Text className="mt-2 text-center text-xs font-semibold text-amber-600 dark:text-amber-400">
                      ★ {provider.rating.toFixed(1)} ({provider.reviews})
                    </Text>
                    <Text className="mt-1 text-center text-xs text-mutedLight dark:text-mutedDark">
                      {provider.city ||
                        `${provider.distanceKm.toFixed(1)} km away`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        </View>

        {/* Top Care Families */}
        {false && (
          <View className="mb-6">
            <View className="mb-3 flex-row items-center justify-between rounded-xl border border-surfaceBorderLight bg-surfaceLight px-3 py-2 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-lg font-bold text-textLight dark:text-textDark">
                Recommended Care Families
              </Text>
              <TouchableOpacity
                onPress={() =>
                  router.push("/(root)/(user)/(tabs)/(main)/search")
                }
              >
                <Text className="text-xs font-semibold text-brown dark:text-orangeRed">
                  See All
                </Text>
              </TouchableOpacity>
            </View>

            {featuredFamilies.map((fam, idx) => (
              <View
                key={idx}
                className="bg-surfaceLight dark:bg-surfaceDark rounded-2xl p-4 border mb-3 shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark"
              >
                <View className="flex-row justify-between items-start mb-1">
                  <Text className="font-bold text-base text-textLight dark:text-textDark flex-1">
                    {fam.name}
                  </Text>
                  <View className="flex-row items-center bg-amber-100/90 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700/50 px-2 py-0.5 rounded-md">
                    <Text className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      ★ {fam.rating}
                    </Text>
                    <Text className="text-[10px] text-mutedLight dark:text-mutedDark ml-1">
                      ({fam.reviews})
                    </Text>
                  </View>
                </View>
                <Text className="text-xs text-mutedLight dark:text-mutedDark mb-3">
                  {fam.specialty}
                </Text>
                <View className="flex-row items-center justify-between pt-2 border-t border-brown/20 dark:border-orangeRed/25">
                  <Text className="text-xs font-semibold text-mutedLight dark:text-mutedDark">
                    {fam.distance}
                  </Text>
                  <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                    {fam.rate}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View className="mb-6">
          <View
            style={{
              marginBottom: 12,
              alignItems: "center",
              borderBottomWidth: 1,
              borderBottomColor: isDark ? "#C73D17" : "#5C4033",
            }}
          >
            <View
              style={{
                minHeight: 43,
                paddingHorizontal: 15,
                justifyContent: "center",
                marginBottom: -1,
                borderTopWidth: 1,
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderColor: isDark ? "#C73D17" : "#5C4033",
                borderTopLeftRadius: 12,
                borderTopRightRadius: 12,
                backgroundColor: isDark
                  ? "rgba(7,19,45,0.9)"
                  : "rgba(255,252,246,0.9)",
              }}
            >
              <Text
                style={{
                  color: isDark ? "#C73D17" : "#5C4033",
                  fontSize: 13,
                  fontWeight: "700",
                  textAlign: "center",
                }}
              >
                Recommended Care Families
              </Text>
            </View>
          </View>
          {nearbyLoading ? (
            <View className="items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight py-5 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <ActivityIndicator color={isDark ? "#e08b65" : "#5C4033"} />
              <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">
                Loading recommended providers...
              </Text>
            </View>
          ) : nearbyProviders.length === 0 ? (
            <View className="rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
              <Text className="text-sm text-mutedLight dark:text-mutedDark">
                No recommended CareFamily providers are available for this
                location.
              </Text>
            </View>
          ) : (
            nearbyProviders.map((provider) => (
              <TouchableOpacity
                key={provider.id}
                onPress={() =>
                  router.push({
                    pathname: "/(root)/(user)/provider/[id]",
                    params: { id: provider.id },
                  })
                }
                className="mb-3 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark"
              >
                <View className="mb-1 flex-row items-center justify-between">
                  <Text
                    numberOfLines={1}
                    className="mr-2 flex-1 text-base font-bold text-textLight dark:text-textDark"
                  >
                    {provider.name}
                  </Text>
                  <View className="flex-row items-center rounded-md border border-amber-300 bg-amber-100/90 px-2 py-0.5 dark:border-amber-700/50 dark:bg-amber-950/70">
                    <Text className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      ★ {provider.rating.toFixed(1)}
                    </Text>
                    <Text className="ml-1 text-[10px] text-mutedLight dark:text-mutedDark">
                      ({provider.reviews})
                    </Text>
                  </View>
                </View>
                <Text
                  numberOfLines={2}
                  className="mb-3 text-xs text-mutedLight dark:text-mutedDark"
                >
                  {provider.services.join(" · ") ||
                    provider.bio ||
                    "CareFamily provider"}
                </Text>
                <View className="flex-row items-center justify-between border-t border-brown/20 pt-2 dark:border-orangeRed/25">
                  <Text className="text-xs font-semibold text-mutedLight dark:text-mutedDark">
                    {provider.city ||
                      `${provider.distanceKm.toFixed(1)} km away`}
                  </Text>
                  <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                    {provider.hourlyRate > 0
                      ? `₹${provider.hourlyRate}/hr`
                      : "Rate confirmed by provider"}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
          {!nearbyLoading && nearbyProviders.length > 0 && (
            <TouchableOpacity
              onPress={() => router.push("/(root)/(user)/(tabs)/(main)/search")}
              accessibilityRole="button"
              className="mt-1 items-center rounded-xl border border-surfaceBorderLight bg-surfaceLight py-3 dark:border-surfaceBorderDark dark:bg-surfaceDark"
            >
              <Text className="text-sm font-semibold text-brown dark:text-orangeRed">
                See All
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
