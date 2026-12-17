import { GradientBackdrop } from "@/components/GradientBackdrop";
import {
  CodeFormValues,
  codeSchema,
  SignInFormValues,
  signInSchema,
} from "@/lib/schemas/auth";
import { isClerkRuntimeError, useClerk, useSignIn } from "@clerk/expo";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useColorScheme } from "nativewind";
import { useState } from "react";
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

export default function CareFamilySignIn() {
  const { signIn, errors } = useSignIn();
  const { setActive } = useClerk();
  const router = useRouter();
  const { colorScheme } = useColorScheme();

  const isDark = colorScheme === "dark";
  const logoSource = isDark
    ? require("@/assets/images/logoLight.png")
    : require("@/assets/images/logoDark.png");

  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingSecondFactor, setPendingSecondFactor] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [email, setEmail] = useState("");

  const placeholderColor = "#8E939C";

  const {
    control,
    handleSubmit,
    formState: { errors: formErrors },
  } = useForm<SignInFormValues>({
    resolver: zodResolver(signInSchema),
    mode: "onBlur",
    defaultValues: { email: "", password: "" },
  });

  const {
    control: codeControl,
    handleSubmit: handleCodeSubmit,
    formState: { errors: codeErrors },
    reset: resetCodeForm,
  } = useForm<CodeFormValues>({
    resolver: zodResolver(codeSchema),
    mode: "onBlur",
    defaultValues: { code: "" },
  });

  const onSignInPress = async (values: SignInFormValues) => {
    setGeneralError(null);
    setIsLoading(true);
    setEmail(values.email);

    try {
      const { error } = await signIn.password({
        emailAddress: values.email,
        password: values.password,
      });

      if (error) {
        setGeneralError(
          isClerkRuntimeError(error) && error.code === "network_error"
            ? "Can't reach the sign-in service. Check your connection and try again."
            : error.message || "Failed to sign in. Please check your credentials.",
        );
        return;
      }

      const needsEmailCode = signIn.status === "needs_second_factor" || (
        signIn.status === "needs_client_trust" &&
        signIn.supportedSecondFactors.some((factor) => factor.strategy === "email_code")
      );

      if (needsEmailCode) {
        const { error: mfaError } = await signIn.mfa.sendEmailCode();
        if (mfaError) {
          console.error("CareFamily MFA sendEmailCode error:", mfaError);
          setGeneralError(
            mfaError.message || "Failed to send 2FA verification code.",
          );
          if (signIn.secondFactorVerification?.status === "unverified") {
            setPendingSecondFactor(true);
          }
          return;
        }

        setPendingSecondFactor(true);
        return;
      }

      if (signIn.status === "complete") {
        await signIn.finalize();

        if (signIn.createdSessionId) {
          await setActive({ session: signIn.createdSessionId });
        }

        router.replace("/");
        return;
      }

      console.warn("CareFamily sign-in did not complete", { status: signIn.status });
      setGeneralError(
        signIn.status === "needs_client_trust"
          ? "This device needs another verification method. Contact support or try another sign-in method."
          : signIn.status === "needs_new_password"
            ? "Your password needs to be reset before you can sign in."
            : "Sign-in could not be completed. Check your connection and try again.",
      );
    } catch (err: any) {
      setGeneralError(
        err?.message || "An unexpected error occurred. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const onVerifySecondFactorPress = async ({ code }: CodeFormValues) => {
    setGeneralError(null);
    setIsVerifying(true);

    try {
      const { error } = await signIn.mfa.verifyEmailCode({
        code: code.trim(),
      });

      if (error) {
        setGeneralError(error.message || "Invalid verification code.");
        return;
      }

      if (signIn.status === "complete") {
        await signIn.finalize();

        if (signIn.createdSessionId) {
          await setActive({ session: signIn.createdSessionId });
        }

        router.replace("/");
      } else {
        setGeneralError(
          "Verification incomplete. Additional steps are required.",
        );
      }
    } catch (err: any) {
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
      const { error } = await signIn.mfa.sendEmailCode();
      if (error) {
        setGeneralError(error.message || "Failed to resend code.");
      } else {
        setGeneralError("New verification code sent to your email!");
      }
    } catch (err: any) {
      setGeneralError(err?.message || "Failed to resend code.");
    }
  };

  const onCancelSecondFactor = async () => {
    setPendingSecondFactor(false);
    setGeneralError(null);
    resetCodeForm();
    try {
      if (signIn?.reset) {
        await signIn.reset();
      }
    } catch (e) {
      console.log("Reset error:", e);
    }
  };

  // -------------------------------------------------------------
  // SECOND FACTOR AUTHENTICATION VIEW
  // -------------------------------------------------------------
  if (pendingSecondFactor) {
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
              Care Family 2FA Verification
            </Text>

            <Text className="text-base font-semibold text-mutedLight dark:text-mutedDark mb-2 leading-tight text-center">
              Care Today, Comfort Always
            </Text>

            <Text className="text-sm text-center text-textLight dark:text-textDark opacity-80 mb-6">
              We sent a 6-digit verification code to{"\n"}
              <Text className="font-bold">{email || signIn.identifier}</Text>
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
              onPress={() => handleCodeSubmit(onVerifySecondFactorPress)()}
              disabled={isVerifying}
              className="w-2/3 bg-brown self-center dark:bg-actionDark border border-surfaceBorderLight dark:border-surfaceBorderDark py-4 rounded-full justify-center items-center mt-3 mb-4"
            >
              {isVerifying ? (
                <ActivityIndicator color="#FDF6E9" />
              ) : (
                <Text className="text-lg font-bold text-white">
                  Verify & Sign In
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
              onPress={onCancelSecondFactor}
              className="mt-6 items-center"
            >
              <Text className="text-sm text-mutedLight dark:text-mutedDark underline">
                Wrong credentials? Back to Sign In
              </Text>
            </TouchableOpacity>
          </View>

          <View nativeID="clerk-captcha" />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // -------------------------------------------------------------
  // SIGN IN VIEW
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
            Care Family Portal
          </Text>

          <Text className="text-lg font-semibold text-mutedLight dark:text-mutedDark mb-2 leading-tight text-center pb-6">
            Sign in to manage your care services
          </Text>

          {generalError && (
            <Text className="text-red-500 text-center text-sm font-medium mb-3">
              {generalError}
            </Text>
          )}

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
          {errors?.fields?.password && (
            <Text className="text-red-500 text-xs px-2 mb-2">
              {errors.fields.password.message}
            </Text>
          )}

          <TouchableOpacity
            onPress={() => handleSubmit(onSignInPress)()}
            disabled={isLoading}
            className="w-2/3 bg-brown self-center dark:bg-actionDark border border-surfaceBorderLight dark:border-surfaceBorderDark py-4 rounded-full justify-center items-center mt-3 mb-4"
          >
            {isLoading ? (
              <ActivityIndicator color="#FDF6E9" />
            ) : (
              <Text className="text-lg font-bold text-white">
                Sign In as Care Family{" "}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <View className="flex-row justify-center mt-2">
          <Text className="text-mutedLight dark:text-mutedDark">{"Don't have an Account? "}</Text>
          <Link href="/(auth)/(careFamily)/careFamilySignUp">
            <Text className="font-semibold text-blue-400 shrink-0">
              Sign-Up{"   "}
            </Text>
          </Link>
        </View>

        {/* Link back to regular User Sign In */}
        <View className="mt-8 pt-6 border-t border-[#8E939C]/30 items-center">
          <Text className="text-sm text-mutedLight dark:text-mutedDark mb-2 text-center">
            Are you signing in as an individual user?
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/(auth)/(user)/userSignIn")}
            className="py-2 px-4"
          >
            <Text className="text-sm font-semibold text-brown dark:text-orangeRed underline">
              Individual User Sign In
            </Text>
          </TouchableOpacity>
        </View>

        <View nativeID="clerk-captcha" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
