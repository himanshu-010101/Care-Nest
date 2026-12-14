import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";

type FontAwesomeName = ComponentProps<typeof FontAwesome5>["name"];

type TabIconProps = {
  focused: boolean;
  color?: ColorValue | string | null;
  size?: number;
  activeName: FontAwesomeName;
  inactiveName: FontAwesomeName;
};

export function TabIcon({ focused, color, size = 20, activeName, inactiveName }: TabIconProps) {
  return (
    <FontAwesome5
      name={focused ? activeName : inactiveName}
      solid={focused}
      size={size}
      color={typeof color === "string" ? color : "#8E939C"}
    />
  );
}
