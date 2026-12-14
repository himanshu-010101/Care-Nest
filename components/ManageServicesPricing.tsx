import { ServiceIcon } from "@/components/ServiceIcon";
import { GradientBackdrop } from "@/components/GradientBackdrop";
import { ServiceShelf, type ShelfService } from "@/components/ServiceShelf";
import { useSupabase } from "@/hooks/useSupabase";
import { SERVICE_CATALOG } from "@/lib/serviceCatalog";
import { loadOfferedServices, type OfferedService } from "@/lib/servicePricing";
import { useEffect, useState } from "react";
import { Alert, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

export function ManageServicesPricing({ caretakerId, visible, onClose, onSaved }: { caretakerId: string; visible: boolean; onClose: () => void; onSaved: () => void }) {
  const supabase = useSupabase();
  const [offered, setOffered] = useState<OfferedService[]>([]);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [rate, setRate] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!visible) return;
    void loadOfferedServices(supabase, caretakerId).then(setOffered).catch((error) => Alert.alert("Could not load services", error.message));
  }, [visible, caretakerId, supabase]);

  const save = async () => {
    const amount = Number(rate.trim());
    if (!selectedName || !Number.isFinite(amount) || amount <= 0) {
      Alert.alert("Check service and price", "Select a catalog service and enter a positive hourly rate.");
      return;
    }
    setBusy(true);
    const { data: service, error: lookupError } = await supabase.from("services").select("id").eq("name", selectedName).single();
    const error = lookupError || (service ? (await supabase.from("caretaker_services").upsert({ caretaker_id: caretakerId, service_id: service.id, hourly_rate: amount }, { onConflict: "caretaker_id,service_id" })).error : new Error("Catalog service missing"));
    setBusy(false);
    if (error) { Alert.alert("Could not save service", error.message); return; }
    setOffered(await loadOfferedServices(supabase, caretakerId));
    setSelectedName(null); setRate(""); onSaved();
  };
  const remove = async (item: OfferedService) => {
    setBusy(true);
    const { error } = await supabase.from("caretaker_services").delete().eq("caretaker_id", caretakerId).eq("service_id", item.service_id);
    setBusy(false);
    if (error) { Alert.alert("Could not remove service", error.message); return; }
    setOffered((current) => current.filter((row) => row.service_id !== item.service_id)); onSaved();
  };

  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <View className="flex-1 bg-transparent"><GradientBackdrop />
    <ScrollView className="flex-1" contentContainerClassName="p-5 pb-12">
      <View className="mb-5 flex-row items-center justify-between"><Text className="text-xl font-bold text-white">Manage Services & Pricing</Text><TouchableOpacity onPress={onClose}><Text className="font-bold text-white">Done</Text></TouchableOpacity></View>
      <Text className="mb-3 text-sm text-white/80">Select services from the catalog and set your hourly rate.</Text>
      {offered.map((item) => <View key={item.service_id} className="mb-2 flex-row items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-3 dark:border-surfaceBorderDark dark:bg-surfaceDark">
        <ServiceIcon name={SERVICE_CATALOG.find((service) => service.name === item.name)?.icon || "heart"} />
        <View className="ml-3 flex-1"><Text className="font-semibold text-textLight dark:text-textDark">{item.name}</Text><Text className="text-xs text-mutedLight dark:text-mutedDark">₹{item.hourly_rate}/hr</Text></View>
        <TouchableOpacity onPress={() => { setSelectedName(item.name); setRate(String(item.hourly_rate)); }} className="px-2 py-2"><Text className="text-brown dark:text-orangeRed">Edit</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={() => void remove(item)} className="px-2 py-2"><Text className="text-red-600">Remove</Text></TouchableOpacity>
      </View>)}
      <TouchableOpacity onPress={() => setPickerOpen((current) => !current)} className="mt-4 rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-4 dark:border-surfaceBorderDark dark:bg-surfaceDark"><Text className="font-semibold text-textLight dark:text-textDark">{selectedName || "Choose a catalog service"} ▾</Text></TouchableOpacity>
      {pickerOpen && <View className="mt-4"><ServiceShelf
        embedded
        selectedNames={selectedName ? [selectedName] : []}
        onQuickSelect={(service: ShelfService) => {
          const next = selectedName === service.name ? null : service.name;
          setSelectedName(next);
          setRate(next ? String(offered.find((item) => item.name === next)?.hourly_rate || service.baseHourlyRate) : "");
        }}
        onOpen={(service: ShelfService) => {
          setSelectedName(service.name);
          setRate(String(offered.find((item) => item.name === service.name)?.hourly_rate || service.baseHourlyRate));
        }}
      /></View>}
      <Text className="mt-4 mb-2 text-sm font-semibold text-textLight dark:text-textDark">Your hourly rate (₹)</Text>
      <TextInput value={rate} onChangeText={setRate} keyboardType="decimal-pad" placeholder="Enter hourly rate" placeholderTextColor="#8E939C" className="rounded-2xl border border-surfaceBorderLight bg-surfaceLight px-4 py-3 text-textLight dark:border-surfaceBorderDark dark:bg-surfaceDark dark:text-textDark" />
      <TouchableOpacity disabled={busy} onPress={() => void save()} className="mt-5 w-2/3 self-center items-center rounded-full border border-white/50 bg-brown py-3.5 dark:bg-actionDark"><Text className="font-bold text-white">Save service</Text></TouchableOpacity>
    </ScrollView></View>
  </Modal>;
}
