/* CircleX audio/video calling powered by the CircleX LiveKit token service. */
(() => {
  const TOKEN_ENDPOINT = "https://circlex-livekit-server.onrender.com/token";
  const $ = id => document.getElementById(id);
  let room = null, activeInvite = null, incomingInvite = null, ringtoneTimer = null, audioContext = null, callAttempt = 0;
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
    modal.innerHTML = '<div class="cx-call-card"><div class="cx-call-top"><div class="cx-call-heading"><strong id="cx-call-title">CircleX Call</strong><span id="cx-call-status">Connecting…</span></div><div class="cx-window-actions"><button type="button" id="cx-call-minimize" title="Minimize">—</button><button type="button" id="cx-call-maximize" title="Maximize">□</button><button type="button" id="cx-call-fullscreen" title="Full screen">⛶</button></div></div><div id="cx-screen-stage" class="cx-screen-stage hidden"><div class="cx-screen-stage-head"><strong id="cx-screen-stage-label">Screen sharing</strong><button type="button" id="cx-screen-stage-fullscreen">Full screen</button></div><div id="cx-screen-stage-content"></div></div><div id="cx-call-media" class="cx-call-media"><div class="cx-local-tile"><video id="cx-local-video" autoplay playsinline muted></video><span>You</span></div><div id="cx-remote-media"></div><div id="cx-remote-audio"></div></div><div id="cx-incoming-actions" class="cx-call-actions hidden"><button type="button" id="cx-call-accept" class="cx-call-accept">Accept</button><button type="button" id="cx-call-reject" class="cx-call-reject">Decline</button></div><div id="cx-outgoing-actions" class="cx-call-actions hidden"><button type="button" id="cx-call-cancel" class="cx-call-reject">Cancel call</button></div><div id="cx-active-actions" class="cx-call-actions hidden"><button type="button" id="cx-toggle-mic">Mute</button><button type="button" id="cx-toggle-camera">Camera off</button><button type="button" id="cx-share-screen">Share screen</button><button type="button" id="cx-stop-screen-share" class="hidden">Stop sharing</button><button type="button" id="cx-hangup" class="cx-call-reject">End call</button></div></div>';
    document.body.appendChild(modal);
    // Drag the call window by its title area; resize from any edge/corner.
    const card = modal.querySelector(".cx-call-card");
    const heading = modal.querySelector(".cx-call-heading");
    heading.style.cursor = "grab";
    heading.style.touchAction = "none";
    const resizeDirections = ["n","s","e","w","ne","nw","se","sw"];
    resizeDirections.forEach(dir => {
      const handle = document.createElement("div");
      handle.className = "cx-resize-handle cx-resize-" + dir;
      handle.dataset.direction = dir;
      handle.setAttribute("aria-label", "Resize call window");
      card.appendChild(handle);
      handle.addEventListener("pointerdown", event => {
        if (modal.classList.contains("cx-maximized") || document.fullscreenElement === modal) return;
        event.preventDefault(); event.stopPropagation();
        const rect = modal.getBoundingClientRect();
        const startX = event.clientX, startY = event.clientY;
        const start = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
        modal.style.left = start.left + "px"; modal.style.top = start.top + "px";
        modal.style.right = "auto"; modal.style.bottom = "auto";
        modal.classList.remove("cx-minimized");
        handle.setPointerCapture(event.pointerId);
        const move = e => {
          const dx = e.clientX - startX, dy = e.clientY - startY;
          let left = start.left, top = start.top, width = start.width, height = start.height;
          if (dir.includes("e")) width = Math.max(280, start.width + dx);
          if (dir.includes("s")) height = Math.max(280, start.height + dy);
          if (dir.includes("w")) { width = Math.max(280, start.width - dx); left = start.left + start.width - width; }
          if (dir.includes("n")) { height = Math.max(280, start.height - dy); top = start.top + start.height - height; }
          width = Math.min(width, window.innerWidth);
          height = Math.min(height, window.innerHeight);
          left = Math.max(0, Math.min(left, window.innerWidth - width));
          top = Math.max(0, Math.min(top, window.innerHeight - height));
          modal.style.left = left + "px"; modal.style.top = top + "px";
          modal.style.width = width + "px"; modal.style.height = height + "px";
        };
        const done = () => {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", done);
          handle.removeEventListener("pointercancel", done);
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", done);
        handle.addEventListener("pointercancel", done);
      });
    });
    const titleBar = modal.querySelector(".cx-call-top");
    titleBar.style.cursor = "grab";
    titleBar.style.touchAction = "none";
    titleBar.addEventListener("pointerdown", event => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      if (event.target.closest("button") || modal.classList.contains("cx-maximized") ||
          modal.classList.contains("cx-minimized") || document.fullscreenElement === modal) return;
      event.preventDefault();
      const rect = modal.getBoundingClientRect();
      const pointerId = event.pointerId;
      const offsetX = event.clientX - rect.left;
      const offsetY = event.clientY - rect.top;
      // Convert the anchored bottom/right position to explicit viewport coordinates.
      modal.style.left = rect.left + "px";
      modal.style.top = rect.top + "px";
      modal.style.right = "auto";
      modal.style.bottom = "auto";
      titleBar.style.cursor = "grabbing";
      const move = e => {
        if (e.pointerId !== pointerId) return;
        e.preventDefault();
        const maxLeft = Math.max(0, window.innerWidth - modal.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - modal.offsetHeight);
        const left = Math.max(0, Math.min(maxLeft, e.clientX - offsetX));
        const top = Math.max(0, Math.min(maxTop, e.clientY - offsetY));
        modal.style.left = left + "px";
        modal.style.top = top + "px";
      };
      const done = e => {
        if (e && e.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", done, true);
        window.removeEventListener("pointercancel", done, true);
        titleBar.style.cursor = "grab";
      };
      window.addEventListener("pointermove", move, { capture: true, passive: false });
      window.addEventListener("pointerup", done, true);
      window.addEventListener("pointercancel", done, true);
    });
    $("cx-audio-call").addEventListener("click", () => startCall(false));
    $("cx-video-call").addEventListener("click", () => startCall(true));
    $("cx-call-accept").addEventListener("click", acceptIncoming);
    $("cx-call-reject").addEventListener("click", rejectIncoming);
    $("cx-call-cancel").addEventListener("click", cancelOutgoingCall);
    $("cx-hangup").addEventListener("click", hangup);
    $("cx-toggle-mic").addEventListener("click", toggleMic);
    $("cx-toggle-camera").addEventListener("click", toggleCamera);
    $("cx-share-screen").addEventListener("click", toggleScreenShare);
    $("cx-stop-screen-share").addEventListener("click", stopScreenShare);
    $("cx-call-minimize").addEventListener("click", () => { const minimized = $("cx-call-modal").classList.toggle("cx-minimized"); $("cx-call-minimize").textContent = minimized ? "↗" : "—"; $("cx-call-minimize").title = minimized ? "Restore call" : "Minimize"; });
    $("cx-call-maximize").addEventListener("click", () => { $("cx-call-modal").classList.remove("cx-minimized"); $("cx-call-minimize").textContent = "—"; $("cx-call-modal").classList.toggle("cx-maximized"); });
    $("cx-call-fullscreen").addEventListener("click", () => { $("cx-call-modal").classList.remove("cx-minimized"); $("cx-call-minimize").textContent = "—"; toggleCallFullscreen(); });
    $("cx-screen-stage-fullscreen").addEventListener("click", toggleScreenFullscreen);
    $("cx-call-title").addEventListener("click", () => $("cx-call-modal").classList.remove("cx-minimized"));
  }

  function showCall(title, status) {
    $("cx-call-title").textContent = title || "CircleX Call";
    $("cx-call-status").textContent = status || "";
    $("cx-call-modal").classList.remove("hidden", "cx-minimized");
  }
  function hideCall() {
    $("cx-call-modal")?.classList.add("hidden");
    $("cx-incoming-actions")?.classList.add("hidden");
    $("cx-outgoing-actions")?.classList.add("hidden");
    $("cx-active-actions")?.classList.add("hidden");
    $("cx-remote-media")?.replaceChildren();
    $("cx-screen-stage-content")?.replaceChildren();
    $("cx-screen-stage")?.classList.add("hidden");
    $("cx-call-modal")?.classList.remove("cx-minimized", "cx-maximized");
    if ($("cx-call-modal")) { $("cx-call-modal").style.left = ""; $("cx-call-modal").style.top = ""; $("cx-call-modal").style.right = ""; $("cx-call-modal").style.bottom = ""; $("cx-call-modal").style.width = ""; $("cx-call-modal").style.height = ""; }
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

  function isScreenShareTrack(track) {
    const source = track?.source;
    return source === LivekitClient?.Track?.Source?.ScreenShare || source === "screen_share";
  }

  async function toggleCallFullscreen() {
    const el = $("cx-call-modal");
    try { if (document.fullscreenElement === el) await document.exitFullscreen(); else await el.requestFullscreen(); } catch (_) { showToast("Fullscreen এই browser-এ সমর্থিত নয়", "error"); }
  }
  async function toggleScreenFullscreen() {
    const el = $("cx-screen-stage-content");
    try { if (document.fullscreenElement === el) await document.exitFullscreen(); else await el.requestFullscreen(); } catch (_) { showToast("Screen fullscreen চালু করা যায়নি", "error"); }
  }

  async function connectRoom(roomName, video, attemptId = null) {
    if (!window.LivekitClient?.Room) throw new Error("Call SDK load হয়নি; পেজ reload করে চেষ্টা করুন");
    const credentials = await getRoomToken(roomName);
    if (attemptId !== null && attemptId !== callAttempt) return;
    room = new LivekitClient.Room({ adaptiveStream: true, dynacast: true });
    room.on(LivekitClient.RoomEvent.TrackSubscribed, (track, publication, participant) => {
      const el = track.attach();
      if (track.kind === LivekitClient.Track.Kind.Video) {
        const tile = document.createElement("div");
        tile.className = isScreenShareTrack(track) ? "cx-remote-tile cx-remote-screen-tile" : "cx-remote-tile";
        tile.dataset.trackSid = publication.trackSid || "";
        el.className = isScreenShareTrack(track) ? "cx-remote-video cx-screen-video" : "cx-remote-video";
        tile.appendChild(el);
        const label = document.createElement("span");
        label.className = "cx-tile-label";
        label.textContent = isScreenShareTrack(track) ? participant.identity + " — Screen" : participant.identity;
        tile.appendChild(label);
        if (isScreenShareTrack(track)) {
          $("cx-screen-stage-content").appendChild(tile);
          $("cx-screen-stage").classList.remove("hidden");
          $("cx-screen-stage-label").textContent = participant.identity + " is sharing a screen";
          $("cx-call-status").textContent = "Already sharing a screen";
          $("cx-share-screen").disabled = true;
          $("cx-share-screen").textContent = "Already sharing";
          el.addEventListener("click", toggleScreenFullscreen);
        } else {
          $("cx-remote-media").appendChild(tile);
        }
      } else if (track.kind === LivekitClient.Track.Kind.Audio) {
        $("cx-remote-audio").appendChild(el);
      }
      $("cx-call-status").textContent = isScreenShareTrack(track) ? "Already sharing a screen" : participant.identity + " connected";
    });
    room.on(LivekitClient.RoomEvent.LocalTrackUnpublished, publication => {
      if (publication?.source === LivekitClient.Track.Source.ScreenShare) {
        screenShareEnabled = false;
        $("cx-share-screen").classList.remove("hidden");
        $("cx-stop-screen-share").classList.add("hidden");
        $("cx-call-status").textContent = "Connected";
      }
    });
    room.on(LivekitClient.RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
      track.detach().forEach(el => el.remove());
      const sid = publication?.trackSid;
      if (sid) document.querySelectorAll('[data-track-sid="' + sid + '"]').forEach(node => node.remove());
      if (isScreenShareTrack(track) && !$("cx-screen-stage-content").querySelector("video")) {
        $("cx-screen-stage").classList.add("hidden");
        $("cx-share-screen").disabled = false;
        $("cx-share-screen").textContent = "Share screen";
        $("cx-call-status").textContent = "Connected";
      }
    });
    room.on(LivekitClient.RoomEvent.ParticipantConnected, p => { $("cx-call-status").textContent = p.identity + " connected"; });
    room.on(LivekitClient.RoomEvent.ParticipantDisconnected, p => {
      $("cx-remote-media").querySelectorAll(".cx-remote-tile").forEach(tile => {
        if (tile.textContent.includes(p.identity)) tile.remove();
      });
      $("cx-call-status").textContent = "Connected";
    });
    room.on(LivekitClient.RoomEvent.Disconnected, () => { if (room) { room = null; hideCall(); } });
    await room.connect(credentials.url, credentials.token);
    if (attemptId !== null && attemptId !== callAttempt) { const cancelledRoom = room; room = null; await cancelledRoom.disconnect(); return; }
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
    $("cx-outgoing-actions").classList.add("hidden");
    $("cx-active-actions").classList.remove("hidden");
    $("cx-toggle-mic").textContent = "Mute";
    $("cx-toggle-camera").textContent = video ? "Camera off" : "Camera on";
    callStartedAt = Date.now();
    $("cx-call-status").textContent = "Connected";
  }

  async function startCall(video) {
    const attemptId = ++callAttempt;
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
      showCall(video ? "Video call" : "Voice call", "Calling…");
      $("cx-incoming-actions").classList.add("hidden");
      $("cx-active-actions").classList.add("hidden");
      $("cx-outgoing-actions").classList.remove("hidden");
      await Promise.all(recipients.map(target => db.ref("callInvites/" + target + "/" + callId).set(call)));
      await connectRoom(chat.chatId, video, attemptId);
      if (attemptId !== callAttempt) return;
      showToast("Call শুরু হয়েছে", "success");
    } catch (e) {
      if (attemptId !== callAttempt) return;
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
  async function cancelOutgoingCall() {
    if (!activeInvite) return;
    callAttempt++;
    await hangup();
    showToast("Call cancelled", "info");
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
  async function stopScreenShare() {
    if (!room || !screenShareEnabled) return;
    try {
      await room.localParticipant.setScreenShareEnabled(false);
      screenShareEnabled = false;
      $("cx-share-screen").classList.remove("hidden");
      $("cx-stop-screen-share").classList.add("hidden");
      $("cx-call-status").textContent = "Connected";
    } catch (e) { showToast("Screen share বন্ধ করা যায়নি: " + (e.message || ""), "error"); }
  }

  async function hangup() {
    stopRingtone();
    if (room) { const old = room; room = null; await old.disconnect(); }
    if (activeInvite) {
      await Promise.all(activeInvite.recipients.map(target => db.ref("callInvites/" + target + "/" + activeInvite.callId).remove().catch(() => {})));
    }
    activeInvite = null; incomingInvite = null; screenShareEnabled = false; $("cx-share-screen")?.classList.remove("hidden"); $("cx-stop-screen-share")?.classList.add("hidden"); hideCall();
  }

  document.addEventListener("DOMContentLoaded", () => {
    ensureUI();
    auth.onAuthStateChanged(user => { if (user) listenForCalls(user); });
  });
})();
