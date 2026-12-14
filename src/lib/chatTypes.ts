export type ChatType = "friend_chat" | "care_family_group";

export function chatsOfType<T extends { chat_type?: string }>(
  records: T[] | null | undefined,
  type: ChatType,
): T[] {
  return Array.isArray(records)
    ? records.filter((record) => record?.chat_type === type)
    : [];
}
