import { useSupabase } from "@/hooks/useSupabase";
import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

type Props = {
  visible: boolean;
  onClose: () => void;
  onUpdated: () => void | Promise<void>;
};

export function AddFriendsModal({ visible, onClose, onUpdated }: Props) {
  const supabase = useSupabase();
  const [myCode, setMyCode] = useState<string | null>(null);
  const [friendCode, setFriendCode] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void supabase.rpc("get_my_friend_invite_code").then(({ data, error }) => {
      if (!active) return;
      if (error) Alert.alert("Could not load friend code", error.message);
      else setMyCode(data);
    });
    return () => { active = false; };
  }, [supabase, visible]);

  const close = () => {
    setFriendCode("");
    setIdentifier("");
    onClose();
  };

  const sendCodeRequest = async () => {
    const code = friendCode.trim();
    if (!code || busy) {
      if (!code) Alert.alert("Enter a friend code");
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("send_friend_request_by_code", { p_code: code });
    setBusy(false);
    if (error) {
      Alert.alert("Could not send request", error.message);
      return;
    }
    await onUpdated();
    close();
    Alert.alert("Friend request sent", "They can accept it from Groups > Requests.");
  };

  const sendIdentifierRequest = async () => {
    const value = identifier.trim();
    if (!value || busy) {
      if (!value) Alert.alert("Enter an email or number");
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("send_friend_request", {
      p_identifier: value,
      p_carefamily_id: null,
    });
    setBusy(false);
    if (error) {
      Alert.alert("Could not send request", error.message);
      return;
    }
    await onUpdated();
    close();
    Alert.alert("Friend request sent", "They can accept it from Groups > Requests.");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1 justify-end bg-black/40">
        <ScrollView
          className="max-h-[85%] rounded-t-3xl bg-surfaceLight dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark"
          contentContainerClassName="px-5 pt-6 pb-9"
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center justify-between">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">Add friends</Text>
            <TouchableOpacity onPress={close} accessibilityRole="button" accessibilityLabel="Close add friends" className="px-2 py-2">
              <Text className="font-semibold text-brown dark:text-orangeRed">Close</Text>
            </TouchableOpacity>
          </View>
          <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">Accepted requests create a private chat in Friends.</Text>

          <View className="mt-5 rounded-2xl bg-surfaceLight p-4 dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark">
            <Text className="text-sm font-semibold text-textLight dark:text-textDark">Your friend code</Text>
            <Text selectable className="mt-2 text-xl font-bold tracking-widest text-brown dark:text-orangeRed">{myCode || "Loading..."}</Text>
            <Text className="mt-2 text-xs text-mutedLight dark:text-mutedDark">Share this code so someone can send you a friend request.</Text>
          </View>

          <Text className="mt-6 text-base font-bold text-textLight dark:text-textDark">Add with a friend code</Text>
          <TextInput
            value={friendCode}
            onChangeText={setFriendCode}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="Friend code"
            placeholderTextColor="#8E939C"
            className="mt-3 rounded-2xl border bg-surfaceLight px-4 py-3 text-base text-textLight dark:bg-surfaceDark dark:text-textDark border-surfaceBorderLight dark:border-surfaceBorderDark"
          />
          <TouchableOpacity onPress={() => void sendCodeRequest()} disabled={busy} accessibilityRole="button" className="mt-3 w-2/3 self-center items-center rounded-2xl border border-surfaceBorderLight bg-brown py-3 dark:border-surfaceBorderDark dark:bg-actionDark">
            <Text className="font-bold text-white">Send code request</Text>
          </TouchableOpacity>

          <Text className="mt-6 text-base font-bold text-textLight dark:text-textDark">Add by email or number</Text>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Email or mobile number"
            placeholderTextColor="#8E939C"
            className="mt-3 rounded-2xl border bg-surfaceLight px-4 py-3 text-base text-textLight dark:bg-surfaceDark dark:text-textDark border-surfaceBorderLight dark:border-surfaceBorderDark"
          />
          <TouchableOpacity onPress={() => void sendIdentifierRequest()} disabled={busy} accessibilityRole="button" className="mt-3 w-2/3 self-center items-center rounded-2xl border border-surfaceBorderLight bg-brown py-3 dark:border-surfaceBorderDark dark:bg-actionDark">
            <Text className="font-bold text-white">Send friend request</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
