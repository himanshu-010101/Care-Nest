import FontAwesome5 from "@expo/vector-icons/FontAwesome5";

const names: Record<string, string> = {
  person: "user", business: "building", "location-sharp": "map-marker-alt",
  "chatbubbles-outline": "comments", "chevron-forward": "chevron-right",
  time: "clock", "person-add-outline": "user-plus", "mail-unread-outline": "envelope",
  "trash-outline": "trash", "attach-outline": "paperclip", attach: "paperclip",
  "close-circle": "times-circle", "image-outline": "image",
  "document-text-outline": "file-alt", "document-outline": "file",
};

export function FontAwesomeIon({ name, size = 18, color = "#5C4033" }: { name: string; size?: number; color?: string }) {
  return <FontAwesome5 name={(names[name] || name) as any} size={size} color={color} solid />;
}
