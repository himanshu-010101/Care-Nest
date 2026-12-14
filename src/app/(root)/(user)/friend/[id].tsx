import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { ChatAttachment } from "@/components/ChatAttachment";
import { useChatKeyboardLayout } from "@/hooks/useChatKeyboardLayout";
import { CHAT_ATTACHMENT_BUCKET, chatAttachmentPath, pickAndUploadChatAttachment } from "@/lib/chatAttachments";
import type { ChatAttachment as ChatAttachmentFile } from "@/lib/chatAttachments";
import { chatsOfType } from "@/lib/chatTypes";
import type { CareCircleMessage, FriendDashboard } from "@/lib/careCircles";
import { useUser } from "@clerk/expo";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

export default function FriendChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const friendId = typeof id === "string" ? id : null;
  const { user } = useUser();
  const supabase = useSupabase();
  const insets = useSafeAreaInsets();
  const [friendName, setFriendName] = useState<string | null>(null);
  const [messages, setMessages] = useState<CareCircleMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachmentFile | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [isLoadingFriend, setIsLoadingFriend] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestInFlight = useRef(false);
  const listRef = useRef<FlatList<CareCircleMessage>>(null);
  const scrollToLatest = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);
  const { rootRef, keyboardOpen, keyboardOverlap, onRootLayout } = useChatKeyboardLayout(scrollToLatest);

  const loadFriend = useCallback(async () => {
    if (!friendId) {
      setErrorMessage("This friend chat is not available.");
      setIsLoadingFriend(false);
      return;
    }
    const { data, error } = await supabase.rpc("get_friend_dashboard");
    if (error) {
      setErrorMessage(error.message);
      setIsLoadingFriend(false);
      return;
    }
    const current = chatsOfType((data as FriendDashboard | null)?.friends, "friend_chat")
      .find((item) => item.id === friendId);
    setFriendName(current?.name || null);
    if (!current) setErrorMessage("You are not connected with this friend.");
    setIsLoadingFriend(false);
  }, [friendId, supabase]);

  const loadMessages = useCallback(async () => {
    if (!friendId || requestInFlight.current) return;
    requestInFlight.current = true;
    try {
      const { data, error } = await supabase.rpc("get_friend_messages", {
        p_friend_id: friendId,
      });
      if (error) setErrorMessage(error.message);
      else {
        setMessages((data || []) as CareCircleMessage[]);
        setErrorMessage(null);
      }
    } finally {
      requestInFlight.current = false;
      setIsLoading(false);
    }
  }, [friendId, supabase]);

  useFocusEffect(
    useCallback(() => {
      void loadFriend();
      void loadMessages();
      const timer = setInterval(() => void loadMessages(), 8000);
      return () => clearInterval(timer);
    }, [loadFriend, loadMessages]),
  );

  const sendMessage = async () => {
    const body = draft.trim();
    if ((!body && !attachment) || !friendId || isSending || uploadStage) return;
    setIsSending(true);
    const { data, error } = attachment
      ? await supabase.rpc("send_friend_attachment_message", {
        p_friend_id: friendId, p_body: body,
        p_file_url: attachment.fileUrl, p_file_name: attachment.fileName,
      })
      : await supabase.rpc("send_friend_message", { p_friend_id: friendId, p_body: body });
    setIsSending(false);
    if (error) {
      Alert.alert("Could not send message", error.message);
      return;
    }
    setDraft("");
    setAttachment(null);
    if (data && user?.id) {
      setMessages((current) => [{
        id: data,
        sender_id: user.id,
        sender_name: user.fullName || "You",
        body: body || "Attachment",
        created_at: new Date().toISOString(),
        file_url: attachment?.fileUrl,
        file_name: attachment?.fileName,
        file_type: attachment?.fileType,
        file_size: attachment?.fileSize,
      }, ...current]);
    }
    await loadMessages();
  };

  const pickAttachment = async () => {
    if (!user?.id || uploadStage || isSending) return;
    setAttachmentError(null);
    setUploadStage("Choosing file...");
    try {
      const selected = await pickAndUploadChatAttachment(supabase, user.id, setUploadStage);
      if (selected) {
        if (attachment) {
          const oldPath = chatAttachmentPath(attachment.fileUrl);
          if (oldPath) void supabase.storage.from(CHAT_ATTACHMENT_BUCKET).remove([oldPath]);
        }
        setAttachment(selected);
      }
    } catch (error) {
      setAttachmentError(error instanceof Error ? error.message : "Couldn't attach this file. Tap Attach to try again.");
    } finally {
      setUploadStage(null);
    }
  };

  const removeAttachment = () => {
    if (!attachment) return;
    const path = chatAttachmentPath(attachment.fileUrl);
    if (path) void supabase.storage.from(CHAT_ATTACHMENT_BUCKET).remove([path]);
    setAttachment(null);
  };

  return (
    <SafeAreaView ref={rootRef} onLayout={onRootLayout} edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
        <View className="flex-row items-center border-b border-white/30 px-4 py-3">
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back to groups"
            className="mr-3 rounded-full px-2 py-2"
          >
            <Text className="text-base font-bold text-white">Back</Text>
          </TouchableOpacity>
          <View className="flex-1">
            <Text className="text-lg font-bold text-white">
              {friendName || "Friend chat"}
            </Text>
            {friendName ? (
              <Text numberOfLines={1} className="text-xs text-white/80">
                Private group for you and {friendName}
              </Text>
            ) : null}
          </View>
        </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
        style={{ paddingBottom: Platform.OS === "android" ? keyboardOverlap : 0 }}
      >

        {isLoading || isLoadingFriend ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#A24B2A" />
          </View>
        ) : !friendName || errorMessage ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-center text-sm text-red-600 dark:text-red-400">
              {errorMessage || "You are not connected with this friend."}
            </Text>
            <TouchableOpacity onPress={() => { void loadFriend(); void loadMessages(); }} className="mt-4 rounded-xl bg-brown px-5 py-2 dark:bg-orangeRed">
              <Text className="font-bold text-white">Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            inverted
            onLayout={() => { if (keyboardOpen) listRef.current?.scrollToOffset({ offset: 0, animated: true }); }}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerClassName="px-4 py-4"
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text className="py-12 text-center text-sm text-mutedLight dark:text-mutedDark">
                No messages yet. Say hello to your friend.
              </Text>
            }
            renderItem={({ item }) => {
              const isMine = item.sender_id === user?.id;
              return (
                <View className={`mb-3 ${isMine ? "items-end" : "items-start"}`}>
                  <View className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${isMine ? "bg-brown dark:bg-orangeRed" : "bg-surfaceLight dark:bg-surfaceDark"}`}>
                    {!isMine ? (
                      <Text className="mb-1 text-xs font-bold text-brown dark:text-orangeRed">
                        {item.sender_name}
                      </Text>
                    ) : null}
                    {item.body !== "Attachment" || !item.file_url ? (
                      <Text className={`text-sm ${isMine ? "text-white" : "text-textLight dark:text-textDark"}`}>{item.body}</Text>
                    ) : null}
                    {item.file_url && item.file_name && item.file_type && item.file_size ? (
                      <ChatAttachment fileUrl={item.file_url} fileName={item.file_name} fileType={item.file_type} fileSize={item.file_size} isMine={isMine} />
                    ) : null}
                    <Text className={`mt-1 text-[10px] ${isMine ? "text-white/70" : "text-mutedLight dark:text-mutedDark"}`}>
                      {new Date(item.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        {friendName && !errorMessage ? (
          <View className="border-t border-brown/15 dark:border-orangeRed/20" style={{ paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 12) }}>
            {uploadStage ? <View className="flex-row items-center gap-2 px-4 pt-2"><ActivityIndicator size="small" color="#A24B2A" /><Text className="text-xs text-brown dark:text-orangeRed">{uploadStage}</Text></View> : null}
            {attachmentError ? <Text className="px-4 pt-2 text-xs text-red-600 dark:text-red-400">{attachmentError}</Text> : null}
            {attachment ? <View className="flex-row items-center gap-2 px-4 pt-2"><Ionicons name="attach-outline" size={18} color="#A24B2A" /><Text numberOfLines={1} className="flex-1 text-xs text-textLight dark:text-textDark">{attachment.fileName}</Text><TouchableOpacity onPress={removeAttachment} accessibilityRole="button" accessibilityLabel="Remove attachment"><Ionicons name="close-circle" size={22} color="#A24B2A" /></TouchableOpacity></View> : null}
            <View className="flex-row items-end gap-2 px-4 py-3">
            <TouchableOpacity onPress={() => void pickAttachment()} disabled={Boolean(uploadStage) || isSending} accessibilityRole="button" accessibilityLabel="Attach image or document" className="h-11 w-11 items-center justify-center rounded-full bg-brown/10 dark:bg-orangeRed/20"><Ionicons name="attach" size={22} color="#A24B2A" /></TouchableOpacity>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              maxLength={2000}
              placeholder="Message your friend"
              placeholderTextColor="#8E939C"
              className="max-h-28 min-h-11 flex-1 rounded-2xl border bg-surfaceLight px-4 py-2.5 text-base text-textLight dark:bg-surfaceDark dark:text-textDark border-surfaceBorderLight dark:border-surfaceBorderDark"
            />
            <TouchableOpacity
              onPress={() => void sendMessage()}
              disabled={isSending || Boolean(uploadStage) || (!draft.trim() && !attachment)}
              accessibilityRole="button"
              className={`h-11 items-center justify-center rounded-2xl px-4 ${isSending || uploadStage || (!draft.trim() && !attachment) ? "bg-[#8E939C]" : "bg-brown dark:bg-orangeRed"}`}
            >
              <Text className="font-bold text-white">Send</Text>
            </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
