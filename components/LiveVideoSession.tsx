import { useSupabase } from "@/hooks/useSupabase";
import type { CareFamilyLiveRequest } from "@/lib/careCircles";
import { useUser } from "@clerk/expo";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Modal, NativeModules, Platform, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type {
  MediaStream,
  RTCPeerConnection,
  RTCIceCandidate,
} from "react-native-webrtc";

type WebRTCModuleApi = typeof import("react-native-webrtc");
type LiveVideoSessionProps = {
  request: CareFamilyLiveRequest;
  onLeave: () => void;
  onEnd: () => Promise<boolean>;
  onEnded: () => void;
};

type Signal = {
  id: number;
  sender_id: string;
  recipient_id: string;
  kind: "join" | "offer" | "answer" | "candidate";
  payload: Record<string, unknown>;
};

async function requestHostPermissions(webrtc: WebRTCModuleApi): Promise<string | null> {
  try {
    const camera = await webrtc.permissions.query({ name: "camera" });
    const microphone = await webrtc.permissions.query({ name: "microphone" });
    const cameraGranted = camera === webrtc.permissions.RESULT.GRANTED ||
      await webrtc.permissions.request({ name: "camera" }) === true;
    const microphoneGranted = microphone === webrtc.permissions.RESULT.GRANTED ||
      await webrtc.permissions.request({ name: "microphone" }) === true;
    if (cameraGranted && microphoneGranted) return null;
    const missing = [!cameraGranted && "camera", !microphoneGranted && "microphone"].filter(Boolean).join(" and ");
    return `Allow ${missing} access in your device settings to start live video.`;
  } catch (error) {
    console.warn("Live video permission check failed:", error);
    return "Could not check camera and microphone access. Check app permissions in Settings, then try again.";
  }
}

/** A private one-to-one stream; only the approved host sends camera/microphone. */
export function LiveVideoSession({ request, onLeave, onEnd, onEnded }: LiveVideoSessionProps) {
  const { isLoaded, user } = useUser();
  const isHost = user?.id === request.host_id;
  const nativeAvailable = Platform.OS !== "web" && Boolean(NativeModules.WebRTCModule);
  const [webrtc, setWebrtc] = useState<WebRTCModuleApi | null>(null);
  const [unavailable, setUnavailable] = useState(!nativeAvailable);
  const [permissionStatus, setPermissionStatus] = useState<"checking" | "granted" | "denied">("checking");
  const [permissionMessage, setPermissionMessage] = useState("");
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    let active = true;
    // react-native-webrtc throws while importing if its native module is absent.
    // Check first so Expo Go can show the fallback without evaluating that package.
    if (!nativeAvailable || !isLoaded) return;
    void import("react-native-webrtc")
      .then(async (module) => {
        if (!active) return;
        setWebrtc(module);
        if (isHost) {
          const message = await requestHostPermissions(module);
          if (active) {
            setPermissionMessage(message || "");
            setPermissionStatus(message ? "denied" : "granted");
          }
        }
      })
      .catch((error) => {
        console.warn("WebRTC could not load:", error);
        if (active) setUnavailable(true);
      });
    return () => { active = false; };
  }, [isHost, isLoaded, nativeAvailable]);

  const retryPermissions = async () => {
    if (!webrtc) return;
    setPermissionStatus("checking");
    const message = await requestHostPermissions(webrtc);
    setPermissionMessage(message || "");
    setPermissionStatus(message ? "denied" : "granted");
  };

  const closeUnavailable = async () => {
    if (closing) return;
    if (user?.id !== request.host_id) { onLeave(); return; }
    setClosing(true);
    try { if (!await onEnd()) setClosing(false); }
    catch { setClosing(false); }
  };

  const openPermissionSettings = async () => {
    try { await Linking.openSettings(); }
    catch { Alert.alert("Settings unavailable", "Open your device settings and allow CareNest to use the camera and microphone."); }
  };

  if (webrtc && isLoaded && (!isHost || permissionStatus === "granted")) {
    return <NativeLiveVideoSession request={request} onLeave={onLeave} onEnd={onEnd} onEnded={onEnded} webrtc={webrtc} />;
  }
  return (
    <Modal visible animationType="slide" onRequestClose={() => { if (unavailable || permissionStatus === "denied") void closeUnavailable(); }}>
      <SafeAreaView className="flex-1 items-center justify-center gap-4 bg-black px-6">
        {unavailable ? (
          <>
            <Text className="text-center text-xl font-bold text-white">Live video unavailable</Text>
            <Text className="text-center text-white/80">{Platform.OS === "web" ? "Live video is available in the Android and iOS development builds." : nativeAvailable ? "This build could not load WebRTC. Rebuild the development app with native WebRTC support." : `Expo Go cannot run live video. Install and open a CareNest development build made with npx expo run:${Platform.OS} or an EAS development build.`}</Text>
            <TouchableOpacity onPress={() => void closeUnavailable()} disabled={closing} accessibilityRole="button" accessibilityLabel="Close live video" className="rounded-full bg-white px-6 py-3">
              <Text className="font-bold text-black">Close</Text>
            </TouchableOpacity>
          </>
        ) : webrtc && isHost && permissionStatus === "denied" ? (
          <>
            <Text className="text-center text-xl font-bold text-white">Camera and microphone needed</Text>
            <Text className="text-center text-white/80">{permissionMessage}</Text>
            <TouchableOpacity onPress={() => void openPermissionSettings()} accessibilityRole="button" accessibilityLabel="Open app settings" className="rounded-full bg-white px-6 py-3">
              <Text className="font-bold text-black">Open Settings</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => void retryPermissions()} accessibilityRole="button" accessibilityLabel="Check permissions again" className="rounded-full border border-white px-6 py-3">
              <Text className="font-bold text-white">Try Again</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => void closeUnavailable()} disabled={closing} accessibilityRole="button" accessibilityLabel="End live video" className="px-6 py-3">
              <Text className="font-bold text-white/80">End Live</Text>
            </TouchableOpacity>
          </>
        ) : (
          <><ActivityIndicator color="white" /><Text className="text-white/80">{webrtc && isHost ? "Checking camera and microphone..." : "Opening live video..."}</Text></>
        )}
      </SafeAreaView>
    </Modal>
  );
}

function NativeLiveVideoSession({ request, onLeave, onEnd, onEnded, webrtc }: LiveVideoSessionProps & { webrtc: WebRTCModuleApi }) {
  const { mediaDevices, RTCPeerConnection, RTCView, RTCSessionDescription, RTCIceCandidate } = webrtc;
  const { user } = useUser();
  const supabase = useSupabase();
  const isHost = user?.id === request.host_id;
  const peerId = isHost ? request.requested_by : request.host_id;
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const lastSignalRef = useRef(0);
  const pollingRef = useRef(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [state, setState] = useState("Connecting...");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let closed = false;
    const pendingCandidates: RTCIceCandidate[] = [];
    const send = async (kind: Signal["kind"], payload: Record<string, unknown>) => {
      const { error } = await supabase.rpc("send_care_family_live_signal", {
        p_request_id: request.id, p_recipient_id: peerId, p_kind: kind, p_payload: payload,
      });
      if (error) throw error;
    };
    const applyCandidate = async (candidate: RTCIceCandidate) => {
      const peer = peerRef.current;
      if (!peer) return;
      if (peer.remoteDescription) await peer.addIceCandidate(candidate);
      else pendingCandidates.push(candidate);
    };
    const flushCandidates = async () => {
      const peer = peerRef.current;
      while (peer && pendingCandidates.length) await peer.addIceCandidate(pendingCandidates.shift()!);
    };
    const processSignal = async (signal: Signal) => {
      const peer = peerRef.current;
      if (!peer || closed) return;
      if (isHost && signal.kind === "join") {
        if (peer.signalingState === "have-local-offer" && peer.localDescription) {
          await send("offer", { type: peer.localDescription.type, sdp: peer.localDescription.sdp });
        } else if (peer.signalingState === "stable" && localRef.current) {
          peer.restartIce();
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          await send("offer", { type: offer.type, sdp: offer.sdp });
        }
      } else if (signal.kind === "candidate") {
        await applyCandidate(new RTCIceCandidate(signal.payload));
      } else if (!isHost && signal.kind === "offer") {
        await peer.setRemoteDescription(new RTCSessionDescription(signal.payload as { sdp: string; type: string }));
        await flushCandidates();
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        await send("answer", { type: answer.type, sdp: answer.sdp });
      } else if (isHost && signal.kind === "answer") {
        await peer.setRemoteDescription(new RTCSessionDescription(signal.payload as { sdp: string; type: string }));
        await flushCandidates();
      }
    };
    const finishIfEnded = async () => {
      try {
        const { data, error } = await supabase.rpc("get_care_family_live_requests", { p_group_id: request.group_id });
        if (error) return false;
        const current = ((data || []) as CareFamilyLiveRequest[]).find((item) => item.id === request.id);
        if (current?.status !== "ended") return false;
        closed = true;
        onEnded();
        return true;
      } catch {
        return false;
      }
    };
    const poll = async () => {
      if (closed || pollingRef.current) return;
      pollingRef.current = true;
      try {
        const { data, error } = await supabase.rpc("get_care_family_live_signals", {
          p_request_id: request.id, p_after_id: lastSignalRef.current,
        });
        if (error) throw error;
        for (const signal of (data || []) as Signal[]) {
          await processSignal(signal);
          lastSignalRef.current = signal.id;
        }
      } catch (error) {
        if (closed) return;
        const message = error instanceof Error ? error.message : "Connection error";
        if (/not a participant in this live session/i.test(message) && await finishIfEnded()) return;
        setState(message);
      } finally {
        pollingRef.current = false;
      }
    };
    const start = async () => {
      try {
        const peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
        peerRef.current = peer;
        peer.onicecandidate = (event) => {
          const candidate = (event as unknown as { candidate?: RTCIceCandidate }).candidate;
          if (candidate && !closed) void send("candidate", candidate.toJSON()).catch(() => setState("Could not exchange connection details"));
        };
        peer.ontrack = (event) => {
          const stream = (event as unknown as { streams?: MediaStream[] }).streams?.[0];
          if (!closed && stream) setRemoteStream(stream);
        };
        peer.onconnectionstatechange = () => {
          if (!closed) setState(peer.connectionState === "connected" ? "Connected" : peer.connectionState);
        };
        if (isHost) {
          const stream = await mediaDevices.getUserMedia({ audio: true, video: { facingMode: "environment" } });
          if (closed) { stream.getTracks().forEach((track) => track.stop()); return; }
          localRef.current = stream;
          setLocalStream(stream);
          stream.getTracks().forEach((track) => peer.addTrack(track, stream));
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          await send("offer", { type: offer.type, sdp: offer.sdp });
          setState("Waiting for viewer...");
        } else {
          setState("Waiting for host video...");
          // Ignore stale SDP/ICE from a previous viewer connection, then ask
          // the host to send a current offer for this entry into the session.
          const { data, error } = await supabase.rpc("get_care_family_live_signals", {
            p_request_id: request.id, p_after_id: 0,
          });
          if (error) throw error;
          lastSignalRef.current = Math.max(0, ...(data || []).map((signal) => signal.id));
          await send("join", {});
        }
        await poll();
      } catch (error) {
        if (closed) return;
        if (!isHost && await finishIfEnded()) return;
        setState(error instanceof Error ? error.message : "Camera or connection unavailable");
        if (isHost) {
          const { error: endError } = await supabase.rpc("end_care_family_live", { p_request_id: request.id });
          if (endError) setState(`Camera unavailable; end this session to retry: ${endError.message}`);
          else onEnded();
        }
      }
    };
    void start();
    const timer = setInterval(() => { void poll(); }, 1500);
    return () => {
      closed = true;
      clearInterval(timer);
      peerRef.current?.close();
      peerRef.current = null;
      localRef.current?.getTracks().forEach((track) => track.stop());
      localRef.current = null;
    };
  }, [isHost, mediaDevices, onEnded, peerId, request.group_id, request.id, RTCPeerConnection, RTCIceCandidate, RTCSessionDescription, supabase]);

  const leave = async () => {
    if (busy) return;
    if (!isHost) { onLeave(); return; }
    Alert.alert("End live video?", "The viewer will be disconnected.", [
      { text: "Keep live", style: "cancel" },
      { text: "End Live", style: "destructive", onPress: () => void (async () => {
        setBusy(true);
        try { if (!await onEnd()) setBusy(false); }
        catch { setBusy(false); }
      })() },
    ]);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={() => void leave()}>
      <SafeAreaView className="flex-1 bg-black">
        <View className="flex-row items-center justify-between px-5 py-3">
          <View><Text className="text-lg font-bold text-white">LIVE • {request.host_name}</Text><Text className="text-xs text-white/70">{state}</Text></View>
          <TouchableOpacity onPress={() => void leave()} disabled={busy} accessibilityRole="button" accessibilityLabel={isHost ? "End Live" : "Leave Live"} className="rounded-full bg-red-600 px-4 py-2"><Text className="font-bold text-white">{isHost ? "End Live" : "Leave Live"}</Text></TouchableOpacity>
        </View>
        <View className="flex-1 items-center justify-center">
          {remoteStream ? <RTCView streamURL={remoteStream.toURL()} objectFit="cover" style={{ width: "100%", height: "100%" }} /> : <View className="items-center gap-3"><ActivityIndicator color="white" /><Text className="text-white/70">{state}</Text></View>}
          {localStream ? <RTCView streamURL={localStream.toURL()} objectFit="cover" mirror={false} style={{ position: "absolute", right: 16, bottom: 16, width: 110, height: 160, borderRadius: 12 }} /> : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
