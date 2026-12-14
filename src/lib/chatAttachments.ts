import { createClerkSupabaseClient } from "@/lib/schemas/supabase";
import * as DocumentPicker from "expo-document-picker";
import { File, FileMode, Paths, UploadType } from "expo-file-system";
import { Platform } from "react-native";

export const CHAT_ATTACHMENT_BUCKET = "chat-attachments";
export const MAX_CHAT_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const ALLOWED_TYPES = new Set([
  "image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf",
  "text/plain", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  heic: "image/heic", pdf: "application/pdf", txt: "text/plain",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export type ChatAttachment = {
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSize: number;
};

export function chatAttachmentPath(fileUrl: string): string | null {
  const prefix = `storage://${CHAT_ATTACHMENT_BUCKET}/`;
  return fileUrl.startsWith(prefix) ? fileUrl.slice(prefix.length) : null;
}

export function validateChatAttachment(name: string, type: string | undefined, size: number) {
  const extension = name.split(".").pop()?.toLowerCase() || "";
  const mime = type && ALLOWED_TYPES.has(type) ? type : TYPE_BY_EXTENSION[extension];
  if (!name.trim() || name.length > 255) throw new Error("File name must be 1-255 characters.");
  if (!mime || !ALLOWED_TYPES.has(mime) || TYPE_BY_EXTENSION[extension] !== mime) {
    throw new Error("Choose a JPG, PNG, WebP, HEIC, PDF, TXT, Word, or Excel file.");
  }
  if (size > MAX_CHAT_ATTACHMENT_BYTES) throw new Error("This file is larger than 20 MB. Choose a smaller file.");
  if (!Number.isFinite(size) || size < 1) throw new Error("This file is empty or its size is unavailable. Choose another file.");
  return mime;
}

const EXTENSION_BY_TYPE: Record<string, string> = Object.fromEntries(
  Object.entries(TYPE_BY_EXTENSION).map(([extension, mime]) => [mime, extension]),
);

function nativeFileName(file: File, fileType: string | null): string {
  // Android document URIs can end in an opaque ID rather than the display name.
  // Keep a real extension when present, otherwise name the file from its MIME type.
  let name = file.name;
  try { name = decodeURIComponent(name); } catch { /* Keep the original name. */ }
  name = name.split(/[\\/]/).pop()?.split("?")[0] || "";
  const extension = name.split(".").pop()?.toLowerCase() || "";
  if (TYPE_BY_EXTENSION[extension] === fileType && name.length <= 255) return name;
  if (TYPE_BY_EXTENSION[extension] && (!fileType || fileType === "application/octet-stream")) return name;
  const mime = fileType || "";
  const inferredExtension = EXTENSION_BY_TYPE[mime];
  if (!inferredExtension) throw new Error("Could not identify this file type. Choose a supported image, PDF, or document.");
  return `Attachment.${inferredExtension}`;
}

function nativeFileSize(file: File): number {
  try {
    const reportedSize = file.size;
    if (reportedSize > 0) return reportedSize;
  } catch { /* Ask the opened file descriptor below. */ }
  let handle;
  try {
    handle = file.open(FileMode.ReadOnly);
    return handle.size ?? 0;
  } finally {
    handle?.close();
  }
}

function storageUploadError(status: number, body: string): Error {
  if (status === 413 || /file.?size|too large|payload too large|object exceeded/i.test(body)) {
    return new Error("Storage rejected this file for size. Chat allows up to 20 MB; the project's global Storage limit may be lower.");
  }
  if (/mime|content.?type|file.?type/i.test(body)) {
    return new Error("Storage rejected this file type. Choose a supported image, PDF, or document.");
  }
  return new Error(`Upload failed (${status}). Please try again.`);
}

export async function pickAndUploadChatAttachment(
  supabase: ReturnType<typeof createClerkSupabaseClient>,
  userId: string,
  onStage: (stage: string) => void,
): Promise<ChatAttachment | null> {
  if (!userId || userId.includes("/")) throw new Error("Sign in before sharing files.");
  const path = `${userId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const storage = supabase.storage.from(CHAT_ATTACHMENT_BUCKET);

  if (Platform.OS === "web") {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset?.file) throw new Error("The browser could not open that file. Select it again.");
    const size = asset.size ?? asset.file.size;
    const mime = validateChatAttachment(asset.name, asset.mimeType || asset.file.type, size);
    onStage("Uploading file...");
    const { error } = await storage.upload(path, asset.file, { contentType: mime, upsert: false });
    if (error) throw new Error(error.message);
    return { fileUrl: `storage://${CHAT_ATTACHMENT_BUCKET}/${path}`, fileName: asset.name, fileType: mime, fileSize: size };
  }

  // Android's FileSystem picker retains the system's per-file read grant for
  // content:// files. iOS returns a temporary app-accessible copy.
  const result = await File.pickFileAsync({ mimeTypes: "*/*" });
  if (result.canceled) return null;
  const pickedFile = result.result;
  onStage("Preparing file...");
  let name: string;
  let fileType: string | null;
  try {
    fileType = pickedFile.type;
  } catch (error) {
    console.warn("Chat attachment metadata failed:", error);
    throw new Error("Could not read the selected file. Choose a local copy and try again.");
  }
  name = nativeFileName(pickedFile, fileType);
  // Reject known oversize files before copying them into the app cache.
  let pickedSize: number | null = null;
  try { pickedSize = pickedFile.size; } catch { /* Some providers report size only after copying. */ }
  if (pickedSize != null && pickedSize > MAX_CHAT_ATTACHMENT_BYTES) {
    throw new Error("This file is larger than 20 MB. Choose a smaller file.");
  }
  const extension = name.split(".").pop()?.toLowerCase() || "";
  const cacheFile = new File(Paths.cache, `chat-attachment-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`);
  let uploadFile = pickedFile;
  try {
    // Copy immediately after selection while the picker grant is active. If a
    // provider cannot be copied, its persisted URI can still upload directly.
    if (pickedFile.uri.startsWith("content://")) {
      try {
        await pickedFile.copy(cacheFile);
        uploadFile = cacheFile;
      } catch (error) {
        console.warn("Chat attachment cache copy failed; trying selected file directly:", error);
        try { cacheFile.delete(); } catch { /* An incomplete cache copy can be discarded. */ }
      }
    }
    let size: number;
    try { size = nativeFileSize(uploadFile); } catch (error) {
      console.warn("Chat attachment size check failed:", error);
      throw new Error("Could not read the selected file size. Save a local copy and select it again.");
    }
    const mime = validateChatAttachment(name, fileType || undefined, size);
    const { data, error: signingError } = await storage.createSignedUploadUrl(path);
    if (signingError || !data?.signedUrl) throw new Error(signingError?.message || "Could not start the upload.");
    onStage("Uploading file...");
    let lastPercent = -5;
    let response;
    try {
      response = await uploadFile.upload(data.signedUrl, {
        httpMethod: "PUT",
        uploadType: UploadType.BINARY_CONTENT,
        mimeType: mime,
        headers: { "Content-Type": mime },
        onProgress: ({ bytesSent, totalBytes }) => {
          if (totalBytes <= 0) return;
          const percent = Math.min(100, Math.round(bytesSent * 100 / totalBytes));
          if (percent >= lastPercent + 5 || percent === 100) {
            lastPercent = percent;
            onStage(`Uploading ${percent}%...`);
          }
        },
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "";
      console.warn("Chat attachment upload failed:", error);
      if (/permission|cannot read|could not read|unreadable|ENOENT|EACCES/i.test(detail)) {
        throw new Error("Could not read this file during upload. Save it to your device, then select it again.");
      }
      throw new Error("Could not upload the selected file. Check your connection and try again.");
    }
    if (response.status < 200 || response.status >= 300) throw storageUploadError(response.status, response.body);
    return { fileUrl: `storage://${CHAT_ATTACHMENT_BUCKET}/${path}`, fileName: name, fileType: mime, fileSize: size };
  } finally {
    if (uploadFile === cacheFile) {
      try { cacheFile.delete(); } catch { /* The app cache can clear this file later. */ }
    }
  }
}
