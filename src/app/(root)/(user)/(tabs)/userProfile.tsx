import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useClerk, useUser } from "@clerk/expo";
import * as ImagePicker from "expo-image-picker";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { useSupabase } from "@/hooks/useSupabase";
import { useGpsLocation } from "@/hooks/useGpsLocation";
import type { Address, Profile } from "@/lib/schemas/supabase";
import { useFocusEffect, useRouter } from "expo-router";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import {
  Alert,
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useCallback, useState } from "react";
import { useColorScheme } from "nativewind";
import Animated, { FadeInUp } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

type ProfileForm = {
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  emergencyName: string;
  emergencyPhone: string;
  preferredLanguage: string;
};

const PROFILE_FIELDS: {
  key: keyof ProfileForm;
  label: string;
  keyboardType?: "default" | "phone-pad";
}[] = [
  { key: "fullName", label: "Full name" },
  { key: "phone", label: "Phone", keyboardType: "phone-pad" },
  { key: "addressLine", label: "Address" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "pincode", label: "Postal code" },
  { key: "emergencyName", label: "Emergency contact name" },
  {
    key: "emergencyPhone",
    label: "Emergency contact phone",
    keyboardType: "phone-pad",
  },
  { key: "preferredLanguage", label: "Preferred language" },
];

export default function UserProfileScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(user)/(tabs)/(main)/home" },
      { path: "/(root)/(user)/(tabs)/(main)/search" },
      { path: "/(root)/(user)/(tabs)/(main)/group" },
      { path: "/(root)/(user)/(tabs)/(main)/bookings" },
      { path: "/(root)/(user)/(tabs)/userProfile" },
    ],
    "/(root)/(user)/(tabs)/userProfile",
  );
  const { user } = useUser();
  const userId = user?.id;
  const { signOut } = useClerk();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const iconColor = colorScheme === "dark" ? "#F28B64" : "#5C4033";
  const supabase = useSupabase();
  const { fetchAddressFromGps, isLocating, locationError } = useGpsLocation();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [savedAddress, setSavedAddress] = useState<Address | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [editVisible, setEditVisible] = useState(false);
  const [editMode, setEditMode] = useState<"profile" | "emergency">("profile");
  const [saving, setSaving] = useState(false);
  const [photoOptionsVisible, setPhotoOptionsVisible] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoPreviewUri, setPhotoPreviewUri] = useState<string | null>(null);
  const [failedAvatarUris, setFailedAvatarUris] = useState<string[]>([]);
  const [draftCoords, setDraftCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [draft, setDraft] = useState<ProfileForm>({
    fullName: "",
    phone: "",
    addressLine: "",
    city: "",
    state: "",
    pincode: "",
    emergencyName: "",
    emergencyPhone: "",
    preferredLanguage: "",
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function loadProfile() {
        if (!userId) {
          setProfileLoading(false);
          return;
        }
        setProfileLoading(true);
        const [profileResult, addressResult] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
          supabase
            .from("addresses")
            .select("*")
            .eq("user_id", userId)
            .order("is_default", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        if (!active) return;
        if (profileResult.error || addressResult.error)
          Alert.alert(
            "Could not load profile",
            (profileResult.error || addressResult.error)?.message,
          );
        else {
          setProfile(profileResult.data);
          setSavedAddress(addressResult.data);
        }
        setProfileLoading(false);
      }
      void loadProfile();
      return () => {
        active = false;
      };
    }, [supabase, userId]),
  );

  const openEditor = (mode: "profile" | "emergency" = "profile") => {
    if (profileLoading) return;
    setDraft({
      fullName: profile?.full_name || user?.fullName || "",
      phone: profile?.phone || "",
      addressLine: savedAddress?.address_line || profile?.address_line || "",
      city: savedAddress?.city || profile?.city || "",
      state: savedAddress?.state || profile?.state || "",
      pincode: savedAddress?.pincode || profile?.pincode || "",
      emergencyName: profile?.emergency_name || "",
      emergencyPhone: profile?.emergency_phone || "",
      preferredLanguage: profile?.preferred_language || "English",
    });
    setDraftCoords(null);
    setEditMode(mode);
    setEditVisible(true);
  };

  const saveAvatarUrl = async (avatarUrl: string | null) => {
    if (!userId) throw new Error("Please sign in again and retry.");
    const { data, error } = profile
      ? await supabase
          .from("profiles")
          .update({ avatar_url: avatarUrl })
          .eq("id", userId)
          .select("*")
          .single()
      : await supabase
          .from("profiles")
          .upsert(
            {
              id: userId,
              role: "family",
              full_name: user?.fullName || "CareNest Member",
              avatar_url: avatarUrl,
            },
            { onConflict: "id" },
          )
          .select("*")
          .single();
    if (error) throw error;
    setProfile(data as Profile);
  };

  const uploadPhoto = async () => {
    setPhotoOptionsVisible(false);
    if (!user || !userId || photoSaving) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (!asset.base64)
        throw new Error(
          "Could not read the selected photo. Please choose another image.",
        );
      if (Math.ceil((asset.base64.length * 3) / 4) > 5_000_000) {
        Alert.alert("Image too large", "Choose a profile photo under 5 MB.");
        return;
      }
      setPhotoPreviewUri(asset.uri);
      setPhotoSaving(true);
      await user.setProfileImage({
        file: `data:image/jpeg;base64,${asset.base64}`,
      });
      await saveAvatarUrl((await user.reload()).imageUrl);
    } catch (error) {
      Alert.alert(
        "Could not upload photo",
        error instanceof Error ? error.message : "Please try another image.",
      );
    } finally {
      setPhotoPreviewUri(null);
      setPhotoSaving(false);
    }
  };

  const removePhoto = async () => {
    setPhotoOptionsVisible(false);
    if (!user || !userId || photoSaving) return;
    setPhotoSaving(true);
    try {
      if (user.hasImage) {
        await user.setProfileImage({ file: null });
        await user.reload();
      }
      await saveAvatarUrl(null);
      setPhotoPreviewUri(null);
    } catch (error) {
      Alert.alert(
        "Could not remove photo",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setPhotoSaving(false);
    }
  };

  const updateDraft = (key: keyof ProfileForm, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (["addressLine", "city", "state", "pincode"].includes(key))
      setDraftCoords(null);
  };

  const applyCurrentLocation = async () => {
    const result = await fetchAddressFromGps();
    if (!result) return;
    setDraft((current) => ({
      ...current,
      addressLine: result.addressLine || current.addressLine,
      city: result.city || current.city,
      state: result.state || current.state,
      pincode: result.pincode || current.pincode,
    }));
    if (result.coords) setDraftCoords(result.coords);
  };

  const saveProfile = async () => {
    if (!userId || saving) return;
    if (editMode === "emergency") {
      setSaving(true);
      const { data, error } = await supabase
        .from("profiles")
        .upsert(
          {
            id: userId,
            role: "family",
            full_name:
              profile?.full_name || user?.fullName || "CareNest Member",
            emergency_name: draft.emergencyName.trim() || null,
            emergency_phone: draft.emergencyPhone.trim() || null,
          },
          { onConflict: "id" },
        )
        .select("*")
        .single();
      setSaving(false);
      if (error) {
        Alert.alert("Could not save emergency contact", error.message);
        return;
      }
      setProfile(data);
      setEditVisible(false);
      return;
    }
    const fullName = draft.fullName.trim();
    const addressLine = draft.addressLine.trim();
    if (!fullName || !addressLine) {
      Alert.alert("Check your details", "Name and address are required.");
      return;
    }
    setSaving(true);
    const addressChanged =
      addressLine !==
        (savedAddress?.address_line || profile?.address_line || "") ||
      draft.city.trim() !== (savedAddress?.city || profile?.city || "") ||
      draft.state.trim() !== (savedAddress?.state || profile?.state || "") ||
      draft.pincode.trim() !==
        (savedAddress?.pincode || profile?.pincode || "");
    const latitude =
      draftCoords?.latitude ??
      (addressChanged
        ? null
        : (savedAddress?.latitude ?? profile?.latitude ?? null));
    const longitude =
      draftCoords?.longitude ??
      (addressChanged
        ? null
        : (savedAddress?.longitude ?? profile?.longitude ?? null));
    const profileValues = {
      id: userId,
      role: "family" as const,
      full_name: fullName,
      phone: draft.phone.trim() || null,
      address_line: addressLine,
      city: draft.city.trim() || null,
      state: draft.state.trim() || null,
      pincode: draft.pincode.trim() || null,
      latitude,
      longitude,
      emergency_name: draft.emergencyName.trim() || null,
      emergency_phone: draft.emergencyPhone.trim() || null,
      preferred_language: draft.preferredLanguage.trim() || null,
    };
    const { error: profileError } = await supabase
      .from("profiles")
      .upsert(profileValues, { onConflict: "id" });
    if (profileError) {
      setSaving(false);
      Alert.alert("Could not save profile", profileError.message);
      return;
    }
    const addressValues = {
      address_line: addressLine,
      city: draft.city.trim() || null,
      state: draft.state.trim() || null,
      pincode: draft.pincode.trim() || null,
      latitude,
      longitude,
    };
    const { data: savedAddressData, error: addressError } = savedAddress
      ? await supabase
          .from("addresses")
          .update(addressValues)
          .eq("id", savedAddress.id)
          .select("*")
          .single()
      : await supabase
          .from("addresses")
          .insert({
            ...addressValues,
            user_id: userId,
            label: "Home",
            is_default: true,
          })
          .select("*")
          .single();
    if (addressError) {
      setSaving(false);
      Alert.alert("Could not save address", addressError.message);
      return;
    }
    const [firstName, ...lastName] = fullName.split(/\s+/);
    try {
      await user?.update({
        firstName,
        lastName: lastName.join(" "),
        unsafeMetadata: {
          ...user.unsafeMetadata,
          phone: draft.phone.trim(),
          city: draft.city.trim(),
        },
      });
    } catch (error) {
      console.warn("Clerk display details could not be synced", error);
    }
    setProfile((current) => ({
      ...(current || { id: userId, role: "family" as const }),
      ...profileValues,
    }));
    setSavedAddress(savedAddressData);
    setSaving(false);
    setEditVisible(false);
  };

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
      title: "Your care",
      items: [
        {
          label: "Care circles",
          detail: "Family members and care chats",
          icon: "person.3.fill",
          onPress: () => router.push("/(root)/(user)/(tabs)/(main)/group"),
        },
        {
          label: "My bookings",
          detail: "Upcoming visits and past services",
          icon: "calendar.badge.clock",
          onPress: () => router.push("/(root)/(user)/(tabs)/(main)/bookings"),
        },
        {
          label: "Find care",
          detail: "Search services and CareFamily members",
          icon: "magnifyingglass",
          onPress: () => router.push("/(root)/(user)/(tabs)/(main)/search"),
        },
      ],
    },
    {
      title: "Your details",
      items: [
        {
          label: "Personal information",
          detail: "Name, phone, address and preferences",
          icon: "person.text.rectangle.fill",
          onPress: () => openEditor("profile"),
        },
        {
          label: "Emergency contact",
          detail: profile?.emergency_name || "Add a trusted contact",
          icon: "phone.fill",
          onPress: () => openEditor("emergency"),
        },
      ],
    },
    {
      title: "Information & support",
      items: [
        {
          label: "Help & FAQs",
          detail: "How booking and care chats work",
          icon: "questionmark.circle.fill",
          onPress: () => router.push("/(root)/(user)/help"),
        },
        {
          label: "Terms of Service",
          detail: "Read CareNest service information",
          icon: "shield.lefthalf.filled",
          onPress: () => router.push("/(root)/(user)/terms"),
        },
      ],
    },
  ];
  const avatarCandidates = [
    photoPreviewUri,
    user?.hasImage ? user.imageUrl : null,
    profile?.avatar_url,
  ].filter((url): url is string => Boolean(url));
  const visibleAvatarUrl = avatarCandidates.find((url) => !failedAvatarUris.includes(url)) ?? null;
  const hasPhoto = Boolean(visibleAvatarUrl);

  return (
    <SafeAreaView
      edges={["top"]}
      className="flex-1 bg-transparent"
      {...tabSwipe.panHandlers}
    >
      <GradientBackdrop />
      {/* Reanimated Animated.View for distinct smooth transition effect */}
      <Animated.View
        entering={FadeInUp.duration(350).springify()}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-5 pt-3 pb-12"
          contentContainerStyle={
            Platform.OS === "android" ? { paddingBottom: 128 } : undefined
          }
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-2xl font-bold text-white mb-4">My Profile</Text>

          {/* User Card */}
          <View className="mb-6 w-full items-center rounded-3xl border border-surfaceBorderLight bg-surfaceLight p-5 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <TouchableOpacity
              onPress={() => setPhotoOptionsVisible((current) => !current)}
              disabled={photoSaving || profileLoading}
              accessibilityRole="button"
              accessibilityLabel="Manage profile photo"
              className="mb-3"
            >
              {visibleAvatarUrl ? (
                <Image
                  source={{ uri: visibleAvatarUrl }}
                  className="h-20 w-20 rounded-full border-2 border-brown dark:border-orangeRed"
                  onError={() =>
                    setFailedAvatarUris((failed) =>
                      failed.includes(visibleAvatarUrl)
                        ? failed
                        : [...failed, visibleAvatarUrl],
                    )
                  }
                />
              ) : (
                <View className="h-20 w-20 items-center justify-center rounded-full border-2 border-brown bg-brown/20 dark:border-orangeRed dark:bg-orangeRed/20">
                  <Text className="text-2xl font-bold text-brown dark:text-orangeRed">
                    {(profile?.full_name || user?.fullName || "CareNest Member")
                      .trim()
                      .split(/\s+/)
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </Text>
                </View>
              )}
              <View className="absolute -bottom-1 -right-1 h-8 w-8 items-center justify-center rounded-full border border-white/70 bg-brown dark:bg-actionDark">
                <Text className="text-xl font-bold leading-6 text-white">
                  +
                </Text>
              </View>
            </TouchableOpacity>
            {photoSaving ? (
              <ActivityIndicator className="mb-3" color="#5C4033" />
            ) : null}
            {photoOptionsVisible ? (
              <View className="mb-3 w-full rounded-2xl border border-surfaceBorderLight bg-white/35 p-2 dark:border-surfaceBorderDark dark:bg-white/5">
                <TouchableOpacity
                  onPress={() => void uploadPhoto()}
                  accessibilityRole="button"
                  className="rounded-xl px-3 py-3"
                >
                  <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                    Update / Upload Photo
                  </Text>
                </TouchableOpacity>
                {hasPhoto ? (
                  <TouchableOpacity
                    onPress={() => void removePhoto()}
                    accessibilityRole="button"
                    className="rounded-xl border-t border-surfaceBorderLight px-3 py-3 dark:border-surfaceBorderDark"
                  >
                    <Text className="text-sm font-bold text-red-600 dark:text-red-400">
                      Remove Photo
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
            <Text className="text-xl font-bold text-textLight dark:text-textDark">
              {profile?.full_name || user?.fullName || "CareNest Member"}
            </Text>
            <Text className="text-xs text-mutedLight dark:text-mutedDark mt-0.5">
              {user?.primaryEmailAddress?.emailAddress}
            </Text>
            <View className="bg-brown/10 dark:bg-orangeRed/15 px-3 py-1 rounded-full mt-3">
              <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                Individual User Account
              </Text>
            </View>
            {profileLoading ? (
              <ActivityIndicator className="mt-3" color="#5C4033" />
            ) : null}
            <TouchableOpacity
              onPress={() => openEditor("profile")}
              disabled={profileLoading}
              accessibilityRole="button"
              className="mt-4 rounded-full bg-brown px-5 py-2.5 dark:bg-actionDark"
            >
              <Text className="text-sm font-bold text-white">Edit Profile</Text>
            </TouchableOpacity>
          </View>

          <View className="mb-6 w-full rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-xs font-bold uppercase tracking-wider text-brown dark:text-orangeRed">
              Saved details
            </Text>
            {[
              {
                label: "Phone",
                value: profile?.phone || "Add a phone number",
                icon: "phone.fill",
              },
              {
                label: "Care address",
                value:
                  [
                    savedAddress?.address_line || profile?.address_line,
                    savedAddress?.city || profile?.city,
                    savedAddress?.state || profile?.state,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Add a care location",
                icon: "mappin.and.ellipse",
              },
              {
                label: "Emergency contact",
                value:
                  [profile?.emergency_name, profile?.emergency_phone]
                    .filter(Boolean)
                    .join(" · ") || "Not set",
                icon: "heart.fill",
              },
              {
                label: "Preferred language",
                value: profile?.preferred_language || "Not set",
                icon: "person.text.rectangle.fill",
              },
            ].map((detail) => (
              <View key={detail.label} className="mt-3 flex-row items-start">
                <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-lg bg-brown/10 dark:bg-orangeRed/15">
                  <SymbolView
                    name={detail.icon}
                    size={14}
                    tintColor={iconColor}
                  />
                </View>
                <View className="ml-3 flex-1">
                  <Text className="text-[11px] font-semibold uppercase text-mutedLight dark:text-mutedDark">
                    {detail.label}
                  </Text>
                  <Text className="mt-0.5 text-sm text-textLight dark:text-textDark">
                    {detail.value}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          {/* Settings Sections */}
          {sections.map((section) => (
            <View key={section.title} className="mb-5">
              <Text className="text-xs font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark mb-2 px-1">
                {section.title}
              </Text>
              <View className="bg-surfaceLight dark:bg-surfaceDark rounded-2xl border overflow-hidden shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark">
                {section.items.map((item, iIdx) => (
                  <TouchableOpacity
                    key={item.label}
                    onPress={item.onPress}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    className={`min-h-16 flex-row items-center justify-between px-4 py-3 ${
                      iIdx !== section.items.length - 1
                        ? "border-b border-brown/15 dark:border-orangeRed/20"
                        : ""
                    }`}
                  >
                    <View className="min-w-0 flex-1 flex-row items-center">
                      <View className="h-10 w-10 items-center justify-center rounded-xl border border-surfaceBorderLight bg-brown/10 dark:border-surfaceBorderDark dark:bg-orangeRed/15">
                        <SymbolView
                          name={item.icon}
                          size={18}
                          tintColor={iconColor}
                        />
                      </View>
                      <View className="ml-3 min-w-0 flex-1">
                        <Text className="text-sm font-semibold text-textLight dark:text-textDark">
                          {item.label}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="mt-0.5 text-xs text-mutedLight dark:text-mutedDark"
                        >
                          {item.detail}
                        </Text>
                      </View>
                    </View>
                    <SymbolView
                      name="chevron.right"
                      size={14}
                      tintColor={colorScheme === "dark" ? "#A9B6C8" : "#737B86"}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}

          {/* Sign Out Button */}
          <TouchableOpacity
            onPress={handleSignOut}
            accessibilityRole="button"
            className="mb-6 mt-2 w-full flex-row items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/10 py-3.5 dark:bg-red-950/30"
          >
            <SymbolView
              name="rectangle.portrait.and.arrow.right"
              size={16}
              tintColor={colorScheme === "dark" ? "#F87171" : "#DC2626"}
            />
            <Text className="text-red-600 dark:text-red-400 font-bold text-sm">
              {"  "}Sign Out
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </Animated.View>
      <Modal
        visible={editVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditVisible(false)}
      >
        <SafeAreaView
          className="flex-1 justify-end bg-black/45"
          edges={["top"]}
        >
          <Pressable
            className="absolute inset-0"
            onPress={() => setEditVisible(false)}
            accessibilityLabel="Close profile editor"
          />
          <View className="max-h-[92%] rounded-t-3xl border border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <ScrollView
              contentContainerClassName="px-5 pb-8 pt-5"
              keyboardShouldPersistTaps="handled"
            >
              <View className="mb-4 flex-row items-center justify-between">
                <Text className="text-xl font-bold text-textLight dark:text-textDark">
                  {editMode === "emergency"
                    ? "Emergency contact"
                    : "Edit details"}
                </Text>
                <TouchableOpacity
                  onPress={() => setEditVisible(false)}
                  accessibilityRole="button"
                >
                  <Text className="font-bold text-brown dark:text-orangeRed">
                    Cancel
                  </Text>
                </TouchableOpacity>
              </View>
              {PROFILE_FIELDS.filter(
                (field) =>
                  editMode === "profile" ||
                  field.key === "emergencyName" ||
                  field.key === "emergencyPhone",
              ).map((field) => (
                <View key={field.key} className="mb-3">
                  <Text className="mb-1 text-xs font-semibold text-mutedLight dark:text-mutedDark">
                    {field.label}
                  </Text>
                  <TextInput
                    value={draft[field.key]}
                    onChangeText={(value) => updateDraft(field.key, value)}
                    keyboardType={field.keyboardType || "default"}
                    autoCapitalize="sentences"
                    className="min-h-12 rounded-xl border border-surfaceBorderLight bg-white/40 px-3 text-sm text-textLight dark:border-surfaceBorderDark dark:bg-white/5 dark:text-textDark"
                    placeholderTextColor="#8E939C"
                    placeholder={field.label}
                  />
                </View>
              ))}
              {editMode === "profile" ? (
                <>
                  <TouchableOpacity
                    onPress={() => void applyCurrentLocation()}
                    disabled={isLocating}
                    className="mb-3 items-center rounded-xl border border-brown/30 py-3 dark:border-orangeRed/40"
                    accessibilityRole="button"
                  >
                    <Text className="text-sm font-bold text-brown dark:text-orangeRed">
                      {isLocating
                        ? "Finding location..."
                        : "Use current location"}
                    </Text>
                  </TouchableOpacity>
                  {locationError ? (
                    <Text className="mb-3 text-xs text-red-600 dark:text-red-400">
                      {locationError}
                    </Text>
                  ) : null}
                </>
              ) : null}
              <TouchableOpacity
                onPress={() => void saveProfile()}
                disabled={saving}
                className="items-center rounded-xl bg-brown py-3.5 dark:bg-actionDark"
                accessibilityRole="button"
              >
                <Text className="text-base font-bold text-white">
                  {saving ? "Saving..." : "Save Changes"}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
