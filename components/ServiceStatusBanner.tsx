import type { CareFamilyExtensionRequest, CareFamilyGroupChat } from "@/lib/careCircles";
import { canMemberStartService, delaySurchargePercent, formatServiceDuration } from "@/lib/serviceLifecycle";
import { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";

type Props = {
  group: CareFamilyGroupChat;
  busy: boolean;
  onStart: () => void;
  onStop: () => void;
  onRequestExtraTime: () => void;
  pendingExtension: CareFamilyExtensionRequest | null;
};

export function ServiceStatusBanner({ group, busy, onStart, onStop, onRequestExtraTime, pendingExtension }: Props) {
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const initial = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, []);

  const elapsedSeconds = group.actual_start_at
    ? Math.max(0, (nowMs - Date.parse(group.actual_start_at)) / 1000)
    : 0;
  const approvedEnd = group.approved_end_at || group.scheduled_end_at;
  const isDelayed = group.service_status === "in_progress" && nowMs > Date.parse(approvedEnd);

  return (
    <View className="border-b bg-surfaceLight px-4 py-3 dark:bg-surfaceDark border border-surfaceBorderLight dark:border-surfaceBorderDark">
      {group.service_status === "in_progress" ? (
        <View>
          <Text className="font-bold text-green-700 dark:text-green-300">
            Service in progress · {formatServiceDuration(elapsedSeconds)} elapsed
          </Text>
          <Text className="mt-1 text-xs text-textLight dark:text-textDark">
            Approved end: {new Date(approvedEnd).toLocaleString()}
          </Text>
          {isDelayed ? <Text className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">Past approved end. Additional time plus a {delaySurchargePercent(group.delay_multiplier)}% delay surcharge accrues until an extension is accepted or the service stops.</Text> : null}
        </View>
      ) : group.service_status === "completed" ? (
        <View>
          <Text className="font-bold text-textLight dark:text-textDark">
            Service completed · {formatServiceDuration(group.actual_duration_seconds || 0)}
          </Text>
          {group.first_hour_fee != null ? (
            <>
              <Text className="mt-1 text-xs text-textLight dark:text-textDark">First 1 Hour (Fixed Minimum): ₹{Number(group.first_hour_fee).toFixed(2)}</Text>
              <Text className="mt-1 text-xs text-textLight dark:text-textDark">Additional Duration (Pro-Rata): ₹{Number(group.additional_duration_fee || 0).toFixed(2)}</Text>
              {Number(group.delay_fee || 0) > 0 ? <Text className="mt-1 text-xs text-textLight dark:text-textDark">Delay / Overtime Charge ({Number(group.delay_minutes || 0).toFixed(1)} min, +{delaySurchargePercent(group.delay_multiplier)}% delay fee): ₹{Number(group.delay_fee).toFixed(2)}</Text> : null}
            </>
          ) : null}
          <Text className="mt-1 font-bold text-textLight dark:text-textDark">Total Payable Amount: ₹{Number(group.final_amount || 0).toFixed(2)}</Text>
        </View>
      ) : group.service_status === "cancelled" ? (
        <Text className="font-bold text-red-600 dark:text-red-400">Service cancelled</Text>
      ) : (
        <Text className="font-bold text-textLight dark:text-textDark">
          Scheduled {new Date(group.scheduled_start_at).toLocaleString()} · ₹{Number(group.agreed_hourly_rate).toFixed(2)}/hr
        </Text>
      )}
      {group.service_address ? (
        <Text numberOfLines={1} className="mt-1 text-xs text-mutedLight dark:text-mutedDark">
          {group.service_address} · start radius {group.allowed_radius_m} m
        </Text>
      ) : null}
      {canMemberStartService(group.my_role, group.service_status, group.scheduled_start_at, nowMs) ? (
        <TouchableOpacity
          onPress={onStart}
          disabled={busy}
          accessibilityRole="button"
          className="mt-3 w-2/3 self-center items-center rounded-xl border border-surfaceBorderLight bg-brown py-2.5 dark:border-surfaceBorderDark dark:bg-actionDark"
        >
          <Text className="font-bold text-white">{busy ? "Verifying location..." : "Start Service"}</Text>
        </TouchableOpacity>
      ) : null}
      {group.service_status === "in_progress" && group.my_role === "service_user" ? (
        pendingExtension ? (
          <Text className="mt-3 text-xs font-semibold text-brown dark:text-orangeRed">+{pendingExtension.duration_minutes} minutes awaiting caretaker approval until {new Date(pendingExtension.expires_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</Text>
        ) : (
          <TouchableOpacity onPress={onRequestExtraTime} disabled={busy} accessibilityRole="button" accessibilityLabel="Request extra service time" className="mt-3 items-center rounded-xl border border-brown py-2.5 dark:border-orangeRed">
            <Text className="font-bold text-brown dark:text-orangeRed">Request Extra Time</Text>
          </TouchableOpacity>
        )
      ) : null}
      {group.service_status === "in_progress" && ["service_user", "service_member"].includes(group.my_role) ? (
        <TouchableOpacity
          onPress={onStop}
          disabled={busy}
          accessibilityRole="button"
          className="mt-3 items-center rounded-xl border border-red-500 py-2.5"
        >
          <Text className="font-bold text-red-600 dark:text-red-400">Stop Service</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
