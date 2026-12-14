import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import { useColorScheme } from "nativewind";

export function ServiceIcon({ name, size = 20 }: { name: string; size?: number }) {
  const { colorScheme } = useColorScheme();
  return <FontAwesome5 name={name as any} size={size} color={colorScheme === "dark" ? "#e08b65" : "#5C4033"} />;
}
