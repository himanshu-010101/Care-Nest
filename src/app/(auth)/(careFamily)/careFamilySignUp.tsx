import { GradientBackdrop } from "@/components/GradientBackdrop";
import { prefetchOnboardingIllustrations } from "@/components/OnboardingIllustration";
import { CARE_FAMILY_STEP_ILLUSTRATIONS } from "@/lib/onboardingIllustrations";
import { codeSchema, SignUpFormValues, signUpSchema } from "@/lib/schemas/auth";
import { useClerk, useSignUp } from "@clerk/expo";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function CareFamilySignUp() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const { setActive } = useClerk();
  const router = useRouter();
  const { colorScheme } = useColorScheme();

  const isDark = colorScheme === "dark";
  const logoSource = isDark
    ? require("@/assets/images/logoLight.png")
    : require("@/assets/images/logoDark.png");

  const [email, setEmail] = useState("");
  const [pendingVerification, setPendingVerification] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (!pendingVerification) {
      return;
    }

    let cancelled = false;
    void prefetchOnboardingIllustrations([CARE_FAMILY_STEP_ILLUSTRATIONS[0]], {
      isCancelled: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
  }, [pendingVerification]);

  const isLoading = fetchStatus === "fetching";
  const placeholderColor = "#8E939C";

  const {
    control,
    handleSubmit,
    formState: { errors: formErrors },
  } = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    mode: "onBlur",
    defaultValues: { firstName: "", lastName: "", email: "", password: "" },
  });

  const {
    control: codeControl,
    handleSubmit: handleCodeSubmit,
    formState: { errors: codeErrors },
  } = useForm<{ code: string }>({
    resolver: zodResolver(codeSchema),
    mode: "onBlur",
    defaultValues: { code: "" },
  });

  const onSignUpPress = async (values: SignUpFormValues) => {
    setGeneralError(null);
    setEmail(values.email);

    try {
      const { error } = await signUp.password({
        emailAddress: values.email,
        password: values.password,
        firstName: values.firstName,
        lastName: values.lastName,
        unsafeMetadata: { role: "careFamily" },
      });

      if (error) {
        console.error("Care Family Sign up error:", error);
        setGeneralError(
          error.message ||
            "Failed to create Care Family account. Please check your details.",
        );
        return;
      }

      const { error: sendError } = await signUp.verifications.sendEmailCode();
      if (sendError) {
        console.error("Send code error:", sendError);
        setGeneralError(
          sendError.message ||
            "Failed to send verification code. Please try again.",
        );
        return;
      }

      setPendingVerification(true);
    } catch (err: any) {
      console.error("Care Family Sign up catch:", err);
      setGeneralError(
        err?.message || "An unexpected error occurred. Please try again.",
      );
    }
  };

  const onVerifyPress = async ({ code }: { code: string }) => {
    setGeneralError(null);
    setIsVerifying(true);

    try {
      const { error } = await signUp.verifications.verifyEmailCode({
        code: code.trim(),
      });

      if (error) {
        console.error("Verification error:", error);
        setGeneralError(error.message || "Invalid verification code.");
        setIsVerifying(false);
        return;
      }

      await signUp.finalize();

      if (signUp.createdSessionId) {
        await setActive({ session: signUp.createdSessionId });
      }

      router.replace("/(root)/(careFamily)/careFamilyOnboarding" as any);
    } catch (err: any) {
      console.error("Verification catch:", err);
      setGeneralError(
        err?.message || "Failed to verify code. Please try again.",
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const onResendCode = async () => {
    setGeneralError(null);
    try {
      const { error } = await signUp.verifications.sendEmailCode();
      if (error) {
        setGeneralError(error.message || "Failed to resend code.");
      } else {
        setGeneralError("New verification code sent to your email!");
      }
    } catch (err: any) {
      setGeneralError(err?.message || "Failed to resend code.");
    }
  };

  // -------------------------------------------------------------
  // VERIFICATION VIEW
  // -------------------------------------------------------------
  if (pendingVerification) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-transparent"
      >
      <GradientBackdrop />
        <ScrollView
          contentContainerClassName="flex-grow justify-center px-6 py-12"
          keyboardShouldPersistTaps="handled"
        >
          <Image
            source={logoSource}
            className="h-24 w-64 self-center mb-6"
            resizeMode="contain"
          />

          <View className="mt-4 rounded-3xl border border-surfaceBorderLight bg-surfaceLight p-5 shadow-lg dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-3xl font-bold text-textLight dark:text-textDark mb-2 leading-tight text-center">
              Verify Care Family Email
            </Text>

            <Text className="text-base font-semibold text-mutedLight dark:text-mutedDark mb-2 leading-tight text-center">
              Care Today, Comfort Always
            </Text>

            <Text className="text-sm text-center text-textLight dark:text-textDark opacity-80 mb-6">
              We sent a 6-digit verification code to{"\n"}
              <Text className="font-bold">{email || signUp.emailAddress}</Text>
            </Text>

            {generalError && (
              <Text
                className={`text-center text-sm font-medium mb-3 ${
                  generalError.includes("sent")
                    ? "text-green-600"
                    : "text-red-500"
                }`}
              >
                {generalError}
              </Text>
            )}

            <Controller
              name="code"
              control={codeControl}
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  placeholder="Enter 6-digit code"
                  placeholderTextColor={placeholderColor}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark text-center text-xl tracking-widest mb-2"
                />
              )}
            />
            {codeErrors.code && (
              <Text className="text-red-500 text-center text-sm mb-3">
                {codeErrors.code.message}
              </Text>
            )}

            <TouchableOpacity
              onPress={() => handleCodeSubmit(onVerifyPress)()}
              disabled={isVerifying}
              className="w-2/3 bg-brown self-center dark:bg-actionDark border border-surfaceBorderLight dark:border-surfaceBorderDark py-4 rounded-full justify-center items-center mt-3 mb-4"
            >
              {isVerifying ? (
                <ActivityIndicator color="#FDF6E9" />
              ) : (
                <Text className="text-lg font-bold text-white">
                  Verify & Complete
                </Text>
              )}
            </TouchableOpacity>

            <View className="flex-row justify-center items-center gap-1 mt-2">
              <Text className="text-mutedLight dark:text-mutedDark">
                {"Didn't receive the code?"}
              </Text>
              <TouchableOpacity onPress={onResendCode}>
                <Text className="font-semibold text-blue-400">Resend</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={async () => {
                setPendingVerification(false);
                setGeneralError(null);
                try {
                  if (signUp?.reset) {
                    await signUp.reset();
                  }
                } catch (e) {
                  console.log("Reset error:", e);
                }
              }}
              className="mt-6 items-center"
            >
              <Text className="text-sm text-mutedLight dark:text-mutedDark underline">
                Wrong email? Edit sign-up details
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // -------------------------------------------------------------
  // CARE FAMILY SIGN UP VIEW
  // -------------------------------------------------------------
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-transparent"
    >
      <GradientBackdrop />
      <ScrollView
        contentContainerClassName="flex-grow justify-center px-6 py-12"
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={logoSource}
          className="h-24 w-64 self-center mb-6"
          resizeMode="contain"
        />

        <View className="mt-4 rounded-3xl border border-surfaceBorderLight bg-surfaceLight p-5 shadow-lg dark:border-surfaceBorderDark dark:bg-surfaceDark">
          <Text className="text-3xl font-bold text-textLight dark:text-textDark mb-2 leading-tight text-center">
            Join as Care Family
          </Text>

          <Text className="text-lg font-semibold text-mutedLight dark:text-mutedDark dark:text-mutedLight dark:text-mutedDark mb-2 leading-tight text-center pb-6">
            Empower Families, Provide Comfort
          </Text>

          {generalError && (
            <Text className="text-red-500 text-center text-sm font-medium mb-3">
              {generalError}
            </Text>
          )}

          <View className="flex-row gap-2 mb-1 justify-center">
            <View className="flex-1">
              <Controller
                name="firstName"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="First Name"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    autoCapitalize="words"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.firstName && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.firstName.message}
                </Text>
              )}
            </View>

            <View className="flex-1">
              <Controller
                name="lastName"
                control={control}
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    placeholder="Last Name"
                    placeholderTextColor={placeholderColor}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    autoCapitalize="words"
                    className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
                  />
                )}
              />
              {formErrors.lastName && (
                <Text className="text-red-500 text-xs px-2 mb-2">
                  {formErrors.lastName.message}
                </Text>
              )}
            </View>
          </View>

          <Controller
            name="email"
            control={control}
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                placeholder="Care Family Email"
                placeholderTextColor={placeholderColor}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                autoCapitalize="none"
                keyboardType="email-address"
                className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
              />
            )}
          />
          {formErrors.email && (
            <Text className="text-red-500 text-xs px-2 mb-2">
              {formErrors.email.message}
            </Text>
          )}

          <Controller
            name="password"
            control={control}
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                placeholder="Password"
                placeholderTextColor={placeholderColor}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                autoCapitalize="none"
                secureTextEntry
                className="border px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
              />
            )}
          />
          {formErrors.password && (
            <Text className="text-red-500 text-xs px-2 mb-2">
              {formErrors.password.message}
            </Text>
          )}
          {errors.fields?.password && (
            <Text className="text-red-500 text-xs px-2 mb-2">
              {errors.fields.password.message}
            </Text>
          )}

          <TouchableOpacity
            onPress={() => handleSubmit(onSignUpPress)()}
            disabled={isLoading}
            className="w-2/3 bg-brown self-center dark:bg-actionDark border border-surfaceBorderLight dark:border-surfaceBorderDark py-4 rounded-full justify-center items-center mt-3 mb-4"
          >
            {isLoading ? (
              <ActivityIndicator color="#FDF6E9" />
            ) : (
              <Text className="text-lg font-bold text-white">
                Register Care Family
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <View className="flex-row justify-center mt-2">
          <Text className="text-mutedLight dark:text-mutedDark">Already have an Account? </Text>
          <Link href="/(auth)/(careFamily)/careFamilySignIn">
            <Text className="font-semibold text-blue-400 shrink-0">
              Sign-In{"   "}
            </Text>
          </Link>
        </View>

        {/* Link back to User Registration */}
        <View className="mt-8 pt-6 border-t border-[#8E939C]/30 items-center">
          <Text className="text-sm text-mutedLight dark:text-mutedDark mb-2 text-center">
            Looking for personal care assistance instead?
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(auth)/(user)/userSignUp")}
            className="py-2 px-4"
          >
            <Text className="text-sm font-semibold text-brown dark:text-orangeRed underline">
              Sign up as a User
            </Text>
          </TouchableOpacity>
        </View>

        <View nativeID="clerk-captcha" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
