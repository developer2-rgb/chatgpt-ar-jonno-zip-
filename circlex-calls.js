/* CircleX audio/video calling powered by the CircleX LiveKit token service. */
(() => {
  const TOKEN_ENDPOINT = "https://circlex-livekit-server.onrender.com/token";
  const $ = id => document.getElementById(id);
  let room = null, activeInvite = null, incomingInvite = null, ringtoneTimer = null, audioContext = null;
  let micEnabled = true, cameraEnabled = false, screenShareEnabled = false, callStartedAt = 0;

  function ensureUI() {
    const actions = document.querySelector(".chat-header-actions");
    if (!actions || $("cx-call-modal")) return;
    const audio = document.createElement("button");
    audio.type = "button"; audio.id = "cx-audio-call"; audio.className = "icon-btn"; audio.title = "Voice call"; audio.textContent = "☎";
    const video = document.createElement("button");
    video.type = "button"; video.id = "cx-video-call"; video.className = "icon-btn"; video.title = "Video call"; video.textContent = "▣";
    actions.prepend(video); actions.prepend(audio);

    const modal = document.createElement("div");
    modal.id = "cx-call-modal"; modal.className = "cx-call-modal hidden";
    modal.innerHTML = '<div class="cx-call-card"><div class="cx-call-top"><strong id="cx-call-title">CircleX Call</strong><span id="cx-call-status">Connecting…</span></div><div id="cx-call-media" class="cx-call-media"><video id="cx-local-video" autoplay playsinline muted></video><div id="cx-remote-media"></div><div id="cx-remote-audio"></div></div><div id="cx-incoming-actions" class="cx-call-actions hidden"><button type="button" id="cx-call-accept" class="cx-call-accept">Accept</button><button type="button" id="cx-call-reject" class="cx-call-reject">Decline</button></div><div id="cx-active-actions" class="cx-call-actions hidden"><button type="button" id="cx-toggle-mic">Mute</button><button type="button" id="cx-toggle-camera">Camera off</button><button type="button" id="cx-share-screen">Share screen</button><button type="button" id="cx-hangup" class="cx-call-reject">End call</button></div></div>';
    document.body.appendChild(modal);
    $("cx-audio-call").addEventListener("click", () => startCall(false));
    $("cx-video-call").addEventListener("click", () => startCall(true));
    $("cx-call-accept").addEventListener("click", acceptIncoming);
    $("cx-call-reject").addEventListener("click", rejectIncoming);
    $("cx-hangup").addEventListener("click", hangup);
    $("cx-toggle-mic").addEventListener("click", toggleMic);
    $("cx-toggle-camera").addEventListener("click", toggleCamera);
    $("cx-share-screen").addEventListener("click", toggleScreenShare);
  }

  function showCall(title, status) {
    $("cx-call-title").textContent = title || "CircleX Call";
    $("cx-call-status").textContent = status || "";
    $("cx-call-modal").classList.remove("hidden");
  }
  function hideCall() {
    $("cx-call-modal")?.classList.add("hidden");
    $("cx-incoming-actions")?.classList.add("hidden");
    $("cx-active-actions")?.classList.add("hidden");
    $("cx-remote-media")?.replaceChildren();
    $("cx-remote-audio")?.replaceChildren();
    const local = $("cx-local-video"); if(local) local.srcObject = null;
  }
  function startRingtone() {
    stopRingtone();
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioContext = new Ctx();
      const beep = () => {
        if (!audioContext || audioContext.state === "closed") return;
        const osc = audioContext.createOscillator(), gain = audioContext.createGain();
        osc.type = "sine"; osc.frequency.value = 740;
        gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.12, audioContext.currentTime + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.32);
        osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime + 0.34);
      };
      beep(); ringtoneTimer = setInterval(beep, 850);
    } catch (_) {}
  }
  function stopRingtone() {
    if (ringtoneTimer) clearInterval(ringtoneTimer);
    ringtoneTimer = null;
    if (audioContext && audioContext.state !== "closed") audioContext.close().catch(() => {});
    audioContext = null;
  }
  function currentChat() { return typeof ChatManager !== "undefined" ? ChatManager.currentChat : null; }
  function currentUid() { return auth?.currentUser?.uid || ""; }
  function makeCallId() { return db.ref("callInvites").push().key; }

  async function getRoomToken(roomName) {
    const user = auth.currentUser;
    if (!user) throw new Error("লগইন করা প্রয়োজন");
    const idToken = await user.getIdToken();
    const response = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
      body: JSON.stringify({ roomName })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token || !data.url) throw new Error(data.error || "Call token পাওয়া যায়নি");
    return data;
  }

  async function connectRoom(roomName, video) {
    if (!window.LivekitClient?.Room) throw new Error("Call SDK load হয়নি; পেজ reload করে চেষ্টা করুন");
    const credentials = await getRoomToken(roomName);
    room = new LivekitClient.Room({ adaptiveStream: true, dynacast: true });
    room.on(LivekitClient.RoomEvent.TrackSubscribed, (track, publication, participant) => {
      const el = track.attach();
      if (track.kind === LivekitClient.Track.Kind.Video) {
        el.className = "cx-remote-video"; $("cx-remote-media").appendChild(el);
      } else if (track.kind === LivekitClient.Track.Kind.Audio) {
        $("cx-remote-audio").appendChild(el);
      }
      $("cx-call-status").textContent = participant.identity + " connected";
    });
    room.on(LivekitClient.RoomEvent.TrackUnsubscribed, track => track.detach().forEach(el => el.remove()));
    room.on(LivekitClient.RoomEvent.ParticipantConnected, p => { $("cx-call-status").textContent = p.identity + " connected"; });
    room.on(LivekitClient.RoomEvent.Disconnected, () => { if (room) { room = null; hideCall(); } });
    await room.connect(credentials.url, credentials.token);
    await room.localParticipant.setMicrophoneEnabled(true);
    await room.localParticipant.setCameraEnabled(!!video);
    micEnabled = true; cameraEnabled = !!video;
    if (video) {
      const pubs = [...room.localParticipant.videoTrackPublications.values()];
      const localTrack = pubs.find(p => p.track)?.track;
      if (localTrack) {
        const el = localTrack.attach($("cx-local-video"));
        el.className = "cx-local-video";
      }
    }
    $("cx-incoming-actions").classList.add("hidden");
    $("cx-active-actions").classList.remove("hidden");
    $("cx-toggle-mic").textContent = "Mute";
    $("cx-toggle-camera").textContent = video ? "Camera off" : "Camera on";
    callStartedAt = Date.now();
    $("cx-call-status").textContent = "Connected";
  }

  async function startCall(video) {
    const chat = currentChat(), uid = currentUid();
    if (!chat || !uid) return showToast("আগে একটি chat খুলুন", "error");
    if (room) return showToast("একটি call ইতিমধ্যে চলছে", "info");
    const callId = makeCallId();
    const call = { callId, chatId: chat.chatId, roomName: chat.chatId, callerUid: uid,
      callerName: AuthManager.currentProfile?.name || "CircleX Member", type: video ? "video" : "audio",
      createdAt: Date.now(), status: "ringing" };
    let recipients = [];
    if (chat.type === "direct") recipients = [chat.peerUid];
    else recipients = Object.keys(chat.rawGroup?.members || {}).filter(id => id !== uid);
    if (!recipients.length) return showToast("এই chat-এ অন্য member নেই", "error");
    try {
      activeInvite = { callId, recipients, chatId: chat.chatId };
      await Promise.all(recipients.map(target => db.ref("callInvites/" + target + "/" + callId).set(call)));
      showCall(video ? "Video call" : "Voice call", "Calling…");
      await connectRoom(chat.chatId, video);
      showToast("Call শুরু হয়েছে", "success");
    } catch (e) {
      await Promise.all(recipients.map(target => db.ref("callInvites/" + target + "/" + callId).remove().catch(() => {})));
      activeInvite = null; await hangup(); showToast(e.message || "Call শুরু করা যায়নি", "error");
    }
  }

  function listenForCalls(user) {
    if (!user) return;
    const ref = db.ref("callInvites/" + user.uid);
    ref.off();
    ref.on("child_added", snap => {
      const invite = snap.val();
      if (!invite || invite.status !== "ringing" || Date.now() - Number(invite.createdAt || 0) > 120000 || room) return;
      incomingInvite = { ...invite, key: snap.key };
      $("cx-incoming-actions").classList.remove("hidden");
      $("cx-active-actions").classList.add("hidden");
      showCall((invite.type === "video" ? "Incoming video call" : "Incoming voice call") + " — " + (invite.callerName || "Member"), "Incoming call…");
      startRingtone();
      if ("Notification" in window && Notification.permission === "granted") {
        try { new Notification("CircleX", { body: (invite.callerName || "Someone") + " is calling you" }); } catch (_) {}
      }
    });
  }

  async function acceptIncoming() {
    if (!incomingInvite) return;
    const invite = incomingInvite;
    stopRingtone();
    try {
      await db.ref("callInvites/" + currentUid() + "/" + invite.key).remove();
      await connectRoom(invite.roomName, invite.type === "video");
      incomingInvite = null;
    } catch (e) { showToast(e.message || "Call join করা যায়নি", "error"); await rejectIncoming(); }
  }
  async function rejectIncoming() {
    stopRingtone();
    if (incomingInvite) await db.ref("callInvites/" + currentUid() + "/" + incomingInvite.key).remove().catch(() => {});
    incomingInvite = null; hideCall();
  }
  async function toggleMic() {
    if (!room) return;
    micEnabled = !micEnabled; await room.localParticipant.setMicrophoneEnabled(micEnabled);
    $("cx-toggle-mic").textContent = micEnabled ? "Mute" : "Unmute";
  }
  async function toggleCamera() {
    if (!room) return;
    cameraEnabled = !cameraEnabled; await room.localParticipant.setCameraEnabled(cameraEnabled);
    $("cx-toggle-camera").textContent = cameraEnabled ? "Camera off" : "Camera on";
    if (!cameraEnabled) $("cx-local-video").srcObject = null;
    else {
      const pub = [...room.localParticipant.videoTrackPublications.values()].find(p => p.track);
      if (pub?.track) pub.track.attach($("cx-local-video"));
    }
  }
  async function toggleScreenShare() {
    if (!room) return;
    try {
      const enabled = screenShareEnabled;
      await room.localParticipant.setScreenShareEnabled(!enabled);
      screenShareEnabled = !enabled;
      $("cx-share-screen").textContent = enabled ? "Share screen" : "Stop sharing";
      $("cx-call-status").textContent = enabled ? "Connected" : "Sharing screen";
    } catch (e) {
      showToast("Screen share চালু করা যায়নি: " + (e.message || "permission denied"), "error");
    }
  }
  async function hangup() {
    stopRingtone();
    if (room) { const old = room; room = null; await old.disconnect(); }
    if (activeInvite) {
      await Promise.all(activeInvite.recipients.map(target => db.ref("callInvites/" + target + "/" + activeInvite.callId).remove().catch(() => {})));
    }
    activeInvite = null; incomingInvite = null; screenShareEnabled = false; hideCall();
  }

  document.addEventListener("DOMContentLoaded", () => {
    ensureUI();
    auth.onAuthStateChanged(user => { if (user) listenForCalls(user); });
  });
})();
