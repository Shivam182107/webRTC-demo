// import { useRef, useState, useEffect } from "react";
// import { io } from "socket.io-client";

// const ICE_SERVERS = {
//   iceServers: [
//     { urls: "stun:stun.l.google.com:19302" },
//     { urls: "stun:stun1.l.google.com:19302" },
//   ],
// };

// const CALL_TIMEOUT_SECONDS = 60; // auto cancel after this many seconds

// export default function App() {
//   // ── Socket ───────────────────────────────────────────────────────────────
//   const socketRef = useRef(null);
//   const [isSocketConnected, setIsSocketConnected] = useState(false);
//   const [mySocketId, setMySocketId] = useState("");

//   // ── Call state ───────────────────────────────────────────────────────────
//   const [calleeId, setCalleeId] = useState("");
//   const [incomingCall, setIncomingCall] = useState(null); // { callerId, offer }
//   const [callState, setCallState] = useState("idle"); // idle | calling | incoming | in-call
//   const remoteIdRef = useRef("");

//   // ── WebRTC ───────────────────────────────────────────────────────────────
//   const peerRef = useRef(null);
//   const localStreamRef = useRef(null);
//   const localVideoRef = useRef(null);
//   const remoteVideoRef = useRef(null);

//   // ── Media toggles ────────────────────────────────────────────────────────
//   const [isMuted, setIsMuted] = useState(false);
//   const [isVideoOff, setIsVideoOff] = useState(false);
//   const [isAudioOnly, setIsAudioOnly] = useState(false);

//   // ── Speaking detection ───────────────────────────────────────────────────
//   const [isSpeaking, setIsSpeaking] = useState(false);
//   const animFrameRef = useRef(null);

//   // ── Call History ─────────────────────────────────────────────────────────
//   // Each entry: { id, type: "outgoing"|"incoming"|"missed", remoteId, timestamp, duration, status: "answered"|"missed"|"rejected"|"cancelled" }
//   const [callHistory, setCallHistory] = useState([]);
//   const [showHistory, setShowHistory] = useState(false);
//   const callStartTimeRef = useRef(null); // track when call connected for duration

//   // ── Missed calls (received from server on connect) ───────────────────────
//   const [missedCallBadge, setMissedCallBadge] = useState(0);

//   // ── Timeout ──────────────────────────────────────────────────────────────
//   const [timeoutCountdown, setTimeoutCountdown] = useState(0);
//   const timeoutTimerRef = useRef(null);   // interval for countdown UI
//   const timeoutCancelRef = useRef(null);  // setTimeout for actual cancel

//   // ─────────────────────────────────────────────────────────────────────────
//   // SPEAKING DETECTION
//   // ─────────────────────────────────────────────────────────────────────────
//   function startSpeakingDetection(stream) {
//     const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
//     const source = audioCtx.createMediaStreamSource(stream);
//     const analyser = audioCtx.createAnalyser();
//     analyser.fftSize = 512;
//     source.connect(analyser);
//     const data = new Uint8Array(analyser.frequencyBinCount);
//     function check() {
//       analyser.getByteFrequencyData(data);
//       const avg = data.reduce((a, b) => a + b, 0) / data.length;
//       setIsSpeaking(avg > 10);
//       animFrameRef.current = requestAnimationFrame(check);
//     }
//     check();
//   }

//   function stopSpeakingDetection() {
//     if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
//     setIsSpeaking(false);
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // CALL HISTORY HELPERS
//   // ─────────────────────────────────────────────────────────────────────────
//   function addToHistory(entry) {
//     setCallHistory((prev) => [
//       { id: Date.now(), ...entry },
//       ...prev,
//     ]);
//   }

//   function formatDuration(seconds) {
//     if (!seconds) return "";
//     const m = Math.floor(seconds / 60);
//     const s = seconds % 60;
//     return `${m}:${s.toString().padStart(2, "0")}`;
//   }

//   function formatTime(iso) {
//     const d = new Date(iso);
//     return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
//       " " + d.toLocaleDateString([], { month: "short", day: "numeric" });
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // TIMEOUT: start 60s countdown when calling
//   // ─────────────────────────────────────────────────────────────────────────
//   function startCallTimeout(receiverId) {
//     setTimeoutCountdown(CALL_TIMEOUT_SECONDS);

//     // Countdown UI tick every second
//     timeoutTimerRef.current = setInterval(() => {
//       setTimeoutCountdown((prev) => {
//         if (prev <= 1) {
//           clearInterval(timeoutTimerRef.current);
//           return 0;
//         }
//         return prev - 1;
//       });
//     }, 1000);

//     // Actual cancel after CALL_TIMEOUT_SECONDS
//     timeoutCancelRef.current = setTimeout(() => {
//       cancelCall(receiverId, true); // true = timed out
//     }, CALL_TIMEOUT_SECONDS * 1000);
//   }

//   function clearCallTimeout() {
//     if (timeoutTimerRef.current) clearInterval(timeoutTimerRef.current);
//     if (timeoutCancelRef.current) clearTimeout(timeoutCancelRef.current);
//     setTimeoutCountdown(0);
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // SOCKET CONNECTION
//   // ─────────────────────────────────────────────────────────────────────────
//   function connectSocket() {
//     if (socketRef.current) return;
//     socketRef.current = io("http://localhost:3000");

//     socketRef.current.on("connect", () => {
//       setIsSocketConnected(true);
//       const id = socketRef.current.id;
//       setMySocketId(id);
//       socketRef.current.emit("setup", id);
//     });

//     socketRef.current.on("disconnect", () => setIsSocketConnected(false));

//     // ── Missed calls delivered on connect ──────────────────────────────────
//     socketRef.current.on("missed-calls", (calls) => {
//       calls.forEach((c) => {
//         addToHistory({
//           type: "incoming",
//           status: "missed",
//           remoteId: c.callerId,
//           timestamp: c.timestamp,
//           duration: null,
//         });
//       });
//       setMissedCallBadge((prev) => prev + calls.length);
//     });

//     // ── Incoming call ──────────────────────────────────────────────────────
//     socketRef.current.on("incomming-call", ({ offer, callerId }) => {
//       setIncomingCall({ offer, callerId });
//       setCallState("incoming");
//     });

//     // ── Caller cancelled before we answered ───────────────────────────────
//     socketRef.current.on("call-cancelled", () => {
//       // Add missed to history
//       if (incomingCall) {
//         addToHistory({
//           type: "incoming",
//           status: "missed",
//           remoteId: incomingCall?.callerId || "Unknown",
//           timestamp: new Date().toISOString(),
//           duration: null,
//         });
//         setMissedCallBadge((prev) => prev + 1);
//       }
//       setIncomingCall(null);
//       setCallState("idle");
//     });

//     // ── Our call got answered ──────────────────────────────────────────────
//     socketRef.current.on("call-answered", async ({ answer }) => {
//       if (!peerRef.current) return;
//       clearCallTimeout(); // stop timeout, call connected!
//       callStartTimeRef.current = Date.now();
//       setCallState("in-call");
//       await peerRef.current.setRemoteDescription(new RTCSessionDescription(answer));
//     });

//     // ── ICE candidate ──────────────────────────────────────────────────────
//     socketRef.current.on("ice-candidate", async (candidate) => {
//       if (!peerRef.current) return;
//       try { await peerRef.current.addIceCandidate(new RTCIceCandidate(candidate)); }
//       catch (e) { console.error(e); }
//     });

//     // ── Remote ended the call ──────────────────────────────────────────────
//     socketRef.current.on("call-ended", () => {
//       const duration = callStartTimeRef.current
//         ? Math.round((Date.now() - callStartTimeRef.current) / 1000)
//         : null;
//       addToHistory({
//         type: remoteIdRef.current === calleeId ? "outgoing" : "incoming",
//         status: "answered",
//         remoteId: remoteIdRef.current,
//         timestamp: new Date().toISOString(),
//         duration,
//       });
//       cleanupCall();
//     });

//     // ── Remote rejected ────────────────────────────────────────────────────
//     socketRef.current.on("call-rejected", () => {
//       clearCallTimeout();
//       addToHistory({
//         type: "outgoing",
//         status: "rejected",
//         remoteId: remoteIdRef.current,
//         timestamp: new Date().toISOString(),
//         duration: null,
//       });
//       alert("Call was rejected.");
//       cleanupCall();
//     });
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // GET LOCAL STREAM
//   // ─────────────────────────────────────────────────────────────────────────
//   async function getLocalStream(withVideo) {
//     try {
//       const stream = await navigator.mediaDevices.getUserMedia({
//         video: withVideo,
//         audio: true,
//       });
//       localStreamRef.current = stream;
//       setTimeout(() => {
//         if (localVideoRef.current) localVideoRef.current.srcObject = stream;
//       }, 0);
//       if (!withVideo) startSpeakingDetection(stream);
//       return stream;
//     } catch (e) {
//       console.error("Could not get media:", e);
//       alert("Media error: " + e.message);
//       return null;
//     }
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // CREATE PEER CONNECTION
//   // ─────────────────────────────────────────────────────────────────────────
//   function createPeerConnection(remoteId) {
//     const peer = new RTCPeerConnection(ICE_SERVERS);
//     peer.onicecandidate = (e) => {
//       if (e.candidate) socketRef.current.emit("ice-candiadte", remoteId, e.candidate);
//     };
//     peer.ontrack = (e) => {
//       if (remoteVideoRef.current) remoteVideoRef.current.srcObject = e.streams[0];
//     };
//     if (localStreamRef.current) {
//       localStreamRef.current.getTracks().forEach((t) => peer.addTrack(t, localStreamRef.current));
//     }
//     peer.onconnectionstatechange = () => {
//       if (peer.connectionState === "disconnected" || peer.connectionState === "failed") {
//         cleanupCall();
//       }
//     };
//     return peer;
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // INITIATE CALL
//   // ─────────────────────────────────────────────────────────────────────────
//   async function initiateCall(withVideo) {
//     if (!calleeId.trim()) return alert("Enter callee socket ID");
//     if (!isSocketConnected) return alert("Connect socket first");
//     const stream = await getLocalStream(withVideo);
//     if (!stream) return;
//     setIsAudioOnly(!withVideo);
//     setCallState("calling");
//     remoteIdRef.current = calleeId;
//     const peer = createPeerConnection(calleeId);
//     peerRef.current = peer;
//     const offer = await peer.createOffer();
//     await peer.setLocalDescription(offer);
//     socketRef.current.emit("call-user", calleeId, socketRef.current.id, offer);

//     // Start 60s timeout
//     startCallTimeout(calleeId);
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // CANCEL CALL (manual or timeout)
//   // ─────────────────────────────────────────────────────────────────────────
//   function cancelCall(receiverId, timedOut = false) {
//     clearCallTimeout();
//     socketRef.current.emit("call-cancelled", receiverId, socketRef.current.id);
//     addToHistory({
//       type: "outgoing",
//       status: timedOut ? "no-answer" : "cancelled",
//       remoteId: receiverId,
//       timestamp: new Date().toISOString(),
//       duration: null,
//     });
//     cleanupCall();
//     if (timedOut) alert("No answer. Call ended automatically.");
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // ACCEPT CALL
//   // ─────────────────────────────────────────────────────────────────────────
//   async function acceptCall(withVideo) {
//     if (!incomingCall) return;
//     const stream = await getLocalStream(withVideo);
//     if (!stream) return;
//     setIsAudioOnly(!withVideo);
//     setCallState("in-call");
//     callStartTimeRef.current = Date.now();
//     remoteIdRef.current = incomingCall.callerId;
//     const peer = createPeerConnection(incomingCall.callerId);
//     peerRef.current = peer;
//     await peer.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));
//     const answer = await peer.createAnswer();
//     await peer.setLocalDescription(answer);
//     socketRef.current.emit("answer-call", incomingCall.callerId, answer);
//     setIncomingCall(null);
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // REJECT CALL
//   // ─────────────────────────────────────────────────────────────────────────
//   function rejectCall() {
//     socketRef.current.emit("reject-call", incomingCall.callerId);
//     addToHistory({
//       type: "incoming",
//       status: "rejected",
//       remoteId: incomingCall.callerId,
//       timestamp: new Date().toISOString(),
//       duration: null,
//     });
//     setIncomingCall(null);
//     setCallState("idle");
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // END CALL
//   // ─────────────────────────────────────────────────────────────────────────
//   function endCall() {
//     const duration = callStartTimeRef.current
//       ? Math.round((Date.now() - callStartTimeRef.current) / 1000)
//       : null;
//     addToHistory({
//       type: remoteIdRef.current === calleeId ? "outgoing" : "incoming",
//       status: "answered",
//       remoteId: remoteIdRef.current,
//       timestamp: new Date().toISOString(),
//       duration,
//     });
//     socketRef.current.emit("end-call", remoteIdRef.current);
//     cleanupCall();
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // CLEANUP
//   // ─────────────────────────────────────────────────────────────────────────
//   function cleanupCall() {
//     stopSpeakingDetection();
//     clearCallTimeout();
//     if (localStreamRef.current) { localStreamRef.current.getTracks().forEach((t) => t.stop()); localStreamRef.current = null; }
//     if (peerRef.current) { peerRef.current.close(); peerRef.current = null; }
//     if (localVideoRef.current) localVideoRef.current.srcObject = null;
//     if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
//     callStartTimeRef.current = null;
//     remoteIdRef.current = "";
//     setCallState("idle");
//     setIncomingCall(null);
//     setIsMuted(false);
//     setIsVideoOff(false);
//     setIsAudioOnly(false);
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // MEDIA TOGGLES
//   // ─────────────────────────────────────────────────────────────────────────
//   function toggleMute() {
//     if (!localStreamRef.current) return;
//     localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !t.enabled));
//     setIsMuted((p) => !p);
//   }

//   function toggleVideo() {
//     if (!localStreamRef.current) return;
//     localStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = !t.enabled));
//     setIsVideoOff((p) => !p);
//   }

//   const isInCall = callState === "in-call" || callState === "calling";

//   // ─────────────────────────────────────────────────────────────────────────
//   // STATUS ICON HELPERS
//   // ─────────────────────────────────────────────────────────────────────────
//   function statusIcon(entry) {
//     if (entry.type === "outgoing") {
//       if (entry.status === "answered") return { icon: "📤", color: "#4caf50", label: "Outgoing" };
//       if (entry.status === "rejected") return { icon: "📤", color: "#c62828", label: "Rejected" };
//       if (entry.status === "no-answer") return { icon: "📤", color: "#ff9800", label: "No Answer" };
//       return { icon: "📤", color: "#888", label: "Cancelled" };
//     } else {
//       if (entry.status === "answered") return { icon: "📥", color: "#4caf50", label: "Incoming" };
//       if (entry.status === "missed") return { icon: "📵", color: "#c62828", label: "Missed" };
//       if (entry.status === "rejected") return { icon: "📵", color: "#ff9800", label: "Declined" };
//       return { icon: "📥", color: "#888", label: "Incoming" };
//     }
//   }

//   // ─────────────────────────────────────────────────────────────────────────
//   // UI
//   // ─────────────────────────────────────────────────────────────────────────
//   return (
//     <div style={{ fontFamily: "sans-serif", padding: "24px", maxWidth: "720px", margin: "0 auto" }}>
//       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
//         <h2 style={{ margin: 0 }}>WebRTC 1-to-1 Call Demo</h2>
//         {/* history list  */}
//         <button onClick={() => { setShowHistory((p) => !p); setMissedCallBadge(0); }}
//           style={{ padding: "8px 14px", background: "#333", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", position: "relative" }}>
//           📋 Call History
//           {missedCallBadge > 0 && (
//             <span style={{ position: "absolute", top: "-6px", right: "-6px", background: "#c62828", color: "white", borderRadius: "50%", width: "20px", height: "20px", fontSize: "11px", display: "flex", alignItems: "center", justifyContent: "center" }}>
//               {missedCallBadge}
//             </span>
//           )}
//         </button>
//       </div>

//       {/* ── CALL HISTORY PANEL ── */}
//       {showHistory && (
//         <div style={{ marginBottom: "20px", border: "1px solid #ddd", borderRadius: "10px", overflow: "hidden" }}>
//           <div style={{ background: "#222", color: "white", padding: "10px 16px", fontWeight: "bold", fontSize: "14px" }}>
//             📋 Call History
//           </div>
//           {callHistory.length === 0 ? (
//             <div style={{ padding: "20px", color: "#888", textAlign: "center", fontSize: "14px" }}>No calls yet</div>
//           ) : (
//             <div style={{ maxHeight: "280px", overflowY: "auto" }}>
//               {callHistory.map((entry) => {
//                 const s = statusIcon(entry);
//                 return (
//                   <div key={entry.id} style={{ display: "flex", alignItems: "center", padding: "10px 16px", borderBottom: "1px solid #f0f0f0", gap: "12px" }}>
//                     <span style={{ fontSize: "20px" }}>{s.icon}</span>
//                     <div style={{ flex: 1 }}>
//                       <div style={{ fontWeight: "bold", fontSize: "13px", color: s.color }}>{s.label}</div>
//                       <div style={{ fontSize: "12px", color: "#555" }}>
//                         {entry.remoteId.slice(0, 20)}...
//                       </div>
//                     </div>
//                     <div style={{ textAlign: "right", fontSize: "12px", color: "#888" }}>
//                       <div>{formatTime(entry.timestamp)}</div>
//                       {entry.duration != null && (
//                         <div style={{ color: "#4caf50" }}>⏱ {formatDuration(entry.duration)}</div>
//                       )}
//                     </div>
//                   </div>
//                 );
//               })}
//             </div>
//           )}
//         </div>
//       )}

//       {/* ── SOCKET ── */}
//       <section style={{ marginBottom: "20px" }}>
//         <button onClick={connectSocket} disabled={isSocketConnected}
//           style={{ padding: "8px 16px", background: isSocketConnected ? "#4caf50" : "#1976d2", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>
//           {isSocketConnected ? "✅ Connected" : "Connect to Socket"}
//         </button>
//         {mySocketId && (
//           <p style={{ marginTop: "8px", fontSize: "13px", color: "#555" }}>
//             Your socket ID: <strong style={{ userSelect: "all" }}>{mySocketId}</strong>
//           </p>
//         )}
//       </section>

//       {/* ── CALL BUTTONS ── */}
//       {callState === "idle" && isSocketConnected && (
//         <section style={{ marginBottom: "20px" }}>
//           <input type="text" placeholder="Paste callee socket ID"
//             value={calleeId} onChange={(e) => setCalleeId(e.target.value)}
//             style={{ padding: "8px", width: "300px", borderRadius: "6px", border: "1px solid #ccc", marginRight: "8px", marginBottom: "8px" }} />
//           <br />
//           <button onClick={() => initiateCall(true)}
//             style={{ padding: "8px 14px", background: "#388e3c", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "8px" }}>
//             📹 Call with Video
//           </button>
//           <button onClick={() => initiateCall(false)}
//             style={{ padding: "8px 14px", background: "#1976d2", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>
//             🎤 Call Audio Only
//           </button>
//         </section>
//       )}

//       {/* ── CALLING STATE (with timeout countdown + cancel) ── */}
//       {callState === "calling" && (
//         <section style={{ padding: "16px", background: "#e3f2fd", borderRadius: "8px", marginBottom: "20px" }}>
//           <p style={{ margin: "0 0 8px", color: "#1976d2", fontWeight: "bold" }}>
//             ⏳ Calling... {timeoutCountdown > 0 && `(${timeoutCountdown}s)`}
//           </p>
//           <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#555" }}>
//             Waiting for the other person to answer. Auto-cancels in {timeoutCountdown}s.
//           </p>
//           {/* Progress bar */}
//           <div style={{ background: "#bbdefb", borderRadius: "4px", height: "6px", marginBottom: "12px" }}>
//             <div style={{
//               height: "6px", borderRadius: "4px", background: "#1976d2",
//               width: `${(timeoutCountdown / CALL_TIMEOUT_SECONDS) * 100}%`,
//               transition: "width 1s linear",
//             }} />
//           </div>
//           <button onClick={() => cancelCall(remoteIdRef.current, false)}
//             style={{ padding: "8px 14px", background: "#c62828", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>
//             ❌ Cancel Call
//           </button>
//         </section>
//       )}

//       {/* ── INCOMING CALL ── */}
//       {callState === "incoming" && incomingCall && (
//         <section style={{ padding: "16px", background: "#fff3e0", borderRadius: "8px", marginBottom: "20px" }}>
//           <p style={{ margin: "0 0 8px" }}>📲 Incoming call from:</p>
//           <p style={{ margin: "0 0 12px", fontWeight: "bold", fontSize: "13px", wordBreak: "break-all" }}>{incomingCall.callerId}</p>
//           <button onClick={() => acceptCall(true)}
//             style={{ padding: "8px 14px", background: "#388e3c", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "8px" }}>
//             📹 Accept with Video
//           </button>
//           <button onClick={() => acceptCall(false)}
//             style={{ padding: "8px 14px", background: "#1976d2", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "8px" }}>
//             🎤 Accept Audio Only
//           </button>
//           <button onClick={rejectCall}
//             style={{ padding: "8px 14px", background: "#c62828", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>
//             ❌ Reject
//           </button>
//         </section>
//       )}

//       {/* ── AUDIO ONLY UI ── */}
//       {isInCall && isAudioOnly ? (
//         <section style={{ marginBottom: "16px" }}>
//           <div style={{
//             display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
//             width: "300px", height: "200px", borderRadius: "12px", background: "#1a1a2e",
//             border: isSpeaking ? "3px solid #4caf50" : "3px solid #333",
//             transition: "border-color 0.15s ease",
//           }}>
//             <div style={{
//               width: "80px", height: "80px", borderRadius: "50%",
//               background: isSpeaking ? "#4caf50" : "#444",
//               display: "flex", alignItems: "center", justifyContent: "center",
//               fontSize: "36px",
//               boxShadow: isSpeaking ? "0 0 0 8px rgba(76,175,80,0.25)" : "none",
//               transition: "background 0.15s ease, box-shadow 0.15s ease",
//             }}>🎤</div>
//             <p style={{ color: "white", marginTop: "12px", fontSize: "14px" }}>
//               {isMuted ? "🔇 Muted" : isSpeaking ? "🟢 Speaking..." : "🔵 Connected — Audio Only"}
//             </p>
//           </div>
//         </section>
//       ) : (
//         /* ── VIDEO UI ── */
//         <section style={{ display: "flex", gap: "16px", marginBottom: "16px", flexWrap: "wrap" }}>
//           <div>
//             <p style={{ margin: "0 0 4px", fontSize: "13px", color: "#555" }}>You (local)</p>
//             <video ref={localVideoRef} autoPlay muted playsInline
//               style={{ width: "300px", height: "200px", background: "#111", borderRadius: "8px", objectFit: "cover" }} />
//           </div>
//           <div>
//             <p style={{ margin: "0 0 4px", fontSize: "13px", color: "#555" }}>Remote</p>
//             <video ref={remoteVideoRef} autoPlay playsInline
//               style={{ width: "300px", height: "200px", background: "#111", borderRadius: "8px", objectFit: "cover" }} />
//           </div>
//         </section>
//       )}

//       {/* ── IN-CALL CONTROLS ── */}
//       {callState === "in-call" && (
//         <section style={{ display: "flex", gap: "10px" }}>
//           <button onClick={toggleMute}
//             style={{ padding: "8px 14px", background: isMuted ? "#c62828" : "#424242", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>
//             {isMuted ? "🔇 Unmute" : "🎤 Mute"}
//           </button>
//           {!isAudioOnly && (
//             <button onClick={toggleVideo}
//               style={{ padding: "8px 14px", background: isVideoOff ? "#c62828" : "#424242", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>
//               {isVideoOff ? "📵 Start Video" : "📹 Stop Video"}
//             </button>
//           )}
//           <button onClick={endCall}
//             style={{ padding: "8px 14px", background: "#c62828", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>
//             📴 End Call
//           </button>
//         </section>
//       )}
//     </div>
//   );
// }
import React, { useRef, useState } from "react";
import { io } from "socket.io-client";

const ICE_SERVERS = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

const App = () => {
  const [isSocketConnected, setIsSocketConnected] = useState(false);
  const socketRef = useRef();
  const socketId = useRef();

  const [missedCallArray, setMissedCallArray] = useState([]);
  const [calleeId, setCalleeId] = useState("");
  const [callState, setCallState] = useState(null); // null | "calling" | "incoming" | "in-call"
  const [incommingCall, setIncommingCall] = useState(null);

  // ── in-call UI state ──────────────────────────────────────────────────────
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isAudioOnly, setIsAudioOnly] = useState(false);

  const localVideoRef = useRef();
  const remoteVideoRef = useRef();
  const localStreamRef = useRef();
  const peerRef = useRef();
  const remoteIdRef = useRef();

  // ── Peer connection ────────────────────────────────────────────────────────
  function createPeerConnection(targetId) {
    const peer = new RTCPeerConnection(ICE_SERVERS);

    peer.onicecandidate = (e) => {
      if (e.candidate)
        // FIX #7: was "ice-candiadte" (typo) → now "ice-candidate"
        socketRef.current.emit("ice-candidate", targetId, e.candidate);
    };

    peer.ontrack = (e) => {
      if (remoteVideoRef.current)
        remoteVideoRef.current.srcObject = e.streams[0];
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) =>
        peer.addTrack(t, localStreamRef.current)
      );
    }

    peer.onconnectionstatechange = () => {
      if (
        peer.connectionState === "disconnected" ||
        peer.connectionState === "failed"
      ) {
        cleanupCall();
      }
    };

    return peer;
  }

  // ── Get local media ────────────────────────────────────────────────────────
  async function getLocalStream(withVideo) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: withVideo,
        audio: true,
      });
      localStreamRef.current = stream;
      // FIX #1: was "srcObj" → now "srcObject"
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      return stream;
    } catch (e) {
      console.error("getUserMedia error:", e.message);
    }
  }

  // ── Initiate call ──────────────────────────────────────────────────────────
  async function initiateCall(withVideo) {
    if (!calleeId || !isSocketConnected) return;
    setIsAudioOnly(!withVideo);

    const stream = await getLocalStream(withVideo);
    if (!stream) return;

    remoteIdRef.current = calleeId;
    const peer = createPeerConnection(calleeId);
    peerRef.current = peer;

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);
    socketRef.current.emit("call-user", calleeId, socketRef.current.id, offer);
    setCallState("calling"); // FIX #4: show "Calling..." section only now
  }

  // ── Accept incoming call ───────────────────────────────────────────────────
  async function acceptCall(withVideo) {
    if (!incommingCall) return;
    setIsAudioOnly(!withVideo);

    const stream = await getLocalStream(withVideo);
    if (!stream) return;

    const peer = createPeerConnection(incommingCall.callerId);
    peerRef.current = peer;
    remoteIdRef.current = incommingCall.callerId;

    await peer.setRemoteDescription(
      new RTCSessionDescription(incommingCall.offer)
    );
    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);
    socketRef.current.emit("answer-call", incommingCall.callerId, answer);
    setCallState("in-call");
  }

  // ── In-call controls ───────────────────────────────────────────────────────
  function toggleMute() {
    if (!localStreamRef.current) return;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !t.enabled;
    });
    setIsMuted((prev) => !prev);
  }

  function toggleVideo() {
    if (!localStreamRef.current) return;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !t.enabled;
    });
    setIsVideoOff((prev) => !prev);
  }

  function endCall() {
    socketRef.current.emit("end-call", remoteIdRef.current);
    cleanupCall();
  }

  function cancelCall() {
    socketRef.current.emit(
      "call-cancelled",
      remoteIdRef.current,
      socketRef.current.id
    );
    cleanupCall();
  }

  function cleanupCall() {
    if (peerRef.current) {
      peerRef.current.close();
      peerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    remoteIdRef.current = null;
    setCallState(null);
    setIncommingCall(null);
    setIsMuted(false);
    setIsVideoOff(false);
  }

  // ── Connect socket ─────────────────────────────────────────────────────────
  function connectSocket() {
    if (socketRef.current) return;
    socketRef.current = io("http://localhost:3000");

    socketRef.current.on("connect", () => {
      setIsSocketConnected(true);
      socketId.current = socketRef.current.id;
      socketRef.current.emit("setup", socketRef.current.id);
    });

    // FIX #5: server emits "missed-calls" (plural) — match it here
    socketRef.current.on("missed-calls", (calls) => {
      setMissedCallArray(
        calls.map((val) => ({
          type: "incoming",
          status: "missed",
          remoteId: val.callerId,
          timestamp: val.timestamp,
          duration: null,
        }))
      );
    });

    socketRef.current.on("incomming-call", (data) => {
      setIncommingCall(data);
      setCallState("incoming");
    });

    socketRef.current.on("call-answered", async (data) => {
      setCallState("in-call");
      // FIX #6 & #9: server now sends raw answer; unwrap safely either way
      const sdp = data?.answer ?? data;
      await peerRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
    });

    socketRef.current.on("ice-candidate", async (candidate) => {
      if (!peerRef.current) return;
      try {
        await peerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        console.error("ICE error:", e);
      }
    });

    socketRef.current.on("call-ended", () => cleanupCall());
    socketRef.current.on("call-rejected", () => cleanupCall());
    socketRef.current.on("call-cancelled", () => cleanupCall());
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{ padding: "20px", fontFamily: "sans-serif", maxWidth: "700px" }}>
      <h2>WebRTC Test</h2>

      {/* ── Connect ── */}
      <section style={{ marginBottom: "20px" }}>
        <button
          onClick={connectSocket}
          disabled={isSocketConnected}
          style={{
            padding: "8px 16px",
            background: isSocketConnected ? "#4caf50" : "#1976d2",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
          }}
        >
          {isSocketConnected ? "✅ Connected" : "Connect to Socket"}
        </button>
        {isSocketConnected && (
          <p style={{ marginTop: "8px", fontSize: "13px", color: "#555" }}>
            Your socket ID:{" "}
            <strong style={{ userSelect: "all" }}>{socketRef.current?.id}</strong>
          </p>
        )}
      </section>

      {/* ── Dial ── */}
      {isSocketConnected && callState === null && (
        <section style={{ marginBottom: "20px" }}>
          <input
            type="text"
            placeholder="Paste callee socket ID"
            value={calleeId}
            onChange={(e) => setCalleeId(e.target.value)}
            style={{
              padding: "8px",
              width: "300px",
              borderRadius: "6px",
              border: "1px solid #ccc",
              marginRight: "8px",
              marginBottom: "8px",
            }}
          />
          <br />
          <button
            onClick={() => initiateCall(true)}
            style={{ padding: "8px 14px", background: "#388e3c", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "8px" }}
          >
            📹 Call with Video
          </button>
          <button
            onClick={() => initiateCall(false)}
            style={{ padding: "8px 14px", background: "#1976d2", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
          >
            🎤 Call Audio Only
          </button>
        </section>
      )}

      {/* ── Calling… (outgoing ringing) ── FIX #4: was always shown ── */}
      {callState === "calling" && (
        <section style={{ padding: "16px", background: "#e3f2fd", borderRadius: "8px", marginBottom: "20px" }}>
          <p style={{ margin: "0 0 8px", color: "#1976d2", fontWeight: "bold" }}>⏳ Calling…</p>
          <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#555" }}>
            Waiting for the other person to answer.
          </p>
          <button
            onClick={cancelCall}
            style={{ padding: "8px 14px", background: "#c62828", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
          >
            ❌ Cancel Call
          </button>
        </section>
      )}

      {/* ── Incoming call ── */}
      {callState === "incoming" && incommingCall && (
        <section style={{ padding: "16px", background: "#fff3e0", borderRadius: "8px", marginBottom: "20px" }}>
          <p style={{ margin: "0 0 8px" }}>📲 Incoming call from:</p>
          <p style={{ margin: "0 0 12px", fontWeight: "bold", fontSize: "13px", wordBreak: "break-all" }}>
            {incommingCall.callerId}
          </p>
          <button onClick={() => acceptCall(true)} style={{ padding: "8px 14px", background: "#388e3c", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "8px" }}>
            📹 Accept with Video
          </button>
          <button onClick={() => acceptCall(false)} style={{ padding: "8px 14px", background: "#1976d2", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "8px" }}>
            🎤 Accept Audio Only
          </button>
          <button
            onClick={() => { socketRef.current.emit("reject-call", incommingCall.callerId); cleanupCall(); }}
            style={{ padding: "8px 14px", background: "#c62828", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
          >
            ❌ Reject
          </button>
        </section>
      )}

      {/* ── Videos ── */}
      <section style={{ display: "flex", gap: "16px", marginBottom: "16px", flexWrap: "wrap" }}>
        <div>
          <p style={{ margin: "0 0 4px", fontSize: "13px", color: "#555" }}>You (local)</p>
          <video ref={localVideoRef} autoPlay muted playsInline
            style={{ width: "300px", height: "200px", background: "#111", borderRadius: "8px", objectFit: "cover" }} />
        </div>
        <div>
          <p style={{ margin: "0 0 4px", fontSize: "13px", color: "#555" }}>Remote</p>
          <video ref={remoteVideoRef} autoPlay playsInline
            style={{ width: "300px", height: "200px", background: "#111", borderRadius: "8px", objectFit: "cover" }} />
        </div>
      </section>

      {/* ── In-call controls ── */}
      {callState === "in-call" && (
        <section style={{ display: "flex", gap: "10px" }}>
          <button
            onClick={toggleMute}
            style={{ padding: "8px 14px", background: isMuted ? "#c62828" : "#424242", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
          >
            {isMuted ? "🔇 Unmute" : "🎤 Mute"}
          </button>
          {!isAudioOnly && (
            <button
              onClick={toggleVideo}
              style={{ padding: "8px 14px", background: isVideoOff ? "#c62828" : "#424242", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
            >
              {isVideoOff ? "📵 Start Video" : "📹 Stop Video"}
            </button>
          )}
          <button
            onClick={endCall}
            style={{ padding: "8px 14px", background: "#c62828", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
          >
            📴 End Call
          </button>
        </section>
      )}

      {/* ── Missed calls log ── */}
      {missedCallArray.length > 0 && (
        <section style={{ marginTop: "24px" }}>
          <h4>Missed Calls</h4>
          {missedCallArray.map((c, i) => (
            <div key={i} style={{ fontSize: "13px", color: "#555", marginBottom: "4px" }}>
              📵 {c.remoteId} — {new Date(c.timestamp).toLocaleTimeString()}
            </div>
          ))}
        </section>
      )}
    </div>
  );
};

export default App;