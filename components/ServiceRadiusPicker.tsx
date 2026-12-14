import { Text, TouchableOpacity, View } from "react-native";

type Props = {
  value: 100 | 150 | 200;
  onChange: (value: 100 | 150 | 200) => void;
};

export function ServiceRadiusPicker({ value, onChange }: Props) {
  return (
    <View className="mt-4">
      <Text className="mb-2 text-xs font-semibold text-mutedLight dark:text-mutedDark">Start Service location radius</Text>
      <View className="flex-row gap-2">
        {([100, 150, 200] as const).map((radius) => (
          <TouchableOpacity
            key={radius}
            onPress={() => onChange(radius)}
            accessibilityRole="button"
            accessibilityLabel={`${radius} meter service radius`}
            className={`flex-1 items-center rounded-xl border py-2.5 ${value === radius ? "border-brown bg-brown/10 dark:border-orangeRed dark:bg-orangeRed/15" : "border-brown/25 dark:border-orangeRed/25"}`}
          >
            <Text className="font-semibold text-textLight dark:text-textDark">{radius} m</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text className="mt-1 text-xs text-mutedLight dark:text-mutedDark">The caretaker must be within this distance of your service address to start.</Text>
    </View>
  );
}
