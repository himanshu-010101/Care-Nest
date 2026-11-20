import { SignInFormValues, signInSchema } from "@/lib/schemas/auth";
import { useClerk, useSignIn } from "@clerk/expo";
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

  const onSignInPress = async (values: SignInFormValues) => {
    setGeneralError(null);
    setIsLoading(true);

    try {
      const { error } = await signIn.password({
        emailAddress: values.email,
        password: values.password,
      });

      if (error) {
        setGeneralError(
          error.message ||
            "Failed to sign in. Please check your credentials.",
        );
        return;
      }

      await signIn.finalize();

      if (signIn.createdSessionId) {
        await setActive({ session: signIn.createdSessionId });
      }

      router.replace("/(root)/(tabs)");
    } catch (err: any) {
      setGeneralError(
        err?.message || "An unexpected error occurred. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 bg-bgLight dark:bg-bgDark"
    >
      <ScrollView
        contentContainerClassName="flex-grow justify-center px-6 py-12"
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={logoSource}
          className="h-24 w-64 self-center mb-6"
          resizeMode="contain"
        />

        <View className="mt-4">
          <Text className="text-3xl font-bold text-textLight dark:text-textDark mb-2 leading-tight text-center">
            Care Family Portal
          </Text>

          <Text className="text-lg font-semibold text-[#8E939C] mb-2 leading-tight text-center pb-6">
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
                className="border-[1px] px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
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
                className="border-[1px] px-4 py-3 border-brown dark:border-orangeRed shadow-2xl shadow-[#695a54] dark:shadow-2xl dark:shadow-[#e3ab91] p-3 rounded-full text-textLight dark:text-textDark placeholder:text-textLight dark:placeholder:text-textDark mb-1"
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
            className="w-3/4 bg-brown self-center dark:bg-[#eb6b31] py-4 rounded-full justify-center items-center mt-3 mb-4"
          >
            {isLoading ? (
              <ActivityIndicator color="#FDF6E9" />
            ) : (
              <Text className="text-lg font-bold text-textDark">
                Sign In as Care Family
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <View className="flex-row justify-center mt-2">
          <Text className="text-[#8E939C]">Don't have an Account? </Text>
          <Link href="/(auth)/(careFamily)/careFamilySignUp">
            <Text className="font-semibold text-blue-400 shrink-0">
              Sign-Up{"   "}
            </Text>
          </Link>
        </View>

        {/* Link back to regular User Sign In */}
        <View className="mt-8 pt-6 border-t border-[#8E939C]/30 items-center">
          <Text className="text-sm text-[#8E939C] mb-2 text-center">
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
