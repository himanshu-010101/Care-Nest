import { useSupabase } from "@/hooks/useSupabase";
import { CHAT_ATTACHMENT_BUCKET, chatAttachmentPath } from "@/lib/chatAttachments";
import { FontAwesomeIon as Ionicons } from "@/components/FontAwesomeIon";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Modal, Pressable, Text, View } from "react-native";

type Props = {
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  isMine: boolean;
};

export function ChatAttachment({ fileUrl, fileName, fileType, fileSize, isMine }: Props) {
  const supabase = useSupabase();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [loading, setLoading] = useState(false);
  const isImage = fileType.startsWith("image/");
  const sizeLabel = fileSize >= 1024 * 1024
    ? `${(fileSize / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(fileSize / 1024))} KB`;

  useEffect(() => {
    if (!isImage) return;
    const path = chatAttachmentPath(fileUrl);
    if (!path) return;
    let active = true;
    void supabase.storage.from(CHAT_ATTACHMENT_BUCKET).createSignedUrl(path, 300)
      .then(({ data }) => { if (active) setSignedUrl(data?.signedUrl || null); });
    return () => { active = false; };
  }, [fileUrl, isImage, supabase]);

  const openAttachment = async () => {
    const path = chatAttachmentPath(fileUrl);
    if (!path) {
      Alert.alert("File unavailable", "This attachment link is invalid.");
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.storage.from(CHAT_ATTACHMENT_BUCKET)
      .createSignedUrl(path, 300);
    setLoading(false);
    if (error || !data?.signedUrl) {
      Alert.alert("File unavailable", error?.message || "You do not have access to this file.");
      return;
    }
    if (isImage) {
      setSignedUrl(data.signedUrl);
      setZoomed(true);
    } else {
      try { await Linking.openURL(data.signedUrl); }
      catch { Alert.alert("Could not open file", "No compatible app is available for this attachment."); }
    }
  };

  return (
    <>
      <Pressable onPress={() => void openAttachment()} accessibilityRole="button" accessibilityLabel={`Open attachment ${fileName}`} className="mt-2 overflow-hidden rounded-xl bg-black/10 dark:bg-white/10">
        {isImage && signedUrl ? (
          <Image source={{ uri: signedUrl }} contentFit="cover" style={{ width: 220, height: 160 }} />
        ) : (
          <View className="flex-row items-center gap-3 p-3">
            <Ionicons name={isImage ? "image-outline" : fileType === "application/pdf" ? "document-text-outline" : "document-outline"} size={26} color={isMine ? "#FDF6E9" : "#A24B2A"} />
            <View className="flex-1">
              <Text numberOfLines={2} className={isMine ? "font-semibold text-white" : "font-semibold text-textLight dark:text-textDark"}>{fileName}</Text>
              <Text className={isMine ? "text-xs text-white/70" : "text-xs text-mutedLight dark:text-mutedDark"}>{sizeLabel}</Text>
            </View>
          </View>
        )}
        {loading ? <View className="absolute inset-0 items-center justify-center bg-black/30"><ActivityIndicator color="#FFFFFF" /></View> : null}
      </Pressable>
      <Modal visible={zoomed} transparent animationType="fade" onRequestClose={() => setZoomed(false)}>
        <Pressable onPress={() => setZoomed(false)} className="flex-1 items-center justify-center bg-black/95 p-4">
          {signedUrl ? <Image source={{ uri: signedUrl }} contentFit="contain" style={{ width: "100%", height: "85%" }} /> : null}
          <Text className="mt-3 text-center text-sm text-white">{fileName} · Tap to close</Text>
        </Pressable>
      </Modal>
    </>
  );
}
