import { GradientBackdrop } from "@/components/GradientBackdrop";
import { useSupabase } from "@/hooks/useSupabase";
import { useChatKeyboardLayout } from "@/hooks/useChatKeyboardLayout";
import { AddGroupMembersModal } from "@/components/AddGroupMembersModal";
import { ChatAttachment } from "@/components/ChatAttachment";
import { ServiceStatusBanner } from "@/components/ServiceStatusBanner";
import { CHAT_ATTACHMENT_BUCKET, chatAttachmentPath, pickAndUploadChatAttachment } from "@/lib/chatAttachments";
import type { ChatAttachment as ChatAttachmentFile } from "@/lib/chatAttachments";
import { chatsOfType } from "@/lib/chatTypes";
import { insertMention, resolveMentionCandidate, retainedMentions } from "@/lib/mentions";
import type { SelectedMention } from "@/lib/mentions";
import { canMemberStartService, visibleGroupMessages } from "@/lib/serviceLifecycle";
import type { CareFamilyExtensionRequest, CareFamilyGroupChat, CareFamilyGroupMessage, CareFamilyLiveRequest } from "@/lib/careCircles";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { useUser } from "@clerk/expo";
import * as Location from "expo-location";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import type { ComponentType } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

export default function CareFamilyGroupChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupId = typeof id === "string" ? id : null;
  const { user } = useUser();
  const supabase = useSupabase();
  const insets = useSafeAreaInsets();
  const [group, setGroup] = useState<CareFamilyGroupChat | null>(null);
  const [messages, setMessages] = useState<CareFamilyGroupMessage[]>([]);
  const [extensionRequests, setExtensionRequests] = useState<CareFamilyExtensionRequest[]>([]);
  const [liveRequests, setLiveRequests] = useState<CareFamilyLiveRequest[]>([]);
  const [openLiveId, setOpenLiveId] = useState<string | null>(null);
  const [LiveComponent, setLiveComponent] = useState<ComponentType<{ request: CareFamilyLiveRequest; onLeave: () => void; onEnd: () => Promise<boolean>; onEnded: () => void }> | null>(null);
  const [isChangingLive, setIsChangingLive] = useState(false);
  const [extensionPickerVisible, setExtensionPickerVisible] = useState(false);
  const [customMinutes, setCustomMinutes] = useState("");
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachmentFile | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [selectedMentions, setSelectedMentions] = useState<SelectedMention[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [isLoadingGroup, setIsLoadingGroup] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isChangingService, setIsChangingService] = useState(false);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const requestInFlight = useRef(false);
  const listRef = useRef<FlatList<CareFamilyGroupMessage>>(null);
  const bookingId = group?.booking_id;
  const isCompletedService = group?.service_status === "completed";
  const pendingExtension = extensionRequests.find((request) => request.status === "pending") || null;
  const pendingLive = liveRequests.find((request) => request.status === "pending") || null;
  const activeLive = liveRequests.find((request) => request.status === "live") || null;
  const openLive = activeLive?.id === openLiveId && user?.id && [activeLive.host_id, activeLive.requested_by].includes(user.id) ? activeLive : null;
  const scrollToLatest = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);
  const { rootRef, keyboardOpen, keyboardOverlap, onRootLayout } = useChatKeyboardLayout(scrollToLatest);


  const loadGroup = useCallback(async () => {
    if (!groupId) {
      setErrorMessage("This CareFamily chat is not available.");
      setIsLoadingGroup(false);
      return;
    }
    const { data, error } = await supabase.rpc("get_my_care_family_group_chats");
    if (error) {
      setErrorMessage(error.message);
      setIsLoadingGroup(false);
      return;
    }
    const current = chatsOfType((data || []) as CareFamilyGroupChat[], "care_family_group")
      .find((item) => item.id === groupId);
    setGroup(current || null);
    setErrorMessage(current ? null : "You are not a member of this CareFamily chat.");
    setIsLoadingGroup(false);
  }, [groupId, supabase]);

  const loadMessages = useCallback(async () => {
    if (!groupId || requestInFlight.current) return;
    requestInFlight.current = true;
    try {
      const { data, error } = await supabase.rpc("get_care_family_group_messages", {
        p_group_id: groupId,
      });
      if (error) setErrorMessage(error.message);
      else {
        setMessages(visibleGroupMessages((data || []) as CareFamilyGroupMessage[], user?.id));
        setErrorMessage(null);
      }
    } finally {
      requestInFlight.current = false;
      setIsLoading(false);
    }
  }, [groupId, supabase, user?.id]);

  const loadExtensions = useCallback(async () => {
    if (!bookingId) return;
    const { data, error } = await supabase.rpc("get_booking_extension_requests", { p_booking_id: bookingId });
    if (error) console.warn("Could not load extra time requests", error.message);
    else setExtensionRequests((data || []) as CareFamilyExtensionRequest[]);
  }, [bookingId, supabase]);

  const loadLive = useCallback(async () => {
    if (!groupId) return [] as CareFamilyLiveRequest[];
    const { data, error } = await supabase.rpc("get_care_family_live_requests", { p_group_id: groupId });
    if (error) console.warn("Could not load live requests", error.message);
    const requests = (data || []) as CareFamilyLiveRequest[];
    if (!error) setLiveRequests(requests);
    return requests;
  }, [groupId, supabase]);

  const closeLive = useCallback(() => {
    setOpenLiveId(null);
    void Promise.all([loadLive(), loadMessages()]);
  }, [loadLive, loadMessages]);

  const enterLive = async (request: CareFamilyLiveRequest) => {
    try {
      const module = await import("@/components/LiveVideoSession");
      setLiveComponent(() => module.LiveVideoSession);
      setOpenLiveId(request.id);
    } catch {
      Alert.alert("Live video unavailable", "Open this chat in a development build with camera and WebRTC support.");
      if (user?.id === request.host_id) {
        await supabase.rpc("end_care_family_live", { p_request_id: request.id });
        closeLive();
      }
    }
  };

  useFocusEffect(
    useCallback(() => {
      void loadGroup();
      void loadMessages();
      void loadExtensions();
      void loadLive();
      const timer = setInterval(() => {
        void loadGroup();
        void loadMessages();
        void loadExtensions();
        void loadLive();
      }, 8000);
      return () => clearInterval(timer);
    }, [loadGroup, loadMessages, loadExtensions, loadLive]),
  );

  useFocusEffect(useCallback(() => {
    if (!groupId || !bookingId) return;
    const channel = supabase.channel(`care-family-extension-${groupId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "care_family_extension_requests",
        filter: `group_id=eq.${groupId}`,
      }, () => {
        void Promise.all([loadGroup(), loadMessages(), loadExtensions()]);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [bookingId, groupId, loadExtensions, loadGroup, loadMessages, supabase]));

  useFocusEffect(useCallback(() => {
    if (!groupId) return;
    const channel = supabase.channel(`care-family-live-${groupId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "care_family_live_requests",
        filter: `group_id=eq.${groupId}`,
      }, () => { void Promise.all([loadLive(), loadMessages()]); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [groupId, loadLive, loadMessages, supabase]));

  const requestLive = (hostId: string) => {
    if (!groupId || isCompletedService || group?.my_role !== "invited_friend" || isChangingLive || pendingLive || activeLive) return;
    void (async () => {
      setIsChangingLive(true);
      const { error } = await supabase.rpc("request_care_family_live", { p_group_id: groupId, p_host_id: hostId });
      setIsChangingLive(false);
      if (error) Alert.alert("Could not request live", error.message);
      else await Promise.all([loadLive(), loadMessages()]);
    })();
  };

  const chooseLiveHost = () => {
    if (!group) return;
    Alert.alert("Request Live", "Who should share live video with you?", [
      { text: group.service_user_name || "User", onPress: () => requestLive(group.service_user_id) },
      { text: group.service_member_name || "Caretaker", onPress: () => requestLive(group.service_member_id) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const respondToLive = async (request: CareFamilyLiveRequest, accept: boolean) => {
    if (user?.id !== request.host_id || request.status !== "pending" || isChangingLive) return;
    setIsChangingLive(true);
    const { error } = await supabase.rpc("respond_care_family_live", { p_request_id: request.id, p_accept: accept });
    setIsChangingLive(false);
    if (error) Alert.alert("Could not respond to live request", error.message);
    else {
      const [requests] = await Promise.all([loadLive(), loadMessages()]);
      const updated = requests.find((item) => item.id === request.id);
      if (accept && updated?.status === "live") await enterLive(updated);
      else if (accept) Alert.alert("Live request expired", "The friend can send a new request.");
    }
  };

  const endLive = async (request: CareFamilyLiveRequest): Promise<boolean> => {
    if (user?.id !== request.host_id || request.status !== "live" || isChangingLive) return false;
    setIsChangingLive(true);
    try {
      const { error } = await supabase.rpc("end_care_family_live", { p_request_id: request.id });
      if (error) throw error;
      setLiveRequests((current) => current.map((item) =>
        item.id === request.id ? { ...item, status: "ended" as const } : item,
      ));
      setOpenLiveId(null);
      void Promise.allSettled([loadLive(), loadMessages()]);
      return true;
    } catch (error) {
      Alert.alert("Could not end live", error instanceof Error ? error.message : "Please try again.");
      return false;
    } finally {
      setIsChangingLive(false);
    }
  };

  const confirmEndLive = (request: CareFamilyLiveRequest) => {
    if (user?.id !== request.host_id || isChangingLive) return;
    Alert.alert("End live video?", "The viewer will be disconnected.", [
      { text: "Keep live", style: "cancel" },
      { text: "End Live", style: "destructive", onPress: () => { void endLive(request); } },
    ]);
  };

  const sendMessage = async () => {
    const body = draft.trim();
    if ((!body && !attachment) || !groupId || isSending || uploadStage || isCompletedService) return;
    setIsSending(true);
    const mentionIds = selectedMentions.map((mention) => mention.userId);
    const { error } = attachment
      ? await supabase.rpc("send_care_family_group_attachment_message", {
        p_group_id: groupId, p_body: body,
        p_file_url: attachment.fileUrl, p_file_name: attachment.fileName,
        p_mentioned_user_ids: mentionIds,
      })
      : await supabase.rpc("send_care_family_group_message", {
        p_group_id: groupId, p_body: body, p_mentioned_user_ids: mentionIds,
      });
    setIsSending(false);
    if (error) {
      Alert.alert("Could not send message", error.message);
      return;
    }
    setDraft("");
    setAttachment(null);
    setSelectedMentions([]);
    setMentionOpen(false);
    await loadMessages();
    await loadGroup();
  };

  const pickAttachment = async () => {
    if (!user?.id || uploadStage || isSending || isCompletedService) return;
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

  const startService = async () => {
    if (!group || !canMemberStartService(group.my_role, group.service_status, group.scheduled_start_at, Date.now()) || isChangingService) return;
    setIsChangingService(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert("Location required", "Allow location access to verify you are at the service address.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (position.coords.accuracy == null) {
        Alert.alert("Location unavailable", "A precise GPS fix is required. Try again outside.");
        return;
      }
      const { error } = await supabase.rpc("start_booking_service", {
        p_booking_id: group.booking_id,
        p_latitude: position.coords.latitude,
        p_longitude: position.coords.longitude,
        p_accuracy: position.coords.accuracy,
      });
      if (error) {
        Alert.alert("Could not start service", error.message);
        return;
      }
      await Promise.all([loadGroup(), loadMessages()]);
    } catch (error) {
      Alert.alert("Location verification failed", error instanceof Error ? error.message : "Try again at the service address.");
    } finally {
      setIsChangingService(false);
    }
  };

  const confirmStop = () => {
    if (!group || !["service_user", "service_member"].includes(group.my_role) || group.service_status !== "in_progress") return;
    Alert.alert("Stop service?", "The final bill includes a one-hour minimum, pro-rata additional time, and any delay charge after the approved end.", [
      { text: "Keep running", style: "cancel" },
      { text: "Stop service", style: "destructive", onPress: () => void (async () => {
        setIsChangingService(true);
        try {
          const { error } = await supabase.rpc("stop_booking_service", { p_booking_id: group.booking_id });
          if (error) {
            Alert.alert("Could not stop service", error.message);
            return;
          }
          await Promise.all([loadGroup(), loadMessages(), loadExtensions()]);
        } catch (error) {
          Alert.alert("Could not stop service", error instanceof Error ? error.message : "Try again.");
        } finally {
          setIsChangingService(false);
        }
      })() },
    ]);
  };

  const requestExtraTime = async (minutes: number) => {
    if (!group || group.my_role !== "service_user" || group.service_status !== "in_progress" || pendingExtension || isChangingService) return;
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 240 || minutes % 15 !== 0) {
      Alert.alert("Check extra time", "Choose 15 to 240 minutes in 15-minute increments.");
      return;
    }
    setIsChangingService(true);
    try {
      const { error } = await supabase.rpc("request_booking_extension", {
        p_booking_id: group.booking_id, p_minutes: minutes,
      });
      if (error) {
        Alert.alert("Could not request extra time", error.message);
        return;
      }
      setExtensionPickerVisible(false);
      setCustomMinutes("");
      await Promise.all([loadExtensions(), loadMessages(), loadGroup()]);
    } catch (error) {
      Alert.alert("Could not request extra time", error instanceof Error ? error.message : "Try again.");
    } finally {
      setIsChangingService(false);
    }
  };

  const respondToExtension = async (requestId: string, accept: boolean) => {
    if (group?.my_role !== "service_member" || group.service_status !== "in_progress" || isChangingService) return;
    setIsChangingService(true);
    try {
      const { error } = await supabase.rpc("respond_booking_extension", {
        p_request_id: requestId, p_accept: accept,
      });
      if (error) {
        Alert.alert("Could not respond to extra time", error.message);
        await loadExtensions();
        return;
      }
      await Promise.all([loadExtensions(), loadMessages(), loadGroup()]);
    } catch (error) {
      Alert.alert("Could not respond to extra time", error instanceof Error ? error.message : "Try again.");
    } finally {
      setIsChangingService(false);
    }
  };

  const mentionMatch = mentionOpen ? draft.match(/(?:^|\s)@([A-Za-z0-9_]*)$/) : null;
  const mentionChoices = mentionMatch && group
    ? group.members.map((member) => ({ member, resolved: resolveMentionCandidate(member) }))
      .filter(({ member, resolved }) => Boolean(resolved && resolved.userId !== user?.id && (
        resolved.name.toLowerCase().replace(/[^a-z0-9]/g, "").includes(mentionMatch[1].toLowerCase()) ||
        (member.mention_handle || "").toLowerCase().includes(mentionMatch[1].toLowerCase())
      ))).slice(0, 5)
    : [];
  const changeDraft = (value: string) => {
    setDraft(value);
    setSelectedMentions((current) => retainedMentions(value, current));
    setMentionOpen(/(?:^|\s)@([A-Za-z0-9_]*)$/.test(value));
  };
  const chooseMention = (member: CareFamilyGroupChat["members"][number]) => {
    const inserted = insertMention(draft, member);
    if (!inserted) return;
    setDraft(inserted.text);
    setSelectedMentions((current) => [
      ...current.filter((mention) => mention.userId !== inserted.mention.userId),
      inserted.mention,
    ]);
    setMentionOpen(false);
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
              {group ? `Care with ${group.service_member_name}` : "CareFamily chat"}
            </Text>
            {group ? (
              <Text numberOfLines={1} className="text-xs text-white/80">
                {group.service_user_name} (user), {group.service_member_name} (member)
                {group.members.filter((member) => member.role === "invited_friend").map((member) => `, ${member.name}`).join("")}
              </Text>
            ) : null}
          </View>
          {group?.my_role === "invited_friend" && !isCompletedService ? (
            <TouchableOpacity onPress={chooseLiveHost} disabled={isChangingLive || Boolean(pendingLive || activeLive)} accessibilityRole="button" accessibilityLabel="Request live video from user or caretaker" className="ml-2 rounded-full bg-brown/15 px-3 py-2 dark:bg-orangeRed/20"><Text className="font-bold text-brown dark:text-orangeRed">Request Live</Text></TouchableOpacity>
          ) : null}
          {group?.my_role === "service_user" ? (
            <TouchableOpacity
              onPress={() => setInviteVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Add friends to this CareFamily group"
              className="ml-2 h-10 w-10 items-center justify-center rounded-full bg-brown/15 dark:bg-orangeRed/20"
            >
              <Ionicons name="person-add-outline" size={21} color="#A24B2A" />
            </TouchableOpacity>
          ) : null}
        </View>

      {activeLive ? (
        <View className="flex-row items-center justify-between bg-red-600 px-4 py-2">
          <Text className="flex-1 font-bold text-white">LIVE • {activeLive.host_name}</Text>
          {user?.id && [activeLive.host_id, activeLive.requested_by].includes(user.id) ? (
            <View className="flex-row items-center gap-3">
              <TouchableOpacity onPress={() => void enterLive(activeLive)} accessibilityRole="button" accessibilityLabel={user.id === activeLive.host_id ? "Open live video" : "Watch live video"}>
                <Text className="font-bold text-white">{user.id === activeLive.host_id ? "Open Live" : "Watch Live"}</Text>
              </TouchableOpacity>
              {user.id === activeLive.host_id ? (
                <TouchableOpacity onPress={() => confirmEndLive(activeLive)} disabled={isChangingLive} accessibilityRole="button" accessibilityLabel="End live video" className="rounded-full bg-white px-3 py-2">
                  <Text className="font-bold text-red-600">{isChangingLive ? "Ending..." : "End Live"}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
        style={{ paddingBottom: Platform.OS === "android" ? keyboardOverlap : 0 }}
      >

        {group ? (
          <ServiceStatusBanner
            group={group}
            busy={isChangingService}
            onStart={() => void startService()}
            onStop={confirmStop}
            onRequestExtraTime={() => setExtensionPickerVisible(true)}
            pendingExtension={pendingExtension}
          />
        ) : null}

        {isLoading || isLoadingGroup ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#A24B2A" />
          </View>
        ) : !group || errorMessage ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-center text-sm text-red-600 dark:text-red-400">
              {errorMessage || "You are not a member of this CareFamily chat."}
            </Text>
            <TouchableOpacity onPress={() => { void loadGroup(); void loadMessages(); }} className="mt-4 rounded-xl bg-brown px-5 py-2 dark:bg-orangeRed">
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
                {isCompletedService
                  ? "No messages are available in this completed service chat."
                  : "No messages yet. Say hello to your CareFamily group."}
              </Text>
            }
            renderItem={({ item }) => {
              const isMine = item.sender_id === user?.id;
              if (item.kind === "system") {
                const requestId = item.event_data?.event === "extension_requested" && typeof item.event_data.request_id === "string"
                  ? item.event_data.request_id : null;
                const extension = requestId ? extensionRequests.find((request) => request.id === requestId) : null;
                const liveRequestId = item.event_data?.event === "live_requested" && typeof item.event_data.request_id === "string" ? item.event_data.request_id : null;
                const liveRequest = liveRequestId ? liveRequests.find((request) => request.id === liveRequestId) : null;
                return (
                  <View className="mb-4 items-center px-4">
                    <Text className={`rounded-xl px-3 py-2 text-center text-xs ${isCompletedService ? "bg-gray-200 text-gray-600 dark:bg-gray-800 dark:text-gray-300" : "bg-brown/10 text-textLight dark:bg-orangeRed/15 dark:text-textDark"}`}>
                      {item.body}
                    </Text>
                    {extension ? (
                      <View className="mt-2 w-full rounded-xl border bg-surfaceLight p-3 dark:bg-surfaceDark border-surfaceBorderLight dark:border-surfaceBorderDark">
                        <Text className="text-sm font-bold text-textLight dark:text-textDark">Extra time: +{extension.duration_minutes} minutes</Text>
                        <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{extension.status === "pending" ? `Awaiting caretaker approval until ${new Date(extension.expires_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : `Request ${extension.status}`}</Text>
                        {extension.status === "pending" && group?.my_role === "service_member" && group.service_status === "in_progress" ? (
                          <View className="mt-3 flex-row gap-2">
                            <TouchableOpacity onPress={() => void respondToExtension(extension.id, true)} disabled={isChangingService} accessibilityRole="button" accessibilityLabel="Accept extra time request" className="flex-1 items-center rounded-lg bg-brown py-2 dark:bg-orangeRed"><Text className="font-bold text-white">Accept</Text></TouchableOpacity>
                            <TouchableOpacity onPress={() => void respondToExtension(extension.id, false)} disabled={isChangingService} accessibilityRole="button" accessibilityLabel="Decline extra time request" className="flex-1 items-center rounded-lg border border-red-500 py-2"><Text className="font-bold text-red-600 dark:text-red-400">Decline</Text></TouchableOpacity>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                    {liveRequest ? (
                      <View className="mt-2 w-full rounded-xl border bg-surfaceLight p-3 dark:bg-surfaceDark border-surfaceBorderLight dark:border-surfaceBorderDark">
                        <Text className="text-sm font-bold text-textLight dark:text-textDark">Live Request • {liveRequest.requester_name} → {liveRequest.host_name}</Text>
                        <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">{liveRequest.status === "pending" ? `Expires at ${new Date(liveRequest.expires_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : `Request ${liveRequest.status}`}</Text>
                        {liveRequest.status === "pending" && user?.id === liveRequest.host_id ? (
                          <View className="mt-3 flex-row gap-2">
                            <TouchableOpacity onPress={() => void respondToLive(liveRequest, true)} disabled={isChangingLive} accessibilityRole="button" accessibilityLabel="Accept and go live" className="flex-1 items-center rounded-lg bg-brown py-2 dark:bg-orangeRed"><Text className="font-bold text-white">Accept & Go Live</Text></TouchableOpacity>
                            <TouchableOpacity onPress={() => void respondToLive(liveRequest, false)} disabled={isChangingLive} accessibilityRole="button" accessibilityLabel="Decline live request" className="flex-1 items-center rounded-lg border border-red-500 py-2"><Text className="font-bold text-red-600">Decline</Text></TouchableOpacity>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              }
              return (
                <View className={`mb-3 ${isMine ? "items-end" : "items-start"}`}>
                  <View className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${isCompletedService ? (isMine ? "bg-gray-500" : "bg-gray-200 dark:bg-gray-800") : isMine ? "bg-brown dark:bg-orangeRed" : "bg-surfaceLight dark:bg-surfaceDark"}`}>
                    {!isMine ? (
                      <Text className={`mb-1 text-xs font-bold ${isCompletedService ? "text-gray-500 dark:text-gray-400" : "text-brown dark:text-orangeRed"}`}>
                        {item.sender_name}
                      </Text>
                    ) : null}
                    {item.visible_to ? (
                      <Text className={`mb-1 text-xs font-bold ${isCompletedService ? (isMine ? "text-gray-100" : "text-gray-500 dark:text-gray-400") : isMine ? "text-white" : "text-brown dark:text-orangeRed"}`}>
                        Private to {item.private_to_names?.map((name) => `@${name}`).join(", ") || "mentioned participants"}
                      </Text>
                    ) : null}
                    {item.body !== "Attachment" || !item.file_url ? (
                      <Text className={`text-sm ${isCompletedService ? (isMine ? "text-gray-100" : "text-gray-700 dark:text-gray-200") : isMine ? "text-white" : "text-textLight dark:text-textDark"}`}>{item.body}</Text>
                    ) : null}
                    {item.file_url && item.file_name && item.file_type && item.file_size ? (
                      <ChatAttachment fileUrl={item.file_url} fileName={item.file_name} fileType={item.file_type} fileSize={item.file_size} isMine={isMine} />
                    ) : null}
                    <Text className={`mt-1 text-[10px] ${isCompletedService ? (isMine ? "text-gray-200" : "text-gray-500 dark:text-gray-400") : isMine ? "text-white/70" : "text-mutedLight dark:text-mutedDark"}`}>
                      {new Date(item.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        {group && !errorMessage && isCompletedService ? (
          <View className="border-t border-gray-300 bg-gray-100 px-4 py-4 dark:border-gray-700 dark:bg-gray-900/70">
            <Text className="text-center text-sm font-semibold text-gray-600 dark:text-gray-300">
              This service is complete. The chat is now read-only.
            </Text>
            {group.my_role === "service_user" ? (
              <TouchableOpacity
                onPress={() => router.push({
                  pathname: "/(root)/(user)/(tabs)/(main)/bookings",
                  params: { homeFilter: "past", reviewBookingId: group.booking_id },
                })}
                accessibilityRole="button"
                className="mt-3 items-center rounded-xl bg-brown px-4 py-3 dark:bg-actionDark"
              >
                <Text className="font-bold text-white">Rate & Review Service</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {group && !errorMessage && !isCompletedService ? (
          <View>
            {mentionChoices.length > 0 ? (
              <View className="border-t bg-surfaceLight px-4 py-2 dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark">
                <Text className="mb-1 text-xs text-mutedLight dark:text-mutedDark">Choose a participant for a private message</Text>
                {mentionChoices.map(({ member, resolved }) => (
                  <TouchableOpacity
                    key={resolved!.userId}
                    onPress={() => chooseMention(member)}
                    accessibilityRole="button"
                    className="py-2"
                  >
                    <Text className="text-sm font-semibold text-brown dark:text-orangeRed">@{resolved!.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          <View className="border-t border-brown/15 dark:border-orangeRed/20" style={{ paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 12) }}>
            {uploadStage ? <View className="flex-row items-center gap-2 px-4 pt-2"><ActivityIndicator size="small" color="#A24B2A" /><Text className="text-xs text-brown dark:text-orangeRed">{uploadStage}</Text></View> : null}
            {attachmentError ? <Text className="px-4 pt-2 text-xs text-red-600 dark:text-red-400">{attachmentError}</Text> : null}
            {attachment ? <View className="flex-row items-center gap-2 px-4 pt-2"><Ionicons name="attach-outline" size={18} color="#A24B2A" /><Text numberOfLines={1} className="flex-1 text-xs text-textLight dark:text-textDark">{attachment.fileName}</Text><TouchableOpacity onPress={removeAttachment} accessibilityRole="button" accessibilityLabel="Remove attachment"><Ionicons name="close-circle" size={22} color="#A24B2A" /></TouchableOpacity></View> : null}
          <View className="flex-row items-end gap-2 px-4 py-3">
            <TouchableOpacity onPress={() => void pickAttachment()} disabled={Boolean(uploadStage) || isSending} accessibilityRole="button" accessibilityLabel="Attach image or document" className="h-11 w-11 items-center justify-center rounded-full bg-brown/10 dark:bg-orangeRed/20"><Ionicons name="attach" size={22} color="#A24B2A" /></TouchableOpacity>
            <TextInput
              value={draft}
              onChangeText={changeDraft}
              multiline
              maxLength={2000}
              placeholder="Message your group"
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
          </View>
        ) : null}
      </KeyboardAvoidingView>
      <AddGroupMembersModal
        visible={inviteVisible}
        group={group}
        onClose={() => setInviteVisible(false)}
        onUpdated={loadGroup}
      />
      <Modal visible={extensionPickerVisible} transparent animationType="slide" onRequestClose={() => setExtensionPickerVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1 justify-end bg-black/40">
          <View className="rounded-t-3xl border border-surfaceBorderLight bg-surfaceLight px-5 pb-8 pt-6 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <Text className="text-xl font-bold text-textLight dark:text-textDark">Request Extra Time</Text>
            <Text className="mt-2 text-sm text-mutedLight dark:text-mutedDark">The caretaker must approve before the end time changes. Delay charges apply after the approved end until an extension is accepted.</Text>
            <View className="mt-5 flex-row gap-3">
              <TouchableOpacity onPress={() => void requestExtraTime(30)} disabled={isChangingService} accessibilityRole="button" className="flex-1 items-center rounded-xl bg-brown py-3 dark:bg-orangeRed"><Text className="font-bold text-white">+30 min</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => void requestExtraTime(60)} disabled={isChangingService} accessibilityRole="button" className="flex-1 items-center rounded-xl bg-brown py-3 dark:bg-orangeRed"><Text className="font-bold text-white">+1 hour</Text></TouchableOpacity>
            </View>
            <Text className="mt-5 text-sm font-semibold text-textLight dark:text-textDark">Custom minutes (15–240, in steps of 15)</Text>
            <View className="mt-2 flex-row gap-3">
              <TextInput value={customMinutes} onChangeText={setCustomMinutes} keyboardType="number-pad" placeholder="Minutes" placeholderTextColor="#8E939C" className="min-h-11 flex-1 rounded-xl border bg-surfaceLight px-4 text-textLight dark:bg-surfaceDark dark:text-textDark border-surfaceBorderLight dark:border-surfaceBorderDark" />
              <TouchableOpacity onPress={() => void requestExtraTime(Number(customMinutes))} disabled={isChangingService || !customMinutes.trim()} accessibilityRole="button" className="items-center justify-center rounded-xl border border-brown px-4 dark:border-orangeRed"><Text className="font-bold text-brown dark:text-orangeRed">Request</Text></TouchableOpacity>
            </View>
            <TouchableOpacity onPress={() => setExtensionPickerVisible(false)} accessibilityRole="button" className="mt-5 items-center py-2"><Text className="font-semibold text-brown dark:text-orangeRed">Cancel</Text></TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {openLive && LiveComponent ? <LiveComponent request={openLive} onLeave={() => setOpenLiveId(null)} onEnd={() => endLive(openLive)} onEnded={closeLive} /> : null}
    </SafeAreaView>
  );
}
