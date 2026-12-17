import { GradientBackdrop } from "@/components/GradientBackdrop";
import { OnboardingIllustration } from "@/components/OnboardingIllustration";
import { useGpsLocation } from "@/hooks/useGpsLocation";
import { useSupabase } from "@/hooks/useSupabase";
import { CARE_FAMILY_STEP_ILLUSTRATIONS } from "@/lib/onboardingIllustrations";
import { SERVICE_CATALOG } from "@/lib/serviceCatalog";
import {
    CareFamilyOnboardingFormValues,
    careFamilyOnboardingSchema,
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

const TOTAL_STEPS = 3;

const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];

const POPULAR_LANGUAGES = [
  "English",
  "Hindi",
  "Spanish",
  "French",
  "Punjabi",
  "Bengali",
  "Gujarati",
  "Marathi",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "German",
  "Arabic",
];

const AVAILABLE_SERVICES = SERVICE_CATALOG.map((service, index) => ({
  id: index + 1,
  name: service.name,
}));

const SKILL_TAGS = [
  "Elderly Care",
  "Dementia Care",
  "Post-Op Recovery",
  "Injections & IV",
  "Vital Signs Monitoring",
  "Mobility Aid",
  "Medication Reminders",
  "Meal Preparation",
  "Night Watch",
];

const localPhoneDigits = (phone?: string | null) =>
  phone?.replace(/\D/g, "").slice(-10) || "";

export default function CareFamilyOnboardingScreen() {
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
  } = useForm<CareFamilyOnboardingFormValues>({
    resolver: zodResolver(careFamilyOnboardingSchema),
    mode: "onBlur",
    defaultValues: {
      fullName: defaultFullName,
      phone: localPhoneDigits(user?.primaryPhoneNumber?.phoneNumber),
      gender: "Female",
      languages: ["English", "Hindi"],
      bio: "",
      experienceYears: "5",
      hourlyRate: "350",
      services: [1, 5],
      skills: ["Elderly Care", "Vital Signs Monitoring"],
      addressLine: "",
      city: "",
      state: "",
      pincode: "",
      serviceRadiusKm: "15",
      policeVerified: false,
      idProofNumber: "",
    },
  });

  const selectedGender = useWatch({ control, name: "gender" });
  const selectedLanguages = useWatch({ control, name: "languages" }) || [];
  const selectedServices = useWatch({ control, name: "services" }) || [];
  const selectedSkills = useWatch({ control, name: "skills" }) || [];
  const policeVerified = useWatch({ control, name: "policeVerified" });

  const {
    isLocating,
    locationError,
    locationSuccess,
    fetchAddressFromGps,
  } = useGpsLocation();

  const hasAutoFetchedLocation = useRef(false);

  const handleApplyGpsLocation = useCallback(async () => {
    const res = await fetchAddressFromGps();
    if (res) {
      setGpsCoords(res.coords ?? null);
      if (res.addressLine) {
        setValue("addressLine", res.addressLine, { shouldValidate: true });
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

  // Automatically fetch GPS location when reaching Step 3 (Rates & Base Location)
  useEffect(() => {
    if (currentStep === 3 && !hasAutoFetchedLocation.current) {
      hasAutoFetchedLocation.current = true;
      handleApplyGpsLocation();
    }
  }, [currentStep, handleApplyGpsLocation]);

  useEffect(() => {
    if (user) {
      const name =
        user.fullName ||
        [user.firstName, user.lastName].filter(Boolean).join(" ");
      if (name) {
        setValue("fullName", name);
      }
      if (user.primaryPhoneNumber?.phoneNumber) {
        setValue("phone", localPhoneDigits(user.primaryPhoneNumber.phoneNumber));
      }
    }
  }, [user, setValue]);

  const nextStep = async () => {
    setGeneralError(null);
    let stepValid = false;

    if (currentStep === 1) {
      stepValid = await trigger([
        "fullName",
        "phone",
        "gender",
        "languages",
        "bio",
        "experienceYears",
      ]);
    } else if (currentStep === 2) {
      stepValid = await trigger(["services", "skills"]);
    } else if (currentStep === 3) {
      stepValid = await trigger([
        "hourlyRate",
        "serviceRadiusKm",
        "addressLine",
        "city",
        "state",
        "pincode",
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

  const completeOnboarding = async (data: CareFamilyOnboardingFormValues) => {
    if (!user) return;
    setIsSubmitting(true);
    setGeneralError(null);

    try {
      const userId = user.id;
      const experienceNum = parseInt(data.experienceYears, 10) || 0;
      const rateNum = parseFloat(data.hourlyRate) || 0;
      const radiusNum = parseInt(data.serviceRadiusKm, 10) || 15;

      // 1. Upsert Profile to Supabase as caretaker role
      const { error: profileError } = await supabase.from("profiles").upsert(
        {
          id: userId,
          role: "caretaker",
          full_name: data.fullName,
          phone: data.phone,
          email: user.primaryEmailAddress?.emailAddress || null,
          gender: data.gender,
          preferred_language: data.languages[0] || "English",
          address_line: data.addressLine,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          latitude: gpsCoords?.latitude ?? null,
          longitude: gpsCoords?.longitude ?? null,
          onboarding_done: true,
        },
        { onConflict: "id" },
      );

      if (profileError) {
        console.error("Supabase profiles upsert error:", profileError);
        throw new Error(`Profile setup failed: ${profileError.message}`);
      }

      // 2. Upsert Caretaker Profile
      const { error: caretakerError } = await supabase
        .from("caretaker_profiles")
        .upsert(
          {
            id: userId,
            bio: data.bio,
            experience_years: experienceNum,
            hourly_rate: rateNum,
            skills: data.skills,
            languages: data.languages,
            gender: data.gender,
            address_line: data.addressLine,
            city: data.city,
            state: data.state,
            pincode: data.pincode,
            latitude: gpsCoords?.latitude ?? null,
            longitude: gpsCoords?.longitude ?? null,
            service_radius_km: radiusNum,
            police_verified: data.policeVerified,
            id_proof_number: data.idProofNumber?.trim() || null,
            verification: "pending",
          },
          { onConflict: "id" },
        );

      if (caretakerError) {
        console.error("Supabase caretaker_profiles upsert error:", caretakerError);
        throw new Error(`Caretaker profile setup failed: ${caretakerError.message}`);
      }

      // 3. Insert Caretaker Services
      if (data.services.length > 0) {
        const selectedServiceNames = data.services
          .map((svcId) => AVAILABLE_SERVICES.find((service) => service.id === svcId)?.name)
          .filter((name): name is string => Boolean(name));

        const { data: serviceRecords, error: serviceLookupError } = await supabase
          .from("services")
          .select("id, name")
          .in("name", selectedServiceNames);

        if (serviceLookupError) {
          throw new Error(`Care services lookup failed: ${serviceLookupError.message}`);
        }

        const serviceIdsByName = new Map(
          (serviceRecords ?? []).map((service) => [service.name, service.id]),
        );

        if (serviceIdsByName.size !== selectedServiceNames.length) {
          throw new Error(
            "One or more selected services are missing in Supabase. Run supabase/027_service_catalog.sql.",
          );
        }

        const serviceRows = selectedServiceNames.map((serviceName) => ({
          caretaker_id: userId,
          service_id: serviceIdsByName.get(serviceName)!,
          hourly_rate: rateNum,
        }));

        const { error: servicesError } = await supabase
          .from("caretaker_services")
          .upsert(serviceRows, {
            onConflict: "caretaker_id,service_id",
          });

        if (servicesError) {
          console.error("Supabase caretaker_services upsert error:", servicesError);
          throw new Error(`Care services setup failed: ${servicesError.message}`);
        }
      }

      // 4. Update Clerk user metadata
      await user.update({
        unsafeMetadata: {
          ...user.unsafeMetadata,
          role: "careFamily",
          onboarding_done: true,
          hourlyRate: rateNum,
          city: data.city,
        },
      });

      router.replace("/(root)/(careFamily)/(tabs)/(main)/dashboard");
    } catch (err: any) {
      console.error("Care family onboarding catch:", err);
      setGeneralError(
        err?.message ||
          "Failed to complete caregiver onboarding. Please verify your connection.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    Alert.alert(
      "Skip Onboarding?",
      "You can complete your agency profile and care services later from the Profile tab.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Skip & Continue",
          onPress: async () => {
            if (user) {
              await user.update({
                unsafeMetadata: {
                  ...user.unsafeMetadata,
                  role: "careFamily",
                  onboarding_done: true,
                },
              });
            }
            router.replace("/(root)/(careFamily)/(tabs)/(main)/dashboard");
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
          source={CARE_FAMILY_STEP_ILLUSTRATIONS[currentStep - 1]}
          preloadSources={CARE_FAMILY_STEP_ILLUSTRATIONS}
          accessibilityLabel="Care professional onboarding illustration"
          errorLogPrefix="Unable to load care professional onboarding GIF:"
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
              Care Agency Setup
            </Text>
          </View>

          {/* Main Bold Heading Above Form */}
          <Text className="text-3xl font-extrabold text-textLight dark:text-textDark mb-1 leading-tight text-center">
            {currentStep === 1 && "Care Profile & Experience"}
            {currentStep === 2 && "Services & Skills"}
            {currentStep === 3 && "Rates & Base Location"}
          </Text>

          <Text className="text-base font-semibold text-mutedLight dark:text-mutedDark mb-5 text-center">
            Step{" "}
            <Text className="font-extrabold text-brown dark:text-orangeRed">
              {currentStep}
            </Text>{" "}
            of {TOTAL_STEPS} •{" "}
            <Text className="font-bold text-textLight dark:text-textDark">
              {currentStep === 1 && "Languages, Bio & Experience"}
              {currentStep === 2 && "Services & Care Skills"}
              {currentStep === 3 && "Pricing, Service Area & Safety"}
            </Text>
          </Text>

          {generalError && (
            <Text className="text-red-500 text-center text-sm font-medium mb-3">
              {generalError}
            </Text>
          )}

          {/* ---------------- STEP 1: Professional Profile ---------------- */}
          {currentStep === 1 && (
            <View>
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-2 px-1">
                Caregiver / Agency Details
              </Text>
              <Controller
                name="fullName"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Full Name / Agency Name"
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

              <Controller
                name="phone"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Contact Phone Number"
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

              {/* Gender selector */}
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-3 mb-1.5 px-1">
                Gender
              </Text>
              <View className="flex-row flex-wrap gap-2 mb-3 justify-center">
                {GENDERS.map((g) => {
                  const isSelected = selectedGender === g;
                  return (
                    <TouchableOpacity
                      key={g}
                      onPress={() => setValue("gender", g, { shouldValidate: true })}
                      className={`px-4 py-2.5 items-center rounded-full border ${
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

              {/* Languages multi-select chips */}
              <View className="flex-row items-center justify-between mt-3 mb-1 px-1">
                <Text className="text-sm font-extrabold text-textLight dark:text-textDark">
                  Preferred & Spoken Languages
                </Text>
                {selectedLanguages.length > 0 && (
                  <Text className="text-xs font-semibold text-brown dark:text-orangeRed">
                    Primary: {selectedLanguages[0]}
                  </Text>
                )}
              </View>
              <Text className="text-xs text-mutedLight dark:text-mutedDark mb-2 px-1">
                Select your languages below (first selected will be your preferred language):
              </Text>

              <View className="flex-row flex-wrap gap-1.5 justify-center mb-3">
                {POPULAR_LANGUAGES.map((lang) => {
                  const isSelected = selectedLanguages.includes(lang);
                  const isPrimary = selectedLanguages[0] === lang;
                  return (
                    <TouchableOpacity
                      key={lang}
                      cssInterop={false}
                      onPress={() => {
                        let updated: string[];
                        if (isSelected) {
                          updated = selectedLanguages.filter((l) => l !== lang);
                        } else {
                          updated = [...selectedLanguages, lang];
                        }
                        setValue("languages", updated, { shouldValidate: true });
                      }}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 6,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: isSelected
                          ? isDark
                            ? "#eb6b31"
                            : "#5C4033"
                          : isDark
                            ? "rgba(235, 107, 49, 0.4)"
                            : "rgba(92, 64, 51, 0.4)",
                        backgroundColor: isSelected
                          ? isDark
                            ? "#eb6b31"
                            : "#5C4033"
                          : "transparent",
                      }}
                    >
                      <Text
                        className={`text-xs ${
                          isSelected
                            ? "text-textDark font-extrabold"
                            : "text-textLight dark:text-textDark font-medium"
                        }`}
                      >
                        {lang} {isPrimary ? "★ Primary" : isSelected ? "✓" : "+"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {formErrors.languages && (
                <Text className="text-red-500 text-xs px-2 mb-2 text-center">
                  {formErrors.languages.message}
                </Text>
              )}

              {/* Bio */}
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-3 mb-1.5 px-1">
                Professional Bio & Care Experience
              </Text>
              <Controller
                name="bio"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Professional Bio & Care Experience..."
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    multiline
                    numberOfLines={3}
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-2xl text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1 min-h-[75px]"
                  />
                )}
              />
              {formErrors.bio && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.bio.message}
                </Text>
              )}
              <Controller
                name="experienceYears"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Years of Care Experience"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    keyboardType="numeric"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.experienceYears && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.experienceYears.message}
                </Text>
              )}
            </View>
          )}

          {/* ---------------- STEP 2: Services & Skills ---------------- */}
          {currentStep === 2 && (
            <View>
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-2 px-1">
                Primary Services Offered (Select all that apply)
              </Text>
              <View className="gap-2.5 mb-4">
                {AVAILABLE_SERVICES.map((svc) => {
                  const selected = selectedServices.includes(svc.id);
                  return (
                    <TouchableOpacity
                      key={svc.id}
                      onPress={() => {
                        const updated = selected
                          ? selectedServices.filter((id) => id !== svc.id)
                          : [...selectedServices, svc.id];
                        setValue("services", updated, { shouldValidate: true });
                      }}
                      className={`flex-row items-center justify-between border px-5 py-4 rounded-2xl shadow-md ${
                        selected
                          ? "bg-brown/20 dark:bg-[#1C3268] border-brown dark:border-orangeRed"
                          : "bg-surfaceLight dark:bg-surfaceDark border-brown/25 dark:border-orangeRed/35"
                      }`}
                    >
                      <Text className="text-base font-bold text-textLight dark:text-textDark">
                        {svc.name}
                      </Text>
                      <View
                        className={`px-3 py-1 rounded-full ${
                          selected
                            ? "bg-brown dark:bg-actionDark"
                            : "bg-brown/15 dark:bg-orangeRed/15"
                        }`}
                      >
                        <Text
                          className={`text-xs font-extrabold ${
                            selected
                              ? "text-textDark"
                              : "text-brown dark:text-orangeRed"
                          }`}
                        >
                          {selected ? "SELECTED ✓" : "+ ADD"}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {formErrors.services && (
                <Text className="text-red-500 text-xs px-2 mb-2 text-center">
                  {formErrors.services.message}
                </Text>
              )}

              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-3 mb-2 px-1">
                Care Specializations & Skills
              </Text>
              <View className="flex-row flex-wrap gap-1.5 justify-center mb-2">
                {SKILL_TAGS.map((skill) => {
                  const selected = selectedSkills.includes(skill);
                  return (
                    <TouchableOpacity
                      key={skill}
                      onPress={() => {
                        const updated = selected
                          ? selectedSkills.filter((s) => s !== skill)
                          : [...selectedSkills, skill];
                        setValue("skills", updated, { shouldValidate: true });
                      }}
                      className={`px-3.5 py-1.5 rounded-full border ${
                        selected
                          ? "bg-brown dark:bg-actionDark border-brown dark:border-orangeRed shadow-sm"
                          : "border-brown/40 dark:border-orangeRed/40 bg-transparent"
                      }`}
                    >
                      <Text
                        className={`text-xs ${
                          selected
                            ? "text-textDark font-extrabold"
                            : "text-textLight dark:text-textDark font-medium"
                        }`}
                      >
                        {skill} {selected ? "✓" : "+"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {formErrors.skills && (
                <Text className="text-red-500 text-xs px-2 mb-2 text-center">
                  {formErrors.skills.message}
                </Text>
              )}
            </View>
          )}

          {/* ---------------- STEP 3: Rates & Location ---------------- */}
          {currentStep === 3 && (
            <View>
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-2 px-1">
                Hourly Rates & Coverage
              </Text>
              <Controller
                name="hourlyRate"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Hourly Rate (₹/hr)"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    keyboardType="numeric"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1 text-center"
                  />
                )}
              />
              {formErrors.hourlyRate && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.hourlyRate.message}
                </Text>
              )}

              <Controller
                name="serviceRadiusKm"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Travel / Service Radius (km)"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    keyboardType="numeric"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1 text-center"
                  />
                )}
              />
              {formErrors.serviceRadiusKm && (
                <Text className="text-red-500 text-xs px-2 mb-2 text-center">
                  {formErrors.serviceRadiusKm.message}
                </Text>
              )}

              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-4 mb-2 px-1">
                Office & Dispatch Location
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
                      <ActivityIndicator size="small" color={isDark ? "#eb6b31" : "#5B3E31"} />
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
                        : "Auto-Fill Base Location via GPS"}
                    </Text>
                    <Text className="text-xs text-mutedLight dark:text-mutedDark">
                      {isLocating
                        ? "Fetching coordinates and reverse-geocoding..."
                        : locationSuccess
                        ? "Tap to re-detect your current GPS position"
                        : "Tap to automatically detect your agency/office base"}
                    </Text>
                  </View>
                </View>
                <View className="px-3 py-1.5 rounded-full bg-brown dark:bg-actionDark">
                  <Text className="text-xs font-bold text-textDark">
                    {isLocating ? "Detecting..." : locationSuccess ? "Refresh" : "Detect"}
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
                    placeholder="Office / Base Dispatch Address"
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
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1 text-center"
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

          {/* Verification fields stay with the final rates and location page. */}
          {currentStep === 3 && (
            <View>
              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mb-3 px-1">
                Background Check & Safety Badges
              </Text>
              <TouchableOpacity
                onPress={() =>
                  setValue("policeVerified", !policeVerified, {
                    shouldValidate: true,
                  })
                }
                className={`flex-row items-center justify-between border px-5 py-4 rounded-2xl shadow-md mb-3 ${
                  policeVerified
                    ? "bg-brown/20 dark:bg-[#1C3268] border-brown dark:border-orangeRed"
                    : "bg-surfaceLight dark:bg-surfaceDark border-brown/25 dark:border-orangeRed/35"
                }`}
              >
                <View className="flex-1 mr-2">
                  <Text className="text-base font-bold text-textLight dark:text-textDark">
                    Police Clearance Verified
                  </Text>
                  <Text className="text-xs text-mutedLight dark:text-mutedDark mt-0.5">
                    Background verification and security badge
                  </Text>
                </View>
                <View
                  className={`px-3.5 py-1.5 rounded-full ${
                    policeVerified
                      ? "bg-brown dark:bg-actionDark"
                      : "bg-brown/15 dark:bg-orangeRed/15"
                  }`}
                >
                  <Text
                    className={`text-xs font-extrabold ${
                      policeVerified
                        ? "text-textDark"
                        : "text-brown dark:text-orangeRed"
                    }`}
                  >
                    {policeVerified ? "VERIFIED ✓" : "UNVERIFIED"}
                  </Text>
                </View>
              </TouchableOpacity>

              <Text className="text-sm font-extrabold text-textLight dark:text-textDark mt-3 mb-2 px-1">
                Government ID / License Reference
              </Text>

              <Controller
                name="idProofNumber"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="National ID / Nursing License Ref"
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
              onPress={() => handleSubmit(completeOnboarding)()}
              disabled={isSubmitting}
              className="w-2/3 bg-brown self-center dark:bg-actionDark border border-surfaceBorderLight dark:border-surfaceBorderDark py-4 rounded-full justify-center items-center mt-4 mb-4"
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FDF6E9" />
              ) : (
                <Text className="text-lg font-bold text-white">
                  Complete Agency Setup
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
