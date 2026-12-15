import FontAwesome5 from "@expo/vector-icons/FontAwesome5";

const names: Record<string, string> = {
  "person.fill": "user",
  "person.2.fill": "users",
  "person.3.fill": "users",
  "building.2.crop.circle.fill": "building",
  "building.2.fill": "building",
  "checkmark.seal.fill": "check-circle",
  "checkmark.circle.fill": "check-circle",
  "star.fill": "star",
  hourglass: "hourglass-half",
  "tag.fill": "tags",
  "banknote.fill": "money-bill-wave",
  "mappin.and.ellipse": "map-marker-alt",
  "lock.shield.fill": "lock",
  "shield.fill": "shield-alt",
  headphones: "headphones",
  "chevron.right": "chevron-right",
  "chevron.left": "chevron-left",
  "xmark.circle.fill": "times-circle",
  "location.fill": "map-marker-alt",
  calendar: "calendar-alt",
  "clock.fill": "clock",
  "house.fill": "home",
  magnifyingglass: "search",
  "phone.fill": "phone-alt",
  "person.text.rectangle.fill": "user-edit",
  "questionmark.circle.fill": "question-circle",
  "shield.lefthalf.filled": "file-contract",
  "calendar.badge.clock": "calendar-check",
  "heart.fill": "heart",
  "rectangle.portrait.and.arrow.right": "sign-out-alt",
  "photo.fill": "camera",
  "envelope.fill": "envelope",
};

export function FontAwesomeSymbol({
  name,
  size = 18,
  tintColor = "#5C4033",
}: {
  name: string;
  size?: number;
  tintColor?: string;
}) {
  return (
    <FontAwesome5
      name={(names[name] || "circle") as any}
      size={size}
      color={tintColor}
      solid
    />
  );
}
