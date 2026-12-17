import { GradientBackdrop } from "@/components/GradientBackdrop";
import { OnboardingIllustration } from "@/components/OnboardingIllustration";
import { useGpsLocation } from "@/hooks/useGpsLocation";
import { useSupabase } from "@/hooks/useSupabase";
import { USER_STEP_ILLUSTRATIONS } from "@/lib/onboardingIllustrations";
import {
  UserOnboardingFormValues,
  userOnboardingSchema,
} from "@/lib/schemas/onboarding";
import { useUser } from "@clerk/expo";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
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

const TOTAL_STEPS = 4;

const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];

const POPULAR_LANGUAGES = [
  "English",
  "Hindi",
  "Punjabi",
  "Bengali",
  "Gujarati",
  "Marathi",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
];

const localPhoneDigits = (phone?: string | null) =>
  phone?.replace(/\D/g, "").slice(-10) || "";

export default function UserOnboardingScreen() {
  const { user } = useUser();
  const supabase = useSupabase();
  const router = useRouter();

  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const placeholderColor = isDark ? "#FDF6E9" : "#191828";

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const defaultFullName =
    user?.fullName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "";

  const {
    control,
    handleSubmit,
    trigger,
    setValue,
    formState: { errors: formErrors },
  } = useForm<UserOnboardingFormValues>({
    resolver: zodResolver(userOnboardingSchema) as any,
    mode: "onBlur",
    defaultValues: {
      fullName: defaultFullName,
      phone: localPhoneDigits(user?.primaryPhoneNumber?.phoneNumber),
      altPhone: "",
      gender: "Prefer not to say",
      preferredLanguage: "English",
      emergencyName: "",
      emergencyPhone: "",
      addressLine: "",
      landmark: "",
      city: "",
      state: "",
      pincode: "",
      elderName: "",
      elderAge: "",
      elderGender: "Female",
      elderBloodGroup: "O+",
      elderMobility: "Walks Independently",
      medicalConditions: "",
      allergies: "",
      doctorName: "",
      doctorPhone: "",
      hasLift: false,
      hasCCTV: false,
      hasPets: false,
      accessInstructions: "",
      isBookingForElder: true,
      linkRegisteredElder: false,
      elderRegisteredEmail: "",
      linkedElderProfileId: "",
    },
  });

  const selectedGender = useWatch({ control, name: "gender" });
  const selectedLanguage = useWatch({ control, name: "preferredLanguage" });
  const selectedElderGender = useWatch({ control, name: "elderGender" });
  const isBookingForElder = useWatch({ control, name: "isBookingForElder" });
  const linkRegisteredElder = useWatch({ control, name: "linkRegisteredElder" });

  interface LinkedElderProfile {
    id: string;
    full_name: string;
    email?: string | null;
    phone?: string | null;
    gender?: string | null;
  }

  const [linkedElderProfile, setLinkedElderProfile] = useState<LinkedElderProfile | null>(null);
  const [isSearchingElder, setIsSearchingElder] = useState(false);
  const [elderSearchFeedback, setElderSearchFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleSearchElderByEmail = async () => {
    setElderSearchFeedback(null);
    const rawEmail = (control._formValues.elderRegisteredEmail || "").trim().toLowerCase();

    if (!rawEmail) {
      setElderSearchFeedback({
        type: "error",
        message: "Please enter your parent's/elder's registered email address.",
      });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(rawEmail)) {
      setElderSearchFeedback({
        type: "error",
        message: "Please enter a valid email format (e.g. parent@example.com).",
      });
      return;
    }

    const myEmail = user?.primaryEmailAddress?.emailAddress?.toLowerCase();
    if (myEmail && rawEmail === myEmail) {
      setElderSearchFeedback({
        type: "error",
        message: "This is your own registered email. Please enter the email of the elder/parent you are booking for.",
      });
      return;
    }

    setIsSearchingElder(true);
    try {
      let foundUser: LinkedElderProfile | null = null;

      // 1. Call secure RPC function with p_email (bypasses RLS safely via SECURITY DEFINER)
      let { data: rpcData, error: rpcError } = await supabase.rpc(
        "find_profile_by_email",
        { p_email: rawEmail }
      );

      // Fallback in case the function was created with search_email parameter
      if (rpcError && (rpcError.message?.includes("search_email") || rpcError.code === "PGRST202")) {
        const retry = await supabase.rpc("find_profile_by_email", {
          search_email: rawEmail,
        });
        if (!retry.error && retry.data) {
          rpcData = retry.data;
          rpcError = null;
        }
      }

      const elder = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (elder && elder.id) {
        foundUser = elder;
      }

      // 2. If no RPC result or RPC not installed, fallback to direct query if permitted
      if (!foundUser && rpcError && rpcError.code === "PGRST202") {
        const { data: queryData, error: queryError } = await supabase
          .from("profiles")
          .select("id, full_name, email, phone, gender")
          .ilike("email", rawEmail)
          .maybeSingle();

        if (queryError) {
          const msg = queryError.message || "";
          if (queryError.code === "42501" || msg.toLowerCase().includes("permission denied")) {
            throw new Error(
              "Permission denied on 'profiles' table. Please run the 'find_profile_by_email' function in your Supabase SQL Editor."
            );
          }
          throw queryError;
        }

        foundUser = queryData;
      }

      if (!foundUser) {
        setLinkedElderProfile(null);
        setValue("linkedElderProfileId", "");
        setElderSearchFeedback({
          type: "error",
          message: `No registered account found for "${rawEmail}". Please make sure your elder has signed up with this email, or proceed by entering their details manually.`,
        });
        return;
      }

      setLinkedElderProfile(foundUser);
      setValue("linkedElderProfileId", foundUser.id);
      setValue("elderRegisteredEmail", foundUser.email || rawEmail);

      // Auto-populate elder name and gender if available
      if (!control._formValues.elderName || control._formValues.elderName.trim() === "") {
        setValue("elderName", foundUser.full_name);
      }
      if (foundUser.gender && ["Female", "Male", "Other"].includes(foundUser.gender)) {
        setValue("elderGender", foundUser.gender);
      }

      setElderSearchFeedback({
        type: "success",
        message: `Registered CareNest profile found and linked for ${foundUser.full_name}!`,
      });
    } catch (err: any) {
      console.warn("Elder profile search notice:", err);
      setElderSearchFeedback({
        type: "error",
        message:
          err?.message ||
          "Failed to fetch elder profile. Please verify the 'find_profile_by_email' function in Supabase.",
      });
    } finally {
      setIsSearchingElder(false);
    }
  };

  const handleClearLinkedElder = () => {
    setLinkedElderProfile(null);
    setValue("linkedElderProfileId", "");
    setValue("elderRegisteredEmail", "");
    setElderSearchFeedback(null);
  };

  const { isLocating, locationError, locationSuccess, fetchAddressFromGps } =
    useGpsLocation();

  const hasAutoFetchedLocation = useRef(false);

  const handleApplyGpsLocation = useCallback(async () => {
    const res = await fetchAddressFromGps();
    if (res) {
      setGpsCoords(res.coords ?? null);
      if (res.addressLine) {
        setValue("addressLine", res.addressLine, { shouldValidate: true });
      }
      if (res.landmark) {
        setValue("landmark", res.landmark, { shouldValidate: true });
      }
      if (res.city) {
        setValue("city", res.city, { shouldValidate: true });
      }
      if (res.state) {
        setValue("state", res.state, { shouldValidate: true });
      }
      if (res.pincode) {
        setValue("pincode", res.pincode, { shouldValidate: true });
      }
    }
  }, [fetchAddressFromGps, setValue]);

  // Automatically fetch GPS location when reaching Step 2 (Address Filling)
  useEffect(() => {
    if (currentStep === 2 && !hasAutoFetchedLocation.current) {
      hasAutoFetchedLocation.current = true;
      handleApplyGpsLocation();
    }
  }, [currentStep, handleApplyGpsLocation]);

  const nextStep = async () => {
    setGeneralError(null);
    let stepValid = false;

    if (currentStep === 1) {
      stepValid = await trigger([
        "fullName",
        "phone",
        "altPhone",
        "gender",
        "preferredLanguage",
        "emergencyName",
        "emergencyPhone",
      ]);
    } else if (currentStep === 2) {
      stepValid = await trigger(["addressLine", "city", "state", "pincode"]);
    } else if (currentStep === 3) {
      stepValid = await trigger([
        "elderName",
        "elderAge",
        "elderGender",
        "elderMobility",
        ...(linkRegisteredElder ? ["elderRegisteredEmail" as const] : []),
      ]);
    }

    if (stepValid && currentStep < TOTAL_STEPS) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const prevStep = () => {
    setGeneralError(null);
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const completeOnboarding = async (data: UserOnboardingFormValues) => {
    if (!user) return;
    setIsSubmitting(true);
    setGeneralError(null);

    try {
      const userId = user.id;

      // 1. Upsert Profile to Supabase
      const { error: profileError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: userId,
            role: "family",
            full_name: data.fullName,
            phone: data.phone,
            alt_phone: data.altPhone || null,
            email: user.primaryEmailAddress?.emailAddress || null,
            avatar_url: user.imageUrl || null,
            gender: data.gender,
            preferred_language: data.preferredLanguage,
            address_line: data.addressLine,
            city: data.city,
            state: data.state,
            pincode: data.pincode,
            latitude: gpsCoords?.latitude ?? null,
            longitude: gpsCoords?.longitude ?? null,
            emergency_name: data.emergencyName,
            emergency_phone: data.emergencyPhone,
            onboarding_done: true,
          },
          { onConflict: "id" },
        );

      if (profileError) {
        console.error("Supabase profiles upsert error:", profileError);
        throw new Error(`Profile setup failed: ${profileError.message}`);
      }

      // 2. Insert primary address
      const { error: addressError } = await supabase
        .from("addresses")
        .insert({
          user_id: userId,
          label: "Home",
          address_line: data.addressLine,
          landmark: data.landmark || null,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          latitude: gpsCoords?.latitude ?? null,
          longitude: gpsCoords?.longitude ?? null,
          is_default: true,
        });

      if (addressError) {
        console.error("Supabase addresses insert error:", addressError);
        throw new Error(`Address setup failed: ${addressError.message}`);
      }

      // 3. Insert Elder record
      const { data: elderRecord, error: elderError } = await supabase
        .from("elders")
        .insert({
          family_id: userId,
          full_name: data.elderName,
          age: parseInt(data.elderAge, 10) || null,
          gender: data.elderGender,
          blood_group: data.elderBloodGroup || null,
          mobility: data.elderMobility,
          medical_conditions: data.medicalConditions || null,
          allergies: data.allergies || null,
          doctor_name: data.doctorName || null,
          doctor_phone: data.doctorPhone || null,
        })
        .select()
        .single();

      if (elderError) {
        console.error("Supabase elders insert error:", elderError);
        throw new Error(`Elder details setup failed: ${elderError.message}`);
      }

      // 4. Insert careFamily group record
      const careFamilyName = `${data.elderName}'s Care Nest`;
      const { data: careFamilyRecord, error: careFamilyError } = await supabase
        .from("carefamily")
        .insert({
          name: careFamilyName,
          elder_id: elderRecord?.id || null,
          created_by: userId,
          address_line: data.addressLine,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          latitude: gpsCoords?.latitude ?? null,
          longitude: gpsCoords?.longitude ?? null,
          has_lift: data.hasLift,
          has_cctv: data.hasCCTV,
          has_pets: data.hasPets,
          access_instructions: data.accessInstructions || null,
        })
        .select()
        .single();

      if (careFamilyError) {
        console.error("Supabase carefamily insert error:", careFamilyError);
        throw new Error(`Care family setup failed: ${careFamilyError.message}`);
      }

      // 5. Link family member and registered elder in carefamily_members table
      const careFamilyId = careFamilyRecord?.id;
      if (careFamilyId) {
        // Current user as family sponsor / owner
        const { error: memberOwnerError } = await supabase
          .from("carefamily_members")
          .upsert(
            {
              carefamily_id: careFamilyId,
              user_id: userId,
              role: "owner",
            },
            { onConflict: "carefamily_id,user_id" },
          );

        if (memberOwnerError) {
          console.error("Supabase carefamily_members owner error:", memberOwnerError);
          throw new Error(`Care family owner link failed: ${memberOwnerError.message}`);
        }

        // If registered elder was linked, add them with role "elder"
        if (linkedElderProfile?.id) {
          const { error: memberElderError } = await supabase
            .from("carefamily_members")
            .upsert(
              {
                carefamily_id: careFamilyId,
                user_id: linkedElderProfile.id,
                role: "elder",
              },
              { onConflict: "carefamily_id,user_id" },
            );

          if (memberElderError) {
            console.error("Supabase carefamily_members elder error:", memberElderError);
            throw new Error(`Elder member link failed: ${memberElderError.message}`);
          }
        }
      }

      // 6. Update Clerk User Metadata
      await user.update({
        unsafeMetadata: {
          ...user.unsafeMetadata,
          role: "user",
          onboarding_done: true,
          phone: data.phone,
          city: data.city,
          isBookingForElder: data.isBookingForElder,
          linkedElderId: linkedElderProfile?.id || null,
          linkedElderEmail: linkedElderProfile?.email || null,
          linkedElderName: linkedElderProfile?.full_name || null,
        },
      });

      router.replace("/(root)/(user)/(tabs)/(main)/home");
    } catch (err: any) {
      console.error("Onboarding submission catch:", err);
      setGeneralError(
        err?.message ||
          "Unable to complete onboarding. Please check your network and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    Alert.alert(
      "Skip Onboarding?",
      "You can complete your elder care details later from your Profile tab.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Skip & Continue",
          onPress: async () => {
            if (user) {
              await user.update({
                unsafeMetadata: {
                  ...user.unsafeMetadata,
                  role: "user",
                  onboarding_done: true,
                },
              });
            }
            router.replace("/(root)/(user)/(tabs)/(main)/home");
          },
        },
      ],
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-transparent"
    >
      <GradientBackdrop />
      <StatusBar style="auto" />
      <ScrollView
        contentContainerClassName="flex-grow"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
      >
        <OnboardingIllustration
          source={USER_STEP_ILLUSTRATIONS[currentStep - 1]}
          preloadSources={USER_STEP_ILLUSTRATIONS}
          accessibilityLabel="Elder care onboarding illustration"
          errorLogPrefix="Unable to load elder care onboarding GIF:"
        />

        <View className="mx-4 mt-2 rounded-3xl border border-surfaceBorderLight bg-surfaceLight px-5 py-6 dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <View className="flex-row gap-2 mb-5">
            {Array.from({ length: TOTAL_STEPS }, (_, index) => (
              <View
                key={index}
                className={`h-1.5 flex-1 rounded-full ${
                  index < currentStep
                    ? "bg-brown dark:bg-orangeRed"
                    : "bg-brown/15 dark:bg-orangeRed/20"
                }`}
              />
            ))}
          </View>
          {/* Bold Header Badge */}
          <View className="self-center px-4 py-1.5 rounded-full bg-brown/10 dark:bg-orangeRed/15 border border-brown/30 dark:border-orangeRed/40 mb-3">
            <Text className="text-xs font-extrabold text-brown dark:text-orangeRed tracking-widest uppercase">
              ElderCare Setup
            </Text>
          </View>

          {/* Main Bold Heading Above Form */}
          <Text className="text-3xl font-extrabold text-textLight dark:text-textDark mb-1 leading-tight text-center">
            {currentStep === 1 && "Complete Your Profile"}
            {currentStep === 2 && "Care Delivery Address"}
            {currentStep === 3 && "Elder Profile & Care Details"}
            {currentStep === 4 && "Household & Environment"}
          </Text>

          <Text className="text-base font-semibold text-mutedLight dark:text-mutedDark mb-5 text-center">
            Step{" "}
            <Text className="font-extrabold text-brown dark:text-orangeRed">
              {currentStep}
            </Text>{" "}
            of {TOTAL_STEPS} •{" "}
            <Text className="font-bold text-textLight dark:text-textDark">
              {currentStep === 1 && "Personal & Emergency Info"}
              {currentStep === 2 && "Home & Arrival Location"}
              {currentStep === 3 && "Family Link & Health Profile"}
              {currentStep === 4 && "Access & Safety Instructions"}
            </Text>
          </Text>

          {currentStep === 1 && (
            <TouchableOpacity
              onPress={() => router.push("/(root)/(user)/joinCircleOnboarding")}
              className="mb-5 items-center rounded-2xl border border-brown/30 dark:border-orangeRed/40 px-4 py-3"
            >
              <Text className="font-bold text-brown dark:text-orangeRed">Joining someone else’s care circle?</Text>
              <Text className="mt-1 text-center text-xs text-mutedLight dark:text-mutedDark">Use their code without setting up a second elder profile.</Text>
            </TouchableOpacity>
          )}

          {generalError && (
            <Text className="text-red-500 text-center text-sm font-medium mb-3">
              {generalError}
            </Text>
          )}

          {/* ---------------- STEP 1: Personal Info ---------------- */}
          {currentStep === 1 && (
            <View>
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-2 px-1">
                Personal Details
              </Text>
              <Controller
                name="fullName"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Full Name"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    autoCapitalize="words"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.fullName && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.fullName.message}
                </Text>
              )}

              <View className="flex-row gap-2 mb-1 justify-center">
                <View className="flex-1">
                  <Controller
                    name="phone"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="Mobile Number"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, 10))}
                        onBlur={onBlur}
                        maxLength={10}
                        keyboardType="phone-pad"
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                  {formErrors.phone && (
                    <Text className="text-red-500 text-xs px-2 mb-2">
                      {formErrors.phone.message}
                    </Text>
                  )}
                </View>

                <View className="flex-1">
                  <Controller
                    name="altPhone"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="Alt Phone (Optional)"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, 10))}
                        onBlur={onBlur}
                        maxLength={10}
                        keyboardType="phone-pad"
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                  {formErrors.altPhone && (
                    <Text className="text-red-500 text-xs px-2 mb-2">
                      {formErrors.altPhone.message}
                    </Text>
                  )}
                </View>
              </View>

              {/* Gender Selection */}
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-3 mb-1.5 px-1">
                Gender
              </Text>
              <View className="flex-row flex-wrap gap-2 mb-2 justify-center">
                {GENDERS.map((g) => {
                  const isSelected = selectedGender === g;
                  return (
                    <TouchableOpacity
                      key={g}
                      onPress={() =>
                        setValue("gender", g, { shouldValidate: true })
                      }
                      className={`px-4 py-2.5 rounded-full border items-center ${
                        isSelected
                          ? "bg-brown dark:bg-actionDark border-brown dark:border-orangeRed"
                          : "border-brown/40 dark:border-orangeRed/40 bg-transparent"
                      }`}
                    >
                      <Text
                        className={`text-xs ${
                          isSelected
                            ? "text-textDark font-extrabold"
                            : "text-textLight dark:text-textDark font-medium"
                        }`}
                      >
                        {g} {isSelected ? "✓" : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {formErrors.gender && (
                <Text className="text-red-500 text-xs px-2 mb-2 text-center">
                  {formErrors.gender.message}
                </Text>
              )}

              {/* Preferred Language Selection */}
              <View className="flex-row items-center justify-between mt-3 mb-1 px-1">
                <Text className="text-sm font-extrabold text-textLight dark:text-textDark">
                  Preferred Language
                </Text>
                {selectedLanguage && (
                  <Text className="text-xs font-semibold text-brown dark:text-orangeRed">
                    Active: {selectedLanguage}
                  </Text>
                )}
              </View>

              <Text className="text-xs text-mutedLight dark:text-mutedDark mb-2 px-1">
                Select your preferred language from the list below:
              </Text>

              <View className="flex-row flex-wrap gap-1.5 justify-center mb-2.5">
                {POPULAR_LANGUAGES.map((lang) => {
                  const isSelected = selectedLanguage === lang;
                  return (
                    <TouchableOpacity
                      key={lang}
                      onPress={() =>
                        setValue("preferredLanguage", lang, {
                          shouldValidate: true,
                        })
                      }
                      className={`px-3.5 py-1.5 rounded-full border ${
                        isSelected
                          ? "bg-brown dark:bg-actionDark border-brown dark:border-orangeRed"
                          : "border-brown/40 dark:border-orangeRed/40 bg-transparent"
                      }`}
                    >
                      <Text
                        className={`text-xs ${
                          isSelected
                            ? "text-textDark font-extrabold"
                            : "text-textLight dark:text-textDark font-medium"
                        }`}
                      >
                        {lang} {isSelected ? "✓" : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Controller
                name="preferredLanguage"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Or type custom language..."
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.preferredLanguage && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.preferredLanguage.message}
                </Text>
              )}

              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-4 mb-2 px-1">
                Emergency Contact Information
              </Text>

              <Controller
                name="emergencyName"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Emergency Contact Name"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    autoCapitalize="words"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.emergencyName && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.emergencyName.message}
                </Text>
              )}

              <Controller
                name="emergencyPhone"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Emergency Contact Phone"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, 10))}
                    onBlur={onBlur}
                    maxLength={10}
                    keyboardType="phone-pad"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.emergencyPhone && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.emergencyPhone.message}
                </Text>
              )}
            </View>
          )}

          {/* ---------------- STEP 2: Address ---------------- */}
          {currentStep === 2 && (
            <View>
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-2 px-1">
                Care Delivery Address
              </Text>

              {/* GPS Location Auto-Fetch Card */}
              <TouchableOpacity
                onPress={handleApplyGpsLocation}
                disabled={isLocating}
                className="flex-row items-center justify-between p-4 mb-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark border shadow-sm border-surfaceBorderLight dark:border-surfaceBorderDark"
              >
                <View className="flex-row items-center flex-1 mr-2">
                  <View className="w-10 h-10 rounded-full bg-brown/15 dark:bg-orangeRed/20 items-center justify-center mr-3">
                    {isLocating ? (
                      <ActivityIndicator
                        size="small"
                        color={isDark ? "#eb6b31" : "#5B3E31"}
                      />
                    ) : (
                      <Text className="text-lg">📍</Text>
                    )}
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-extrabold text-textLight dark:text-textDark">
                      {isLocating
                        ? "Detecting GPS Location..."
                        : locationSuccess
                          ? "Location Detected via GPS ✓"
                          : "Auto-Fill Address via GPS"}
                    </Text>
                    <Text className="text-xs text-mutedLight dark:text-mutedDark">
                      {isLocating
                        ? "Fetching coordinates and reverse-geocoding..."
                        : locationSuccess
                          ? "Tap to re-detect your current GPS position"
                          : "Tap to automatically detect your house & area"}
                    </Text>
                  </View>
                </View>
                <View className="px-3 py-1.5 rounded-full bg-brown dark:bg-actionDark">
                  <Text className="text-xs font-bold text-textDark">
                    {isLocating
                      ? "Detecting..."
                      : locationSuccess
                        ? "Refresh"
                        : "Detect"}
                  </Text>
                </View>
              </TouchableOpacity>

              {locationError && (
                <View className="p-3 mb-3 rounded-xl bg-red-500/10 border border-red-500/30">
                  <Text className="text-xs text-red-500 text-center font-medium">
                    ⚠️ {locationError}
                  </Text>
                </View>
              )}
              <Controller
                name="addressLine"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="House / Flat / Street Address"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.addressLine && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.addressLine.message}
                </Text>
              )}

              <Controller
                name="landmark"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Landmark (Optional)"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />

              <View className="flex-row gap-2 mb-1 justify-center">
                <View className="flex-1">
                  <Controller
                    name="city"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="City"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                  {formErrors.city && (
                    <Text className="text-red-500 text-xs px-2 mb-2">
                      {formErrors.city.message}
                    </Text>
                  )}
                </View>

                <View className="flex-1">
                  <Controller
                    name="state"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="State"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                  {formErrors.state && (
                    <Text className="text-red-500 text-xs px-2 mb-2">
                      {formErrors.state.message}
                    </Text>
                  )}
                </View>
              </View>

              <Controller
                name="pincode"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Postal / Pincode"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    keyboardType="numeric"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.pincode && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.pincode.message}
                </Text>
              )}
            </View>
          )}

          {/* ---------------- STEP 3: Elder Info ---------------- */}
          {currentStep === 3 && (
            <View>
              {/* Family Role & Elder Connection Section */}
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-1 px-1">
                Family Role & Elder Account Connection
              </Text>
              <Text className="text-xs text-mutedLight dark:text-mutedDark mb-3 px-1">
                Select who is managing this care booking:
              </Text>

              {/* Role Selection Buttons */}
              <View className="flex-row gap-2 mb-3.5">
                <TouchableOpacity
                  onPress={() => setValue("isBookingForElder", true)}
                  className={`flex-1 p-3.5 rounded-2xl border items-center ${
                    isBookingForElder
                      ? "bg-brown/20 dark:bg-[#1C3268] border-brown dark:border-orangeRed"
                      : "bg-surfaceLight dark:bg-surfaceDark border-brown/25 dark:border-orangeRed/35"
                  }`}
                >
                  <Text className="text-2xl mb-1">👨‍👩‍👧</Text>
                  <Text className="text-xs font-bold text-center text-textLight dark:text-textDark">
                    Booking for Parent / Elder
                  </Text>
                  <Text className="text-[10px] text-mutedLight dark:text-mutedDark text-center mt-0.5">
                    (Family Sponsor)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setValue("isBookingForElder", false);
                    setValue("linkRegisteredElder", false);
                    handleClearLinkedElder();
                    if (defaultFullName) {
                      setValue("elderName", defaultFullName);
                    }
                    if (selectedGender) {
                      setValue("elderGender", selectedGender);
                    }
                  }}
                  className={`flex-1 p-3.5 rounded-2xl border items-center ${
                    !isBookingForElder
                      ? "bg-brown/20 dark:bg-[#1C3268] border-brown dark:border-orangeRed"
                      : "bg-surfaceLight dark:bg-surfaceDark border-brown/25 dark:border-orangeRed/35"
                  }`}
                >
                  <Text className="text-2xl mb-1">🧓</Text>
                  <Text className="text-xs font-bold text-center text-textLight dark:text-textDark">
                    Booking for Myself
                  </Text>
                  <Text className="text-[10px] text-mutedLight dark:text-mutedDark text-center mt-0.5">
                    (Self Elder)
                  </Text>
                </TouchableOpacity>
              </View>

              {/* If booking for parent/elder: Option to link already registered elder profile */}
              {isBookingForElder && (
                <View className="mb-4">
                  <TouchableOpacity
                    onPress={() => {
                      const nextVal = !linkRegisteredElder;
                      setValue("linkRegisteredElder", nextVal);
                      if (!nextVal) {
                        handleClearLinkedElder();
                      }
                    }}
                    className="flex-row items-center justify-between border px-5 py-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark shadow-sm mb-3 border-surfaceBorderLight dark:border-surfaceBorderDark"
                  >
                    <View className="flex-1 mr-2">
                      <Text className="text-sm font-bold text-textLight dark:text-textDark">
                        Link Registered Elder Account
                      </Text>
                      <Text className="text-xs text-mutedLight dark:text-mutedDark mt-0.5">
                        {"Does your parent/elder already have an account on CareNest?"}
                      </Text>
                    </View>
                    <View
                      className={`px-3 py-1.5 rounded-full ${
                        linkRegisteredElder
                          ? "bg-brown dark:bg-actionDark"
                          : "bg-brown/15 dark:bg-orangeRed/15"
                      }`}
                    >
                      <Text
                        className={`text-xs font-extrabold ${
                          linkRegisteredElder
                            ? "text-textDark"
                            : "text-brown dark:text-orangeRed"
                        }`}
                      >
                        {linkRegisteredElder ? "YES ✓" : "NO"}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {linkRegisteredElder && (
                    <View className="p-4 rounded-2xl bg-surfaceLight dark:bg-surfaceDark border mb-2 border-surfaceBorderLight dark:border-surfaceBorderDark">
                      <Text className="text-xs font-bold text-textLight dark:text-textDark mb-1.5 px-0.5">
                        {"Elder's CareNest Registered Email"}
                      </Text>
                      <View className="flex-row gap-2 mb-2">
                        <Controller
                          name="elderRegisteredEmail"
                          control={control}
                          render={({ field: { onChange, onBlur, value } }) => (
                            <TextInput
                              placeholder="e.g. parent@example.com"
                              placeholderTextColor={placeholderColor}
                              value={value}
                              onChangeText={(text) => {
                                onChange(text);
                                if (linkedElderProfile) {
                                  setLinkedElderProfile(null);
                                  setValue("linkedElderProfileId", "");
                                }
                              }}
                              onBlur={onBlur}
                              keyboardType="email-address"
                              autoCapitalize="none"
                              className="flex-1 rounded-full border border-surfaceBorderLight bg-surfaceLight px-4 py-2.5 text-sm text-textLight placeholder:text-textLight/60 dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-textDark dark:placeholder:text-textDark/60"
                            />
                          )}
                        />
                        <TouchableOpacity
                          onPress={handleSearchElderByEmail}
                          disabled={isSearchingElder}
                          className="px-4 py-2.5 rounded-full bg-brown dark:bg-actionDark justify-center items-center"
                        >
                          {isSearchingElder ? (
                            <ActivityIndicator size="small" color="#FDF6E9" />
                          ) : (
                            <Text className="text-xs font-bold text-textDark">Find & Link</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                      {formErrors.elderRegisteredEmail && (
                        <Text className="text-red-500 text-xs px-2 mb-2">
                          {formErrors.elderRegisteredEmail.message}
                        </Text>
                      )}

                      {elderSearchFeedback && (
                        <View
                          className={`p-3 rounded-xl mb-2 ${
                            elderSearchFeedback.type === "success"
                              ? "bg-green-500/15 border border-green-500/30"
                              : "bg-red-500/15 border border-red-500/30"
                          }`}
                        >
                          <Text
                            className={`text-xs font-medium text-center ${
                              elderSearchFeedback.type === "success"
                                ? "text-green-600 dark:text-green-400"
                                : "text-red-500"
                            }`}
                          >
                            {elderSearchFeedback.message}
                          </Text>
                        </View>
                      )}

                      {linkedElderProfile && (
                        <View className="p-3.5 rounded-xl bg-brown/15 dark:bg-orangeRed/20 border border-brown/40 dark:border-orangeRed/50 mt-1">
                          <View className="flex-row items-center justify-between mb-1.5">
                            <View className="flex-row items-center">
                              <Text className="text-base mr-1.5">👤</Text>
                              <Text className="text-sm font-extrabold text-textLight dark:text-textDark">
                                {linkedElderProfile.full_name}
                              </Text>
                            </View>
                            <View className="px-2 py-0.5 rounded-full bg-green-500/20 border border-green-500/40">
                              <Text className="text-[10px] font-bold text-green-600 dark:text-green-400">
                                LINKED ✓
                              </Text>
                            </View>
                          </View>

                          <Text className="text-xs text-mutedLight dark:text-mutedDark">
                            ✉️ {linkedElderProfile.email || "Email verified"}
                          </Text>
                          {linkedElderProfile.phone && (
                            <Text className="text-xs text-mutedLight dark:text-mutedDark mt-0.5">
                              📞 {linkedElderProfile.phone}
                            </Text>
                          )}

                          <TouchableOpacity
                            onPress={handleClearLinkedElder}
                            className="mt-2.5 self-start"
                          >
                            <Text className="text-xs font-bold text-red-500 underline">
                              Unlink / Change Email
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}

              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-2 px-1">
                Elder Demographics & Mobility
              </Text>
              <Controller
                name="elderName"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Elder Full Name"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    autoCapitalize="words"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.elderName && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.elderName.message}
                </Text>
              )}

              <View className="flex-row gap-2 mb-1 justify-center">
                <View className="flex-1">
                  <Controller
                    name="elderAge"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="Age (e.g. 74)"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        keyboardType="numeric"
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                  {formErrors.elderAge && (
                    <Text className="text-red-500 text-xs px-2 mb-2">
                      {formErrors.elderAge.message}
                    </Text>
                  )}
                </View>

                <View className="flex-1">
                  <View className="flex-row gap-1 justify-center pt-1">
                    {["Female", "Male", "Other"].map((g) => {
                      const selected = selectedElderGender === g;
                      return (
                        <TouchableOpacity
                          key={g}
                          onPress={() =>
                            setValue("elderGender", g, { shouldValidate: true })
                          }
                          className={`flex-1 py-3 items-center rounded-full border ${
                            selected
                              ? "bg-brown dark:bg-actionDark border-brown dark:border-orangeRed"
                              : "border-brown/40 dark:border-orangeRed/40 bg-transparent"
                          }`}
                        >
                          <Text
                            className={`text-xs ${
                              selected
                                ? "text-textDark font-bold"
                                : "text-textLight dark:text-textDark"
                            }`}
                          >
                            {g}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              <View className="flex-row gap-2 mb-1 justify-center">
                <View className="flex-1">
                  <Controller
                    name="elderBloodGroup"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="Blood Group (e.g. O+)"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                </View>

                <View className="flex-1">
                  <Controller
                    name="elderMobility"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="Mobility Level"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                  {formErrors.elderMobility && (
                    <Text className="text-red-500 text-xs px-2 mb-2">
                      {formErrors.elderMobility.message}
                    </Text>
                  )}
                </View>
              </View>

              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-4 mb-2 px-1">
                Health Diagnoses, Allergies & Doctor
              </Text>

              <Controller
                name="medicalConditions"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Medical Diagnoses / Conditions (Optional)"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />

              <Controller
                name="allergies"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Known Allergies (Optional)"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />

              <View className="flex-row gap-2 mb-1 justify-center">
                <View className="flex-1">
                  <Controller
                    name="doctorName"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="Doctor's Name"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                </View>

                <View className="flex-1">
                  <Controller
                    name="doctorPhone"
                    control={control}
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        placeholder="Doctor's Phone"
                        placeholderTextColor={placeholderColor}
                        value={value}
                        onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, 10))}
                        onBlur={onBlur}
                        maxLength={10}
                        keyboardType="phone-pad"
                        className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                      />
                    )}
                  />
                  {formErrors.doctorPhone && (
                    <Text className="text-red-500 text-xs px-2 mb-2">
                      {formErrors.doctorPhone.message}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          )}

          {/* ---------------- STEP 4: Household & Safety ---------------- */}
          {currentStep === 4 && (
            <View>
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-3 px-1">
                Household Environment & Accessibility
              </Text>
              {/* Toggles in clean pill format */}
              <Controller
                name="hasLift"
                control={control}
                render={({ field: { onChange, value } }) => (
                  <TouchableOpacity
                    onPress={() => onChange(!value)}
                    className="flex-row items-center justify-between border px-5 py-3.5 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] rounded-full mb-3"
                  >
                    <Text className="text-textLight dark:text-textDark font-semibold">
                      Elevator / Lift in Building
                    </Text>
                    <Text
                      className={`font-bold ${
                        value
                          ? "text-brown dark:text-orangeRed"
                          : "text-mutedLight dark:text-mutedDark"
                      }`}
                    >
                      {value ? "YES ✓" : "NO"}
                    </Text>
                  </TouchableOpacity>
                )}
              />

              <Controller
                name="hasCCTV"
                control={control}
                render={({ field: { onChange, value } }) => (
                  <TouchableOpacity
                    onPress={() => onChange(!value)}
                    className="flex-row items-center justify-between border px-5 py-3.5 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] rounded-full mb-3"
                  >
                    <Text className="text-textLight dark:text-textDark font-semibold">
                      CCTV / Security Camera
                    </Text>
                    <Text
                      className={`font-bold ${
                        value
                          ? "text-brown dark:text-orangeRed"
                          : "text-mutedLight dark:text-mutedDark"
                      }`}
                    >
                      {value ? "YES ✓" : "NO"}
                    </Text>
                  </TouchableOpacity>
                )}
              />

              <Controller
                name="hasPets"
                control={control}
                render={({ field: { onChange, value } }) => (
                  <TouchableOpacity
                    onPress={() => onChange(!value)}
                    className="flex-row items-center justify-between border px-5 py-3.5 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] rounded-full mb-3"
                  >
                    <Text className="text-textLight dark:text-textDark font-semibold">
                      Friendly Pets in Home
                    </Text>
                    <Text
                      className={`font-bold ${
                        value
                          ? "text-brown dark:text-orangeRed"
                          : "text-mutedLight dark:text-mutedDark"
                      }`}
                    >
                      {value ? "YES ✓" : "NO"}
                    </Text>
                  </TouchableOpacity>
                )}
              />

              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-2 mb-2 px-1">
                Access & Entry Instructions
              </Text>

              <Controller
                name="accessInstructions"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Gate / Entry Code / Bell Instructions"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
            </View>
          )}

          {/* Action Button styled identically to Sign Up / Sign In */}
          {currentStep < TOTAL_STEPS ? (
            <TouchableOpacity
              onPress={nextStep}
              className="w-2/3 bg-brown self-center dark:bg-actionDark border border-surfaceBorderLight dark:border-surfaceBorderDark py-4 rounded-full justify-center items-center mt-4 mb-4"
            >
              <Text className="text-lg font-bold text-white">
                Continue to Step {currentStep + 1}
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => handleSubmit(completeOnboarding as any)()}
              disabled={isSubmitting}
              className="w-2/3 bg-brown self-center dark:bg-actionDark border border-surfaceBorderLight dark:border-surfaceBorderDark py-4 rounded-full justify-center items-center mt-4 mb-4"
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FDF6E9" />
              ) : (
                <Text className="text-lg font-bold text-white">
                  Complete Setup
                </Text>
              )}
            </TouchableOpacity>
          )}

          {/* Bottom actions: Previous Step and Skip */}
          <View className="flex-row justify-center items-center gap-6 mt-2">
            {currentStep > 1 && (
              <TouchableOpacity onPress={prevStep}>
                <Text className="text-sm text-mutedLight dark:text-mutedDark underline">
                  Back to Previous Step
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity onPress={handleSkip}>
              <Text className="text-sm font-semibold text-blue-400">
                Skip for now
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
