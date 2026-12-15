import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ManageServicesPricing } from "@/components/ManageServicesPricing";
import { useClerk, useUser } from "@clerk/expo";
import * as ImagePicker from "expo-image-picker";
import { useSupabase } from "@/hooks/useSupabase";
import { useTabSwipe } from "@/hooks/useTabSwipe";
import { useRouter } from "expo-router";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import Animated, { FadeInUp } from "react-native-reanimated";
import { useEffect, useState } from "react";
import { useColorScheme } from "nativewind";
import { SafeAreaView } from "react-native-safe-area-context";
import { SERVICE_CATALOG } from "@/lib/serviceCatalog";

type MemberDetails = {
  bio: string | null;
  skills: string[];
  rating_avg: number;
  is_online: boolean;
  experience_years: number;
  hourly_rate: number;
  address_line: string | null;
  city: string | null;
  state: string | null;
};

export default function CareFamilyProfileScreen() {
  const tabSwipe = useTabSwipe(
    [
      { path: "/(root)/(careFamily)/(tabs)/(main)/dashboard" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/jobs" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/groups" },
      { path: "/(root)/(careFamily)/(tabs)/(main)/charts" },
      { path: "/(root)/(careFamily)/(tabs)/careProfile" },
    ],
    "/(root)/(careFamily)/(tabs)/careProfile",
  );
  const { user } = useUser();
  const supabase = useSupabase();
  const { signOut } = useClerk();
  const router = useRouter();
  const { colorScheme } = useColorScheme();
  const iconColor = colorScheme === "dark" ? "#F28B64" : "#5C4033";
  const [isAvailable, setIsAvailable] = useState(false);
  const [memberDetails, setMemberDetails] = useState<MemberDetails | null>(null);
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false);
  const [manageServicesVisible, setManageServicesVisible] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoOptionsVisible, setPhotoOptionsVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsDraft, setDetailsDraft] = useState({ bio: "", skills: "", experience: "", rate: "", address: "", city: "", state: "" });

  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from("caretaker_profiles")
      .select("bio, skills, rating_avg, is_online, experience_years, hourly_rate, address_line, city, state")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          Alert.alert("Could not load member details", error.message);
          return;
        }
        if (data) {
          setMemberDetails({
            bio: data.bio || null,
            skills: data.skills || [],
            rating_avg: Number(data.rating_avg || 0),
            is_online: Boolean(data.is_online),
            experience_years: Number(data.experience_years || 0),
            hourly_rate: Number(data.hourly_rate || 0),
            address_line: data.address_line || null,
            city: data.city || null,
            state: data.state || null,
          });
          setIsAvailable(Boolean(data.is_online));
        }
      });
  }, [supabase, user?.id]);

  const openDetailsEditor = () => {
    setDetailsDraft({
      bio: memberDetails?.bio || "",
      skills: memberDetails?.skills.join(", ") || "",
      experience: String(memberDetails?.experience_years || 0),
      rate: String(memberDetails?.hourly_rate || 0),
      address: memberDetails?.address_line || "",
      city: memberDetails?.city || "",
      state: memberDetails?.state || "",
    });
    setEditVisible(true);
  };

  const saveDetails = async () => {
    if (!user?.id || savingDetails) return;
    const experience = Number(detailsDraft.experience);
    const rate = Number(detailsDraft.rate);
    if (!Number.isFinite(experience) || experience < 0 || !Number.isFinite(rate) || rate < 0) {
      Alert.alert("Check your details", "Experience and hourly rate must be valid non-negative numbers.");
      return;
    }
    setSavingDetails(true);
    const updates = {
      bio: detailsDraft.bio.trim() || null,
      skills: detailsDraft.skills.split(",").map((skill) => skill.trim()).filter(Boolean),
      experience_years: Math.floor(experience),
      hourly_rate: rate,
      address_line: detailsDraft.address.trim() || null,
      city: detailsDraft.city.trim() || null,
      state: detailsDraft.state.trim() || null,
    };
    const { error } = await supabase.from("caretaker_profiles").update(updates).eq("id", user.id);
    setSavingDetails(false);
    if (error) {
      Alert.alert("Could not save details", error.message);
      return;
    }
    setMemberDetails((current) => current ? { ...current, ...updates } : {
      ...updates,
      rating_avg: 0,
      is_online: isAvailable,
    });
    setEditVisible(false);
  };

  const updateProfilePhoto = async () => {
    setPhotoOptionsVisible(false);
    if (!user || photoSaving) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      if (!asset.base64) throw new Error("Could not read the selected photo. Please choose another image.");
      if (Math.ceil((asset.base64.length * 3) / 4) > 5_000_000) {
        Alert.alert("Image too large", "Choose a profile photo under 5 MB.");
        return;
      }
      setPhotoSaving(true);
      await user.setProfileImage({ file: `data:image/jpeg;base64,${asset.base64}` });
      await user.reload();
    } catch (error) {
      Alert.alert("Could not update photo", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setPhotoSaving(false);
    }
  };

  const removeProfilePhoto = async () => {
    setPhotoOptionsVisible(false);
    if (!user || !user.hasImage || photoSaving) return;
    setPhotoSaving(true);
    try {
      await user.setProfileImage({ file: null });
      await user.reload();
    } catch (error) {
      Alert.alert("Could not remove photo", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setPhotoSaving(false);
    }
  };

  const toggleAvailability = async () => {
    if (!user?.id || isUpdatingAvailability) return;
    const nextValue = !isAvailable;
    setIsUpdatingAvailability(true);
    const { error } = await supabase
      .from("caretaker_profiles")
      .update({ is_online: nextValue })
      .eq("id", user.id);
    setIsUpdatingAvailability(false);
    if (error) {
      Alert.alert("Could not update availability", error.message);
      return;
    }
    setIsAvailable(nextValue);
    setMemberDetails((current) => current ? { ...current, is_online: nextValue } : current);
  };

  const handleSignOut = async () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await signOut();
          router.replace("/(auth)/(careFamily)/careFamilySignIn");
        },
      },
    ]);
  };

  const sections = [
    {
      title: "Care Provider Details",
      items: [
        { key: "agency", label: "Agency & Business Profile", detail: "Registered provider information", icon: "building.2.fill" },
        { key: "team", label: "Staff & Team Members", detail: "Provider skills and team information", icon: "person.3.fill" },
        {
          key: "certifications",
          label: "Certifications & State Licenses",
          detail: "Verification and credential documents",
          icon: "checkmark.seal.fill",
        },
      ],
    },
    {
      title: "Rates & Services",
      items: [
        { key: "manage-services", label: "Manage Services & Pricing", detail: "Set offered services and hourly rates", icon: "tag.fill" },
        { key: "payouts", label: "Direct Deposit & Payout Settings", detail: "Payout setup and payment information", icon: "banknote.fill" },
        { key: "coverage", label: "Coverage Zone & Radius", detail: "Service area and travel radius", icon: "mappin.and.ellipse" },
      ],
    },
    {
      title: "Account & Compliance",
      items: [
        { key: "security", label: "Two-Factor Authentication", detail: "Account security information", icon: "lock.shield.fill" },
        { key: "insurance", label: "Caregiver Insurance & Bond", detail: "Insurance and bond records", icon: "shield.fill" },
        { key: "support", label: "CareNest Partner Support", detail: "Help articles and contact support", icon: "headphones" },
      ],
    },
  ];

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
          contentContainerStyle={Platform.OS === "android" ? { paddingBottom: 128 } : undefined}
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-2xl font-bold text-white mb-4">
            Care Family Profile
          </Text>

          {/* Agency Card */}
          <View className="mb-6 w-full items-center rounded-3xl border border-surfaceBorderLight bg-surfaceLight p-5 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <TouchableOpacity
              onPress={() => setPhotoOptionsVisible((visible) => !visible)}
              disabled={photoSaving}
              accessibilityRole="button"
              accessibilityLabel="Manage profile photo"
              className="mb-3"
            >
              {user?.hasImage && user.imageUrl ? (
                <Image source={{ uri: user.imageUrl }} className="h-20 w-20 rounded-full border-2 border-brown dark:border-orangeRed" />
              ) : (
                <View className="h-20 w-20 items-center justify-center rounded-full border-2 border-brown bg-brown/20 dark:border-orangeRed dark:bg-orangeRed/20">
                  <Text className="text-2xl font-bold text-brown dark:text-orangeRed">
                    {(user?.fullName || "CareFamily").trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
                  </Text>
                </View>
              )}
              <View className="absolute -bottom-1 -right-1 h-8 w-8 items-center justify-center rounded-full border border-white/70 bg-brown dark:bg-actionDark">
                <Text className="text-xl font-bold leading-6 text-white">+</Text>
              </View>
            </TouchableOpacity>
            <View className="flex-row items-center mb-0.5">
              <Text className="text-xl font-bold text-textLight dark:text-textDark mr-1">
                {user?.fullName || "Care Family Network"}
              </Text>
              <SymbolView name="checkmark.seal.fill" size={16} tintColor={iconColor} />
            </View>
            <Text className="text-xs text-mutedLight dark:text-mutedDark">
              {user?.primaryEmailAddress?.emailAddress}
            </Text>
            <View className="bg-brown/10 dark:bg-orangeRed/15 px-3 py-1 rounded-full mt-3">
              <Text className="text-xs font-bold text-brown dark:text-orangeRed">
                Verified CareFamily member
              </Text>
            </View>
            {photoSaving ? <ActivityIndicator className="mb-3" color={iconColor} /> : null}
            {photoOptionsVisible ? (
              <View className="mb-3 w-full rounded-2xl border border-surfaceBorderLight bg-white/35 p-2 dark:border-surfaceBorderDark dark:bg-white/5">
                <TouchableOpacity
                  onPress={() => void updateProfilePhoto()}
                  accessibilityRole="button"
                  className="rounded-xl px-3 py-3"
                >
                  <Text className="text-sm font-bold text-brown dark:text-orangeRed">Update / Upload Photo</Text>
                </TouchableOpacity>
                {user?.hasImage ? (
                  <TouchableOpacity
                    onPress={() => void removeProfilePhoto()}
                    accessibilityRole="button"
                    className="rounded-xl border-t border-surfaceBorderLight px-3 py-3 dark:border-surfaceBorderDark"
                  >
                    <Text className="text-sm font-bold text-red-600 dark:text-red-400">Remove Photo</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}
            <View className="mt-4 w-full flex-row justify-center gap-3">
              <TouchableOpacity
                onPress={openDetailsEditor}
                accessibilityRole="button"
                className="self-center items-center justify-center rounded-xl bg-brown px-6 py-2 dark:bg-actionDark"
              >
                <Text className="text-xs font-bold text-white">Edit Details</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Member Details */}
          <View className="mb-6 w-full rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 shadow-md dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-xs font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark">
              Member Details
            </Text>
            <Text className="mt-2 text-xl font-bold text-textLight dark:text-textDark">
              {user?.fullName || "CareFamily member"}
            </Text>
            <View className="mt-3 flex-row flex-wrap gap-2">
              <Text className="rounded-full bg-brown/10 px-3 py-1 text-xs font-semibold text-brown dark:bg-orangeRed/15 dark:text-orangeRed">{isAvailable ? "Available" : "Unavailable"}</Text>
              <Text className="rounded-full bg-brown/10 px-3 py-1 text-xs font-semibold text-brown dark:bg-orangeRed/15 dark:text-orangeRed"> {Number(memberDetails?.rating_avg || 0).toFixed(1)} rating</Text>
              <Text className="rounded-full bg-brown/10 px-3 py-1 text-xs font-semibold text-brown dark:bg-orangeRed/15 dark:text-orangeRed">{memberDetails?.experience_years || 0} years experience</Text>
            </View>
            {!!memberDetails?.bio && (
              <Text className="mt-2 text-sm leading-5 text-textLight dark:text-textDark">
                {memberDetails.bio}
              </Text>
            )}
          </View>

          <TouchableOpacity
            onPress={toggleAvailability}
            disabled={isUpdatingAvailability}
            className="flex-row items-center justify-between bg-surfaceLight dark:bg-surfaceDark rounded-2xl p-4 border mb-6 border-surfaceBorderLight dark:border-surfaceBorderDark"
          >
            <View className="flex-1 mr-4">
              <Text className="font-bold text-textLight dark:text-textDark">
                Available for new requests
              </Text>
              <Text className="text-xs text-mutedLight dark:text-mutedDark mt-1">
                {isAvailable
                  ? "Users can find and book you nearby."
                  : "You are hidden from new search results."}
              </Text>
            </View>
            <View
              className={`w-14 h-8 rounded-full p-1 ${isAvailable ? "bg-green-500" : "bg-[#8E939C]/40"}`}
            >
              <View
                className={`h-6 w-6 rounded-full bg-white ${isAvailable ? "ml-6" : "ml-0"}`}
              />
            </View>
          </TouchableOpacity>

          {/* Settings Sections */}
          {sections.map((section, sIdx) => (
            <View key={sIdx} className="mb-5">
              <Text className="text-xs font-bold uppercase tracking-wider text-mutedLight dark:text-mutedDark mb-2 px-1">
                {section.title}
              </Text>
              <View className="bg-surfaceLight dark:bg-surfaceDark rounded-2xl border overflow-hidden shadow-md border-surfaceBorderLight dark:border-surfaceBorderDark">
                {section.items.map((item, iIdx) => (
                  <TouchableOpacity
                    key={iIdx}
                    onPress={() => item.key === "manage-services"
                      ? setManageServicesVisible(true)
                      : item.key === "support"
                        ? router.push("/(root)/(careFamily)/help")
                        : router.push({ pathname: "/(root)/(careFamily)/careProfileDetails", params: { section: item.key } })}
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
                        <SymbolView name={item.icon as any} size={18} tintColor={iconColor} />
                      </View>
                      <View className="ml-3 min-w-0 flex-1">
                        <Text className="text-sm font-semibold text-textLight dark:text-textDark">{item.label}</Text>
                        <Text numberOfLines={1} className="mt-0.5 text-xs text-mutedLight dark:text-mutedDark">{item.detail}</Text>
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
            <SymbolView name="rectangle.portrait.and.arrow.right" size={16} tintColor={colorScheme === "dark" ? "#F87171" : "#DC2626"} />
            <Text className="text-red-600 dark:text-red-400 font-bold text-sm">
              {"  "}Sign Out
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </Animated.View>
      {user?.id && <ManageServicesPricing caretakerId={user.id} visible={manageServicesVisible} onClose={() => setManageServicesVisible(false)} onSaved={() => {}} />}
      <Modal visible={editVisible} transparent animationType="slide" onRequestClose={() => setEditVisible(false)}>
        <SafeAreaView className="flex-1 justify-end bg-black/45" edges={["top"]}>
          <Pressable className="absolute inset-0" onPress={() => setEditVisible(false)} accessibilityLabel="Close details editor" />
          <View className="max-h-[92%] rounded-t-3xl border border-surfaceBorderLight bg-surfaceLight dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <ScrollView contentContainerClassName="px-5 pb-8 pt-5" keyboardShouldPersistTaps="handled">
              <View className="mb-4 flex-row items-center justify-between">
                <Text className="text-xl font-bold text-textLight dark:text-textDark">Edit Provider Details</Text>
                <TouchableOpacity onPress={() => setEditVisible(false)} accessibilityRole="button">
                  <Text className="font-bold text-brown dark:text-orangeRed">Cancel</Text>
                </TouchableOpacity>
              </View>
              {([
                ["bio", "About you"],
                ["experience", "Years of experience"],
                ["rate", "Hourly rate"],
                ["address", "Address"],
                ["city", "City"],
                ["state", "State"],
              ] as const).map(([key, label]) => (
                <View key={key} className="mb-3">
                  <Text className="mb-1 text-xs font-semibold text-mutedLight dark:text-mutedDark">{label}</Text>
                  <TextInput
                    value={detailsDraft[key]}
                    onChangeText={(value) => setDetailsDraft((current) => ({ ...current, [key]: value }))}
                    keyboardType={key === "experience" || key === "rate" ? "decimal-pad" : "default"}
                    multiline={key === "bio"}
                    className="min-h-12 rounded-xl border border-surfaceBorderLight bg-white/40 px-3 py-3 text-sm text-textLight dark:border-surfaceBorderDark dark:bg-white/5 dark:text-textDark"
                    placeholder={label}
                    placeholderTextColor="#8E939C"
                  />
                </View>
              ))}
              <View className="mb-4">
                <Text className="mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">Services / skills (choose from the list)</Text>
                <View className="flex-row flex-wrap gap-2">
                  {SERVICE_CATALOG.map((service) => {
                    const selected = detailsDraft.skills.split(",").map((skill) => skill.trim()).includes(service.name);
                    return (
                      <TouchableOpacity
                        key={service.name}
                        onPress={() => setDetailsDraft((current) => {
                          const selectedSkills = current.skills.split(",").map((skill) => skill.trim()).filter(Boolean);
                          const nextSkills = selectedSkills.includes(service.name)
                            ? selectedSkills.filter((skill) => skill !== service.name)
                            : [...selectedSkills, service.name];
                          return { ...current, skills: nextSkills.join(", ") };
                        })}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        className={`rounded-full border px-3 py-2 ${selected ? "border-brown bg-brown/15 dark:border-orangeRed dark:bg-orangeRed/20" : "border-surfaceBorderLight bg-white/30 dark:border-surfaceBorderDark dark:bg-white/5"}`}
                      >
                        <Text className={`text-xs font-semibold ${selected ? "text-brown dark:text-orangeRed" : "text-textLight dark:text-textDark"}`}>{service.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
              <TouchableOpacity onPress={() => void saveDetails()} disabled={savingDetails} accessibilityRole="button" className="items-center rounded-xl bg-brown py-3.5 dark:bg-actionDark">
                <Text className="text-base font-bold text-white">{savingDetails ? "Saving..." : "Save Details"}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
