import { GradientBackdrop } from "@/components/GradientBackdrop";
import { FontAwesomeSymbol as SymbolView } from "@/components/FontAwesomeSymbol";
import { useSupabase } from "@/hooks/useSupabase";
import { useUser } from "@clerk/expo";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type ProviderProfile = {
  bio: string | null;
  experience_years: number;
  hourly_rate: number;
  skills: string[];
  languages: string[];
  address_line: string | null;
  city: string | null;
  state: string | null;
  service_radius_km: number;
  is_online: boolean;
  police_verified: boolean;
  background_check_url: string | null;
  id_proof_url: string | null;
  certificate_url: string | null;
  verification: string;
  rating_avg: number;
  rating_count: number;
};

const TITLES: Record<string, string> = {
  agency: "Agency & Business Profile",
  team: "Staff & Team Members",
  certifications: "Certifications & Verification",
  payouts: "Payout Information",
  coverage: "Coverage Zone & Radius",
  security: "Account Security",
  insurance: "Insurance & Bond",
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="border-b border-surfaceBorderLight py-3 last:border-b-0 dark:border-surfaceBorderDark">
      <Text className="text-xs font-semibold uppercase tracking-wide text-mutedLight dark:text-mutedDark">{label}</Text>
      <Text className="mt-1 text-sm leading-5 text-textLight dark:text-textDark">{value}</Text>
    </View>
  );
}

export default function CareProfileDetailsScreen() {
  const router = useRouter();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const { user } = useUser();
  const supabase = useSupabase();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const title = TITLES[section || ""] || "Profile Details";

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from("caretaker_profiles")
        .select("bio, experience_years, hourly_rate, skills, languages, address_line, city, state, service_radius_km, is_online, police_verified, background_check_url, id_proof_url, certificate_url, verification, rating_avg, rating_count")
        .eq("id", user.id)
        .maybeSingle();
      if (!active) return;
      if (error) Alert.alert("Could not load profile details", error.message);
      setProfile(data as ProviderProfile | null);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [supabase, user?.id]);

  const value = (text?: string | number | null) => text === null || text === undefined || text === "" ? "Not provided" : String(text);
  const documentRows = [
    ["Certificate", profile?.certificate_url],
    ["Background check", profile?.background_check_url],
    ["Identity proof", profile?.id_proof_url],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-transparent">
      <GradientBackdrop />
      <ScrollView contentContainerClassName="px-5 pb-12" showsVerticalScrollIndicator={false}>
        <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" className="flex-row items-center py-4">
          <SymbolView name="chevron.left" size={14} tintColor="#fff" />
          <Text className="ml-2 font-semibold text-white">Back to profile</Text>
        </TouchableOpacity>
        <Text className="mb-1 text-2xl font-bold text-white">{title}</Text>
        <Text className="mb-5 text-sm text-white/80">Information currently saved for your CareFamily account.</Text>
        {loading ? (
          <View className="items-center rounded-2xl border border-surfaceBorderLight bg-surfaceLight p-8 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            <ActivityIndicator color="#5C4033" />
            <Text className="mt-3 text-sm text-mutedLight dark:text-mutedDark">Loading profile details</Text>
          </View>
        ) : (
          <View className="rounded-2xl border border-surfaceBorderLight bg-surfaceLight px-4 dark:border-surfaceBorderDark dark:bg-surfaceDark">
            {section === "agency" && <>
              <DetailRow label="Account name" value={user?.fullName || "CareFamily provider"} />
              <DetailRow label="Email" value={user?.primaryEmailAddress?.emailAddress || "Not provided"} />
              <DetailRow label="Address" value={[profile?.address_line, profile?.city, profile?.state].filter(Boolean).join(", ") || "Not provided"} />
              <DetailRow label="Provider bio" value={value(profile?.bio)} />
              <DetailRow label="Services / skills" value={profile?.skills?.join(", ") || "No skills listed"} />
            </>}
            {section === "team" && <>
              <DetailRow label="Provider account" value={user?.fullName || "CareFamily provider"} />
              <DetailRow label="Experience" value={`${profile?.experience_years ?? 0} years`} />
              <DetailRow label="Skills" value={profile?.skills?.join(", ") || "No skills listed"} />
              <DetailRow label="Languages" value={profile?.languages?.join(", ") || "No languages listed"} />
              <DetailRow label="Team roster" value="The current provider profile stores one CareFamily account and does not include staff roster records." />
            </>}
            {section === "certifications" && <>
              <DetailRow label="Verification status" value={value(profile?.verification)} />
              <DetailRow label="Police verification" value={profile?.police_verified ? "Verified" : "Not verified"} />
              <DetailRow label="Rating" value={`${Number(profile?.rating_avg || 0).toFixed(1)} (${profile?.rating_count || 0} ratings)`} />
              {documentRows.length ? documentRows.map(([label, url]) => (
                <TouchableOpacity key={label} onPress={() => void Linking.openURL(url)} accessibilityRole="link" className="flex-row items-center justify-between border-b border-surfaceBorderLight py-3 dark:border-surfaceBorderDark">
                  <View><Text className="text-xs font-semibold uppercase text-mutedLight dark:text-mutedDark">{label}</Text><Text className="mt-1 text-sm font-semibold text-brown dark:text-orangeRed">Open document</Text></View>
                  <SymbolView name="arrow.up.right" size={14} tintColor="#A24B2A" />
                </TouchableOpacity>
              )) : <DetailRow label="Documents" value="No certificate, background check, or identity document is saved." />}
            </>}
            {section === "coverage" && <>
              <DetailRow label="Service address" value={[profile?.address_line, profile?.city, profile?.state].filter(Boolean).join(", ") || "Not provided"} />
              <DetailRow label="Service radius" value={`${profile?.service_radius_km ?? 15} km`} />
              <DetailRow label="Availability" value={profile?.is_online ? "Available for new requests" : "Unavailable for new requests"} />
            </>}
            {section === "payouts" && <>
              <DetailRow label="Payout account" value="No bank or payout account details are stored in the CareFamily profile data." />
              <DetailRow label="Hourly rate" value={profile ? `${Number(profile.hourly_rate).toFixed(0)} per hour` : "Not provided"} />
              <DetailRow label="Manage service rates" value="Use Manage Services & Pricing on your profile to view and update offered service rates." />
            </>}
            {section === "security" && <>
              <DetailRow label="Sign-in account" value={user?.primaryEmailAddress?.emailAddress || "Managed by your account provider"} />
              <DetailRow label="Two-factor authentication" value="Two-factor status and controls are not available in this app profile screen." />
            </>}
            {section === "insurance" && <>
              <DetailRow label="Insurance / bond records" value="Insurance and bond information is not stored in the current CareFamily profile data." />
              <DetailRow label="Verification documents" value="Available certificate and background-check documents are shown under Certifications & Verification." />
            </>}
            {!TITLES[section || ""] && <DetailRow label="Profile" value="Choose a profile section to view its saved information." />}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
