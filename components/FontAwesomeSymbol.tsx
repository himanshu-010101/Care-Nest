import FontAwesome5 from "@expo/vector-icons/FontAwesome5";

const names: Record<string, string> = {
  "person.fill": "user", "person.2.fill": "users", "person.3.fill": "users",
  "building.2.crop.circle.fill": "building", "building.2.fill": "building",
  "checkmark.seal.fill": "check-circle", "tag.fill": "tags",
  "banknote.fill": "money-bill-wave", "mappin.and.ellipse": "map-marker-alt",
  "lock.shield.fill": "lock", "shield.fill": "shield-alt", headphones: "headphones",
  "chevron.right": "chevron-right", "xmark.circle.fill": "times-circle",
  "location.fill": "map-marker-alt", calendar: "calendar-alt",
  "clock.fill": "clock", "house.fill": "home", magnifyingglass: "search",
};

export function FontAwesomeSymbol({ name, size = 18, tintColor = "#5C4033" }: { name: string; size?: number; tintColor?: string }) {
  return <FontAwesome5 name={(names[name] || "circle") as any} size={size} color={tintColor} solid />;
}
