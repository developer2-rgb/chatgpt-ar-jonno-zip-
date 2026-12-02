// js/chat.js — Real-Time Messaging, Voice Notes, Long-Press Menu & Delete Choices
const CX_MESSAGE_SOUND_URL = "Itachi%20Mangekyou%20Sharingan%20Sound%20Effect%20%5BgXfLHWTP8fM%5D.mp3";
function playCircleXMessageSound() { try { const audio = new Audio(CX_MESSAGE_SOUND_URL); audio.volume = 0.7; const result = audio.play(); if (result?.catch) result.catch(() => {}); } catch (_) {} }

async function sendCircleXPushNotification(chatId, messageId) {
  try {
    const user = auth?.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    await fetch("https://circlex-livekit-server.onrender.com/push/message", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
      body: JSON.stringify({ chatId, messageId })
    });
  } catch (error) {
    console.warn("CircleX push notification request failed:", error?.message || error);
  }
}

// Render plain message text as safe clickable URLs. External links open a new tab;
// CircleX group invite URLs are intercepted by the in-app group preview.
function linkifyMessageText(value) {
  const text = String(value || "");
  const urlPattern = /https?:\/\/[^\s<>"']+/gi;
  let output = "", last = 0, match;
  while ((match = urlPattern.exec(text))) {
    const raw = match[0];
    const trailing = raw.match(/[),.!?;:]+$/)?.[0] || "";
    const urlText = trailing ? raw.slice(0, -trailing.length) : raw;
    let safeUrl = "";
    try {
      const parsed = new URL(urlText);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") safeUrl = parsed.href;
    } catch {}
    output += escapeHTML(text.slice(last, match.index));
    if (safeUrl) {
      output += '<a class="cx-message-link" href="' + escapeHTML(safeUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(urlText) + '</a>';
    } else {
      output += escapeHTML(urlText);
    }
    output += escapeHTML(trailing);
    last = match.index + raw.length;
  }
  output += escapeHTML(text.slice(last));
  return output;
}


const ChatManager = {
  currentUid: null,
  currentChat: null,
  messagesCache: {},
  replyTarget: null,
  editTargetId: null,
  contextTargetMsg: null,
  pendingDeleteMsg: null,
  messagesRef: null,
  typingRef: null,
  typingTimeout: null,
  _bound: false,
  _msgCtxBound: false,
  _delModalBound: false,

  init(uid) {
    this.currentUid = uid;
    if (typeof MediaManager !== "undefined") MediaManager.init();
    if (typeof VoiceRecorderManager !== "undefined") VoiceRecorderManager.init();
    this.bindEvents();
    this.bindMessageContextMenu();
    this.bindDeleteChoiceModal();
  },

  bindEvents() {
    if (this._bound) return;
    this._bound = true;

    const input = document.getElementById("message-input");
    const sendBtn = document.getElementById("send-message-btn");
    const emojiBtn = document.getElementById("emoji-toggle-btn");
    const emojiPicker = document.getElementById("emoji-picker");
    const cancelActionBtn = document.getElementById("cancel-action-btn");

    sendBtn?.addEventListener("click", () => this.sendMessage());

    input?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    input?.addEventListener("input", () => {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 110) + "px";
      this.broadcastTyping();
    });

    emojiBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      emojiPicker?.classList.toggle("hidden");
    });

    emojiPicker?.querySelectorAll("span").forEach((sp) => {
      sp.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!input) return;
        const em = sp.textContent || "";
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? input.value.length;
        input.value = input.value.slice(0, start) + em + input.value.slice(end);
        input.focus();
        input.selectionStart = input.selectionEnd = start + em.length;
        this.broadcastTyping();
      });
    });

    document.addEventListener("click", (e) => {
      if (emojiPicker && !emojiPicker.classList.contains("hidden") && !emojiPicker.contains(e.target) && e.target !== emojiBtn) {
        emojiPicker.classList.add("hidden");
      }
    });

    cancelActionBtn?.addEventListener("click", () => this.clearActionPreview());

    const openInfo = () => this.openChatInfoModal();
    document.getElementById("chat-info-btn")?.addEventListener("click", openInfo);
    document.getElementById("open-chat-info-trigger")?.addEventListener("click", openInfo);
  },

  cleanupListeners() {
    if (this.messagesRef) {
      this.messagesRef.off();
      this.messagesRef = null;
    }
    if (this.typingRef) {
      this.typingRef.off();
      this.typingRef = null;
    }
    if (this.currentChat && this.currentUid) {
      db.ref(`typing/${this.currentChat.chatId}/${this.currentUid}`).remove().catch(() => {});
    }
  },

  async openDirectChat(chatId, peer) {
    this.cleanupListeners();
    this.clearActionPreview();
    this.messagesCache = {};
    this.currentChat = {
      chatId,
      type: "direct",
      peerUid: peer.uid,
      title: peer.name,
      photoURL: peer.photoURL || ""
    };

    document.getElementById("empty-chat-state")?.classList.add("hidden");
    document.getElementById("active-chat-container")?.classList.remove("hidden");

    this.refreshHeaderPresence();
    // Establish both participants' direct-chat membership before subscribing to messages.
    const directSummaryUpdates = {};
    directSummaryUpdates[`userChats/${this.currentUid}/${chatId}/type`] = "direct";
    directSummaryUpdates[`userChats/${this.currentUid}/${chatId}/peerId`] = peer.uid;
    directSummaryUpdates[`userChats/${peer.uid}/${chatId}/type`] = "direct";
    directSummaryUpdates[`userChats/${peer.uid}/${chatId}/peerId`] = this.currentUid;
    await db.ref().update(directSummaryUpdates).catch(() => {});
    this.subscribeMessages(chatId);
    this.subscribeTyping(chatId);
    this.markUnreadCleared(chatId);
    if (typeof ChatListManager !== "undefined") {
      ChatListManager.renderChatsList();
    }
  },

  openGroupChat(chatId, group) {
    this.cleanupListeners();
    this.clearActionPreview();
    this.messagesCache = {};
    this.currentChat = {
      chatId,
      type: "group",
      title: group.name || "Squad Group",
      photoURL: group.photoURL || "",
      rawGroup: { id: chatId, ...group }
    };

    document.getElementById("empty-chat-state")?.classList.add("hidden");
    document.getElementById("active-chat-container")?.classList.remove("hidden");

    this.refreshHeaderPresence();
    this.subscribeMessages(chatId);
    this.subscribeTyping(chatId);
    this.markUnreadCleared(chatId);
    if (typeof ChatListManager !== "undefined") {
      ChatListManager.renderChatsList();
    }
  },

  refreshHeaderPresence() {
    if (!this.currentChat) return;
    const nameEl = document.getElementById("peer-name");
    const subEl = document.getElementById("peer-presence-text");
    const dotEl = document.getElementById("peer-online-dot");
    const imgEl = document.getElementById("peer-avatar");
    const fallbackEl = document.getElementById("peer-avatar-fallback");

    if (this.currentChat.type === "direct") {
      const peer = ChatListManager?.usersMap?.[this.currentChat.peerUid] || {};
      const title = peer.name || this.currentChat.title || "Member";
      if (nameEl) nameEl.textContent = title;
      if (subEl) subEl.textContent = peer.online ? "Online" : (peer.lastSeen ? `Last seen ${formatTime(peer.lastSeen)}` : "Offline");
      if (dotEl) {
        dotEl.classList.remove("hidden");
        dotEl.classList.toggle("online", Boolean(peer.online));
      }
      this.setHeaderAvatar(imgEl, fallbackEl, peer.photoURL || this.currentChat.photoURL, title);
    } else {
      const latestGroup = ChatListManager?.groupsMap?.[this.currentChat.chatId] || this.currentChat.rawGroup || {};
      if (this.currentChat.rawGroup) {
        this.currentChat.rawGroup = { ...this.currentChat.rawGroup, ...latestGroup };
      }
      const title = latestGroup.name || this.currentChat.title || "Squad Group";
      const memberCount = Object.keys(latestGroup.members || {}).length;
      if (nameEl) nameEl.textContent = title;
      if (subEl) subEl.textContent = `${memberCount} members`;
      if (dotEl) dotEl.classList.add("hidden");
      this.setHeaderAvatar(imgEl, fallbackEl, latestGroup.photoURL || this.currentChat.photoURL, title);
    }
  },

  setHeaderAvatar(imgEl, fallbackEl, photoURL, title) {
    if (!imgEl || !fallbackEl) return;
    if (photoURL) {
      imgEl.src = photoURL;
      imgEl.classList.remove("hidden");
      fallbackEl.classList.add("hidden");
    } else {
      imgEl.src = "";
      imgEl.classList.add("hidden");
      fallbackEl.textContent = getInitials(title);
      fallbackEl.classList.remove("hidden");
    }
  },

  subscribeMessages(chatId) {
    this.messagesRef = db.ref(`messages/${chatId}`).limitToLast(120);
    let firstSnapshot = true;
    this.messagesRef.on("value", (snap) => {
      const nextMessages = snap.val() || {};
      if (!firstSnapshot) {
        const hasIncomingMessage = Object.entries(nextMessages).some(([id, msg]) =>
          !this.messagesCache[id] && msg && msg.senderId !== this.currentUid && msg.type !== "call"
        );
        if (hasIncomingMessage) playCircleXMessageSound();
      }
      firstSnapshot = false;
      this.messagesCache = nextMessages;
      this.renderAllMessages();
    });
  },

  subscribeTyping(chatId) {
    this.typingRef = db.ref(`typing/${chatId}`);
    this.typingRef.on("value", (snap) => {
      const typingMap = snap.val() || {};
      const activeTypers = Object.entries(typingMap)
        .filter(([uid, val]) => uid !== this.currentUid && val && val.typing)
        .map(([uid, val]) => val.name || ChatListManager?.usersMap?.[uid]?.name || "কেউ");

      const bar = document.getElementById("typing-indicator");
      const textEl = document.getElementById("typing-text");
      if (!bar || !textEl) return;

      if (activeTypers.length > 0) {
        textEl.textContent = `${activeTypers.join(", ")} টাইপ করছে...`;
        bar.classList.remove("hidden");
      } else {
        bar.classList.add("hidden");
      }
    });
  },

  broadcastTyping() {
    if (!this.currentChat || !this.currentUid) return;
    if (this.currentChat.type === "group" && !(ChatListManager?.groupsMap?.[this.currentChat.chatId]?.members?.[this.currentUid] || this.currentChat.rawGroup?.members?.[this.currentUid])) return;
    const ref = db.ref(`typing/${this.currentChat.chatId}/${this.currentUid}`);
    ref.set({
      typing: true,
      name: AuthManager?.currentProfile?.name || "Member",
      at: Date.now()
    }).catch(() => {});

    clearTimeout(this.typingTimeout);
    this.typingTimeout = setTimeout(() => {
      ref.remove().catch(() => {});
    }, 1800);
  },

  async markUnreadCleared(chatId) {
    if (!chatId || !this.currentUid) return;
    await db.ref(`userChats/${this.currentUid}/${chatId}/unread`).set(0).catch(() => {});
  },

  renderAllMessages() {
    const container = document.getElementById("messages-container");
    if (!container) return;

    const list = Object.entries(this.messagesCache)
      .map(([id, msg]) => ({ id, ...msg }))
      .filter((msg) => {
        if (!msg || !msg.timestamp) return false;
        if (msg.deletedFor && msg.deletedFor[this.currentUid]) return false;
        return true;
      })
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    container.innerHTML = "";

    list.forEach((msg) => {
      const isMine = msg.senderId === this.currentUid;
      const row = document.createElement("div");
      row.className = `message-row ${isMine ? "mine" : "theirs"}`;
      row.dataset.messageId = msg.id;

      const bubble = document.createElement("div");
      bubble.className = "message-bubble";

      const senderName = msg.senderName || ChatListManager?.usersMap?.[msg.senderId]?.name || "Member";
      let replyHtml = "";
      if (msg.replyTo && !msg.deletedForEveryone) {
        replyHtml = `<div style="font-size:0.74rem;padding:4px 8px;margin-bottom:5px;border-left:2px solid rgba(255,255,255,0.6);background:rgba(0,0,0,0.18);border-radius:4px;">↩️ ${escapeHTML(msg.replyTo.senderName || "")}: ${escapeHTML(msg.replyTo.text || "Media")}</div>`;
      }

      let bodyHtml = "";
      if (msg.deletedForEveryone) {
        bodyHtml = `<p class="message-text" style="font-style:italic;opacity:0.8;">এই মেসেজটি মুছে ফেলা হয়েছে</p>`;
      } else if (msg.type === "call") {
        const durationMs = Number(msg.durationMs || 0);
        const durationText = durationMs > 0
          ? Math.floor(durationMs / 60000) + " min " + Math.floor((durationMs % 60000) / 1000) + " sec"
          : "0 min";
        const elapsedMs = Math.max(0, Date.now() - Number(msg.endedAt || msg.timestamp || Date.now()));
        const agoText = elapsedMs < 60000 ? "just now" : Math.floor(elapsedMs / 60000) + " min ago";
        const statusText = msg.status === "declined" ? "Declined" : msg.status === "cancelled" ? "Cancelled" : msg.status === "missed" ? "Missed" : msg.status === "ongoing" ? "In progress" : "Call ended";
        const participants = Object.entries(msg.participants || {}).filter(([, p]) => p && p.joinedAt).map(([uid, p]) => escapeHTML(p.name || ChatListManager?.usersMap?.[uid]?.name || uid));
        bodyHtml = `<div class="cx-call-log-card"><strong>${msg.callType === "video" ? "📹 Video call" : "📞 Voice call"}</strong><span>${statusText} · ${agoText}</span><span>Duration: ${durationText}</span>${participants.length ? `<small>Joined: ${participants.join(", ")}</small>` : ""}</div>`;
      } else {
        if (msg.mediaUrl && msg.mediaType === "image") {
          bodyHtml += `<img src="${msg.mediaUrl}" alt="${escapeHTML(msg.fileName || "image")}" style="max-width:220px;max-height:240px;border-radius:10px;display:block;margin-bottom:6px;object-fit:cover;" />`;
        } else if (msg.mediaUrl && msg.mediaType === "audio") {
          bodyHtml += `<audio controls src="${msg.mediaUrl}" style="max-width:230px;height:36px;display:block;margin-bottom:6px;"></audio>`;
        } else if (msg.mediaUrl) {
          bodyHtml += `<a href="${msg.mediaUrl}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;display:block;margin-bottom:6px;font-size:0.84rem;">📎 ${escapeHTML(msg.fileName || "Attachment")}</a>`;
        }
        if (msg.text) {
          bodyHtml += `<p class="message-text">${linkifyMessageText(msg.text)}</p>`;
        }
      }

      const reactionEntries = Object.entries(msg.reactions || {}).filter(([, uids]) => uids && Object.keys(uids).length > 0);
      const reactionsInline = reactionEntries.length && !msg.deletedForEveryone
        ? `<span style="margin-right:6px;">${reactionEntries.map(([em, uids]) => `${em}${Object.keys(uids).length > 1 ? Object.keys(uids).length : ""}`).join(" ")}</span>`
        : "";

      const editedTag = msg.edited && !msg.deletedForEveryone ? " (edited)" : "";
      const statusTick = isMine ? "✓" : "";

      bubble.innerHTML = `
        ${this.currentChat?.type === "group" && !isMine ? `<div class="message-sender">${escapeHTML(senderName)}</div>` : ""}
        ${replyHtml}
        ${bodyHtml}
        <div class="message-meta">
          ${reactionsInline}
          <span>${formatTime(msg.timestamp)}${editedTag}</span>
          <span>${statusTick}</span>
        </div>
      `;

      if (!msg.deletedForEveryone && msg.type !== "call") {
        let pressTimer = null;
        let longPressed = false;
        let startX = 0;
        let startY = 0;

        const startPress = (e) => {
          longPressed = false;
          const touch = e.touches && e.touches[0];
          startX = touch ? touch.clientX : (e.clientX || 120);
          startY = touch ? touch.clientY : (e.clientY || 220);

          clearTimeout(pressTimer);
          pressTimer = setTimeout(() => {
            longPressed = true;
            this.openMessageContextMenu(msg, startX, startY);
          }, 450);
        };

        const movePress = (e) => {
          if (!pressTimer) return;
          const touch = e.touches && e.touches[0];
          const curX = touch ? touch.clientX : (e.clientX || startX);
          const curY = touch ? touch.clientY : (e.clientY || startY);
          if (Math.hypot(curX - startX, curY - startY) > 18) {
            clearTimeout(pressTimer);
            pressTimer = null;
          }
        };

        const cancelPress = () => {
          clearTimeout(pressTimer);
          pressTimer = null;
        };

        bubble.addEventListener("mousedown", startPress);
        bubble.addEventListener("mousemove", movePress);
        bubble.addEventListener("mouseup", cancelPress);
        bubble.addEventListener("mouseleave", cancelPress);

        bubble.addEventListener("touchstart", startPress, { passive: true });
        bubble.addEventListener("touchmove", movePress, { passive: true });
        bubble.addEventListener("touchend", cancelPress);
        bubble.addEventListener("touchcancel", cancelPress);

        bubble.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          longPressed = true;
          this.openMessageContextMenu(msg, e.clientX || 120, e.clientY || 220);
        });

        bubble.addEventListener("click", (e) => {
          if (longPressed) {
            e.preventDefault();
            e.stopPropagation();
            longPressed = false;
          }
        }, true);
      }

      row.appendChild(bubble);
      container.appendChild(row);
    });

    container.scrollTop = container.scrollHeight;
  },

  bindMessageContextMenu() {
    if (this._msgCtxBound) return;
    this._msgCtxBound = true;

    const menu = document.getElementById("message-context-menu");
    menu?.addEventListener("click", (e) => e.stopPropagation());

    document.addEventListener("click", (e) => {
      if (!menu || menu.classList.contains("hidden")) return;
      if (!menu.contains(e.target) && !e.target.closest(".message-bubble")) {
        this.hideMessageContextMenu();
      }
    });

    menu?.querySelectorAll(".msg-react-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const emoji = btn.getAttribute("data-emoji");
        const msg = this.contextTargetMsg;
        this.hideMessageContextMenu();
        if (msg && emoji) {
          await this.toggleReaction(msg.id, emoji);
        }
      });
    });

    document.getElementById("ctx-msg-reply-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const msg = this.contextTargetMsg;
      this.hideMessageContextMenu();
      if (msg) this.setReply(msg.id);
    });

    document.getElementById("ctx-msg-edit-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const msg = this.contextTargetMsg;
      this.hideMessageContextMenu();
      if (msg) this.startEdit(msg.id);
    });

    document.getElementById("ctx-msg-delete-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const msg = this.contextTargetMsg;
      this.hideMessageContextMenu();
      if (msg) {
        this.openDeleteChoiceModal(msg);
      }
    });
  },

  openMessageContextMenu(msg, x, y) {
    const menu = document.getElementById("message-context-menu");
    const titleEl = document.getElementById("msg-menu-title");
    const editBtn = document.getElementById("ctx-msg-edit-btn");
    if (!menu || !msg) return;

    this.contextTargetMsg = msg;
    const isMine = msg.senderId === this.currentUid;

    if (titleEl) {
      titleEl.textContent = msg.text ? msg.text.slice(0, 24) : (msg.mediaType === "audio" ? "Voice Note" : "Message Options");
    }
    if (editBtn) {
      editBtn.style.display = isMine && msg.text ? "block" : "none";
    }

    menu.classList.remove("hidden");
    menu.style.display = "flex";
    const menuW = menu.offsetWidth || 200;
    const menuH = menu.offsetHeight || 190;
    const safeX = Math.min(Math.max(12, x), window.innerWidth - menuW - 12);
    const safeY = Math.min(Math.max(12, y), window.innerHeight - menuH - 12);

    menu.style.left = `${safeX}px`;
    menu.style.top = `${safeY}px`;
  },

  hideMessageContextMenu() {
    const menu = document.getElementById("message-context-menu");
    if (menu) {
      menu.classList.add("hidden");
      menu.style.display = "none";
    }
    this.contextTargetMsg = null;
  },

  openDeleteChoiceModal(msg) {
    this.pendingDeleteMsg = msg;
    const modal = document.getElementById("delete-choice-modal");
    const everyoneBtn = document.getElementById("confirm-delete-for-everyone-btn");
    if (!modal) return;

    const isMine = msg.senderId === this.currentUid;
    const isGroupAdmin =
      this.currentChat?.type === "group" &&
      (this.currentChat?.rawGroup?.createdBy === this.currentUid ||
        this.currentChat?.rawGroup?.members?.[this.currentUid] === "admin");

    if (everyoneBtn) {
      everyoneBtn.classList.toggle("hidden", !(isMine || isGroupAdmin));
    }

    modal.classList.remove("hidden");
  },

  closeDeleteChoiceModal() {
    document.getElementById("delete-choice-modal")?.classList.add("hidden");
    this.pendingDeleteMsg = null;
  },

  bindDeleteChoiceModal() {
    if (this._delModalBound) return;
    this._delModalBound = true;

    document.getElementById("close-delete-choice-btn")?.addEventListener("click", () => {
      this.closeDeleteChoiceModal();
    });

    document.getElementById("confirm-delete-for-me-btn")?.addEventListener("click", async () => {
      const msg = this.pendingDeleteMsg;
      this.closeDeleteChoiceModal();
      if (msg) await this.deleteForMe(msg.id);
    });

    document.getElementById("confirm-delete-for-everyone-btn")?.addEventListener("click", async () => {
      const msg = this.pendingDeleteMsg;
      this.closeDeleteChoiceModal();
      if (msg) await this.deleteForEveryone(msg.id);
    });
  },

  setReply(msgId) {
    const msg = this.messagesCache[msgId];
    if (!msg) return;
    this.editTargetId = null;
    this.replyTarget = {
      id: msgId,
      senderName: msg.senderName || "Member",
      text: msg.text || (msg.mediaType === "audio" ? "🎙 ভয়েস মেসেজ" : "Media")
    };

    const bar = document.getElementById("action-preview-bar");
    const label = document.getElementById("action-preview-label");
    const text = document.getElementById("action-preview-text");
    if (label) label.textContent = `Replying to ${this.replyTarget.senderName}`;
    if (text) text.textContent = this.replyTarget.text;
    bar?.classList.remove("hidden");
    document.getElementById("message-input")?.focus();
  },

  startEdit(msgId) {
    const msg = this.messagesCache[msgId];
    if (!msg || msg.senderId !== this.currentUid) return;
    this.replyTarget = null;
    this.editTargetId = msgId;

    const input = document.getElementById("message-input");
    if (input) {
      input.value = msg.text || "";
      input.focus();
    }
    const bar = document.getElementById("action-preview-bar");
    const label = document.getElementById("action-preview-label");
    const text = document.getElementById("action-preview-text");
    if (label) label.textContent = "Editing message";
    if (text) text.textContent = msg.text || "";
    bar?.classList.remove("hidden");
  },

  clearActionPreview() {
    this.replyTarget = null;
    this.editTargetId = null;
    document.getElementById("action-preview-bar")?.classList.add("hidden");
  },

  async toggleReaction(msgId, emoji) {
    if (!this.currentChat || !this.currentUid || !msgId || !emoji) return;
    const ref = db.ref(`messages/${this.currentChat.chatId}/${msgId}/reactions/${emoji}/${this.currentUid}`);
    const snap = await ref.once("value");
    if (snap.exists()) {
      await ref.remove();
    } else {
      await ref.set(true);
    }
  },

  async deleteForMe(msgId) {
    if (!this.currentChat || !this.currentUid || !msgId) return;
    await db.ref(`messages/${this.currentChat.chatId}/${msgId}/deletedFor/${this.currentUid}`).set(true);
    showToast("মেসেজটি তোমার কাছ থেকে মুছে ফেলা হয়েছে", "info");
  },

  async deleteForEveryone(msgId) {
    if (!this.currentChat || !msgId) return;
    await db.ref(`messages/${this.currentChat.chatId}/${msgId}`).update({
      text: "",
      mediaUrl: null,
      mediaType: null,
      deletedForEveryone: true,
      deletedAt: Date.now()
    });
    showToast("মেসেজটি সবার কাছ থেকে মুছে ফেলা হয়েছে", "info");
  },

  async sendMessage() {
    if (!this.currentChat || !this.currentUid) return;
    if (this.currentChat.type === "group" && !(ChatListManager?.groupsMap?.[this.currentChat.chatId]?.members?.[this.currentUid] || this.currentChat.rawGroup?.members?.[this.currentUid])) { showToast("Group member না হলে message পাঠানো যাবে না", "error"); return; }
    const input = document.getElementById("message-input");
    const text = (input?.value || "").trim();
    const file = typeof MediaManager !== "undefined" ? MediaManager.selectedFile : null;

    if (this.editTargetId) {
      if (!text) {
        showToast("মেসেজ খালি রাখা যাবে না", "error");
        return;
      }
      await db.ref(`messages/${this.currentChat.chatId}/${this.editTargetId}`).update({
        text,
        edited: true,
        editedAt: Date.now()
      });
      if (input) {
        input.value = "";
        input.style.height = "auto";
      }
      this.clearActionPreview();
      return;
    }

    if (!text && !file) return;

    let mediaPayload = null;
    if (file && typeof MediaManager !== "undefined") {
      try {
        mediaPayload = await MediaManager.prepareAttachmentPayload(file);
      } catch (err) {
        showToast(err.message || "ফাইল পাঠানো যায়নি", "error");
        return;
      }
    }

    const chatId = this.currentChat.chatId;
    const now = firebase.database.ServerValue.TIMESTAMP;
    const msgId = db.ref(`messages/${chatId}`).push().key;

    const msgData = {
      senderId: this.currentUid,
      senderName: AuthManager?.currentProfile?.name || "Member",
      text,
      mediaUrl: mediaPayload?.mediaUrl || null,
      mediaType: mediaPayload?.mediaType || null,
      fileName: mediaPayload?.fileName || null,
      replyTo: this.replyTarget || null,
      timestamp: now,
      seenBy: { [this.currentUid]: true }
    };

    await syncMessageBoth(chatId, msgId, { ...msgData, timestamp: Date.now() });
    sendCircleXPushNotification(chatId, msgId);

    const previewText = text || (mediaPayload?.mediaType === "image" ? "📷 ছবি" : mediaPayload?.mediaType === "audio" ? "🎙 ভয়েস মেসেজ" : `📎 ${mediaPayload?.fileName || "ফাইল"}`);
    await this.updateChatSummaries(chatId, previewText, now);

    if (input) {
      input.value = "";
      input.style.height = "auto";
    }
    MediaManager?.clearSelection();
    this.clearActionPreview();
    db.ref(`typing/${chatId}/${this.currentUid}`).remove().catch(() => {});
  },

  async sendVoiceMessage(audioUrl, fileName) {
    if (!this.currentChat || !this.currentUid || !audioUrl) return;
    if (this.currentChat.type === "group" && !(ChatListManager?.groupsMap?.[this.currentChat.chatId]?.members?.[this.currentUid] || this.currentChat.rawGroup?.members?.[this.currentUid])) { showToast("Group member না হলে voice message পাঠানো যাবে না", "error"); return; }
    const chatId = this.currentChat.chatId;
    const now = firebase.database.ServerValue.TIMESTAMP;
    const msgId = db.ref(`messages/${chatId}`).push().key;

    const msgData = {
      senderId: this.currentUid,
      senderName: AuthManager?.currentProfile?.name || "Member",
      text: "",
      mediaUrl: audioUrl,
      mediaType: "audio",
      fileName,
      replyTo: this.replyTarget || null,
      timestamp: now,
      seenBy: { [this.currentUid]: true }
    };

    await syncMessageBoth(chatId, msgId, { ...msgData, timestamp: Date.now() });
    sendCircleXPushNotification(chatId, msgId);
    await this.updateChatSummaries(chatId, "🎙 ভয়েস মেসেজ", now);
    this.clearActionPreview();
  },

  async updateChatSummaries(chatId, lastMessage, timestamp) {
    const updates = {};
    if (this.currentChat.type === "direct") {
      const peerUid = this.currentChat.peerUid;
      updates[`userChats/${this.currentUid}/${chatId}`] = {
        type: "direct",
        peerId: peerUid,
        lastMessage,
        lastTime: timestamp,
        unread: 0
      };
      updates[`userChats/${peerUid}/${chatId}/type`] = "direct";
      updates[`userChats/${peerUid}/${chatId}/peerId`] = this.currentUid;
      updates[`userChats/${peerUid}/${chatId}/lastMessage`] = lastMessage;
      updates[`userChats/${peerUid}/${chatId}/lastTime`] = timestamp;
    } else {
      const members = Object.keys(this.currentChat.rawGroup?.members || { [this.currentUid]: true });
      updates[`groups/${chatId}/lastMessage`] = lastMessage;
      updates[`groups/${chatId}/lastTime`] = timestamp;
      members.forEach((uid) => {
        updates[`userChats/${uid}/${chatId}/type`] = "group";
        updates[`userChats/${uid}/${chatId}/lastMessage`] = lastMessage;
        updates[`userChats/${uid}/${chatId}/lastTime`] = timestamp;
      });
    }
    await db.ref().update(updates).catch(() => {});
  },

  openChatInfoModal() {
    if (!this.currentChat) return;
    const modal = document.getElementById("chat-info-modal");
    const titleEl = document.getElementById("chat-info-title");
    const bodyEl = document.getElementById("chat-info-body");
    if (!modal || !bodyEl) return;

    if (this.currentChat.type === "direct") {
      const peer = ChatListManager?.usersMap?.[this.currentChat.peerUid] || {};
      if (titleEl) titleEl.textContent = "ফ্রেন্ড তথ্য";
      bodyEl.innerHTML = `
        <p><strong>নাম:</strong> ${escapeHTML(peer.name || this.currentChat.title || "Member")}</p>
        <p><strong>স্ট্যাটাস:</strong> ${peer.online ? "Online" : "Offline"}</p>
        <p><strong>বায়ো:</strong> ${escapeHTML(peer.bio || "কোনো বায়ো নেই")}</p>
      `;
    } else {
      const grp = ChatListManager?.groupsMap?.[this.currentChat.chatId] || this.currentChat.rawGroup || {};
      const memberUids = Object.keys(grp.members || {});
      if (titleEl) titleEl.textContent = grp.name || "স্কোয়াড গ্রুপ";
      const itemsHtml = memberUids.length
        ? memberUids.map((uid) => {
            const u = ChatListManager?.usersMap?.[uid];
            const role = grp.members?.[uid] === "admin" ? " (Admin)" : "";
            return `<li>${escapeHTML(u?.name || uid)}${role}</li>`;
          }).join("")
        : "<li>মেম্বার পাওয়া যায়নি</li>";

      bodyEl.innerHTML = `
        <p><strong>গ্রুপের নাম:</strong> ${escapeHTML(grp.name || "Squad Group")}</p>
        <p><strong>মোট মেম্বার:</strong> ${memberUids.length}</p>
        <div><strong>মেম্বার তালিকা:</strong><ul style="margin:6px 0 0;padding-left:18px;">${itemsHtml}</ul></div>
      `;
    }

    modal.classList.remove("hidden");
  }
};
