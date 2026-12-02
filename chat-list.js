// js/chat-list.js — Squad Members, Group Creation, Three-Dot Menu, Premium Badge & Admin Panel

const ADMIN_EMAIL = "iononto2012@gmail.com";

const THEME_PALETTES = [
  { name: "Ocean Blue", accent: "#3b82f6" },
  { name: "Cyber Violet", accent: "#8b5cf6" },
  { name: "Emerald Pulse", accent: "#10b981" },
  { name: "Sunset Coral", accent: "#f97316" },
  { name: "Rose Neon", accent: "#ec4899" }
];

const ChatListManager = {
  currentUid: null,
  currentUserEmail: "",
  usersMap: {},
  groupsMap: {},
  userChatsMeta: {},
  blockedGroupsMap: {},
  blockedUsersMap: {},
  hiddenContactsMap: {},
  contactsMap: {},
  contextTargetGroup: null,
  contextTargetUser: null,
  activeTab: "chats",
  bottomNav: "chat",
  searchQuery: "",
  themeIndex: 0,
  _ctxBound: false,
  _threeDotBound: false,
  messageSoundRefs: {},

  init(uid) {
    this.currentUid = uid;
    this.currentUserEmail = (auth?.currentUser?.email || "").toLowerCase();
    this.loadSavedPreferences();
    this.bindEvents();
    this.bindThreeDotMenu();
    this.bindGroupContextMenu();
    this.bindUserContextMenu();
    this.bindBlankAreaContextMenu();
    this.bindBottomNav();
    this.bindModals();
    this.listenUsers();
    this.listenGroups();
    this.listenMyChatSummaries();
    this.listenBlockedGroups();
    this.listenBlockedUsers();
    this.listenHiddenContacts();
    this.listenContacts();
  },

  loadSavedPreferences() {
    const savedMode = localStorage.getItem("circlex_color_mode");
    if (savedMode === "light") {
      document.body.classList.add("light-mode");
    } else {
      document.body.classList.remove("light-mode");
    }

    const savedThemeIdx = Number(localStorage.getItem("circlex_theme_idx") || "0");
    if (!Number.isNaN(savedThemeIdx) && THEME_PALETTES[savedThemeIdx]) {
      this.themeIndex = savedThemeIdx;
      document.documentElement.style.setProperty("--accent", THEME_PALETTES[this.themeIndex].accent);
    }
  },

  isAdmin() {
    const myEmail = (auth?.currentUser?.email || this.currentUserEmail || this.usersMap?.[this.currentUid]?.email || "").toLowerCase();
    return myEmail === ADMIN_EMAIL;
  },

  updateUserTierUI() {
    const badge = document.getElementById("user-tier-badge");
    const myProfile = this.usersMap?.[this.currentUid] || {};
    const isPremium = Boolean(myProfile.isPremium || myProfile.tier === "premium");

    if (badge) {
      if (isPremium) {
        badge.textContent = "Premium User";
        badge.className = "tier-badge premium";
      } else {
        badge.textContent = "Free User";
        badge.className = "tier-badge free";
      }
    }

    const adminPanel = document.getElementById("admin-premium-panel");
    if (adminPanel) {
      adminPanel.classList.toggle("hidden", !this.isAdmin());
      if (this.isAdmin()) {
        this.renderAdminPanel();
      }
    }
  },

  renderAdminPanel() {
    const listEl = document.getElementById("admin-users-list");
    if (!listEl || !this.isAdmin()) return;

    const allUsers = Object.entries(this.usersMap || {});
    if (!allUsers.length) {
      listEl.innerHTML = `<p class="settings-sub">কোনো ইউজার পাওয়া যায়নি।</p>`;
      return;
    }

    listEl.innerHTML = "";
    allUsers.forEach(([uid, u]) => {
      if (!u) return;
      const isPrem = Boolean(u.isPremium || u.tier === "premium");
      const reqText = u.premiumRequest === "pending" ? " • Request Pending" : "";

      const row = document.createElement("div");
      row.className = "admin-user-row";
      row.innerHTML = `
        <div class="admin-user-meta">
          <div class="admin-user-name">${escapeHTML(u.name || "User")}</div>
          <div class="admin-user-sub">${escapeHTML(u.email || uid)} • ${isPrem ? "Premium User" : "Free User"}${reqText}</div>
        </div>
        <button type="button" class="admin-toggle-btn ${isPrem ? "make-free" : "make-premium"}">
          ${isPrem ? "Set Free" : "Make Premium"}
        </button>
      `;

      row.querySelector(".admin-toggle-btn")?.addEventListener("click", async () => {
        const nextPremium = !isPrem;
        try {
          await db.ref(`users/${uid}`).update({
            isPremium: nextPremium,
            tier: nextPremium ? "premium" : "free",
            premiumRequest: nextPremium ? "approved" : null
          });
          showToast(
            `${u.name || "User"} এখন ${nextPremium ? "Premium User" : "Free User"}!`,
            "success"
          );
        } catch (err) {
          showToast("আপডেট করা যায়নি: " + err.message, "error");
        }
      });

      listEl.appendChild(row);
    });
  },

  bindEvents() {
    document.querySelectorAll(".side-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        this.activeTab = tab.getAttribute("data-tab");
        document.querySelectorAll(".side-tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");

        if (this.bottomNav === "chat") {
          document.getElementById("chat-list-container")?.classList.toggle("hidden", this.activeTab !== "chats");
          document.getElementById("friends-list-container")?.classList.toggle("hidden", this.activeTab !== "friends");
        }
      });
    });

    document.getElementById("chat-search-input")?.addEventListener("input", (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderChatsList();
      this.renderFriendsList();
    });

    document.getElementById("create-group-submit-btn")?.addEventListener("click", () => {
      this.createGroup();
    });

    document.getElementById("back-to-list-btn")?.addEventListener("click", () => {
      document.getElementById("app-view")?.classList.remove("chat-open");
    });
  },

  bindThreeDotMenu() {
    if (this._threeDotBound) return;
    this._threeDotBound = true;

    const btn = document.getElementById("three-dot-menu-btn");
    const menu = document.getElementById("header-three-dot-menu");

    btn?.addEventListener("click", (e) => {
      e.stopPropagation();
      menu?.classList.toggle("hidden");
    });

    menu?.addEventListener("click", (e) => {
      e.stopPropagation();
    });

    document.addEventListener("click", (e) => {
      if (!menu || menu.classList.contains("hidden")) return;
      if (!menu.contains(e.target) && e.target !== btn) {
        menu.classList.add("hidden");
      }
    });

    // 1. Create New Group
    document.getElementById("menu-create-group-btn")?.addEventListener("click", () => {
      menu?.classList.add("hidden");
      this.openGroupModal();
    });

    // 2. Add New Contact
    document.getElementById("menu-add-contact-btn")?.addEventListener("click", () => {
      menu?.classList.add("hidden");
      const inp = document.getElementById("new-contact-email");
      if (inp) inp.value = "";
      document.getElementById("add-contact-modal")?.classList.remove("hidden");
      inp?.focus();
    });

    // 3. Change Theme
    document.getElementById("menu-change-theme-btn")?.addEventListener("click", () => {
      menu?.classList.add("hidden");
      this.themeIndex = (this.themeIndex + 1) % THEME_PALETTES.length;
      const chosen = THEME_PALETTES[this.themeIndex];
      document.documentElement.style.setProperty("--accent", chosen.accent);
      localStorage.setItem("circlex_theme_idx", String(this.themeIndex));
      showToast(`থিম পরিবর্তন হয়েছে: ${chosen.name}`, "success");
    });

    // 4. Linked Device
    document.getElementById("menu-linked-device-btn")?.addEventListener("click", () => {
      menu?.classList.add("hidden");
      this.openFeatureInfo("Linked Device", `
        <p><strong>বর্তমান ডিভাইস:</strong> ${escapeHTML(navigator.platform || "Web / Mobile Browser")}</p>
        <p><strong>ব্রাউজার:</strong> ${escapeHTML(navigator.userAgent.slice(0, 80))}</p>
        <p class="settings-sub">সক্রিয় অ্যাকাউন্ট: ${escapeHTML(auth?.currentUser?.email || this.currentUserEmail || "")}</p>
      `);
    });

    // 5. Light / Dark
    document.getElementById("menu-light-dark-btn")?.addEventListener("click", () => {
      menu?.classList.add("hidden");
      const isLight = document.body.classList.toggle("light-mode");
      localStorage.setItem("circlex_color_mode", isLight ? "light" : "dark");
      showToast(isLight ? "Light Mode চালু হয়েছে" : "Dark Mode চালু হয়েছে", "info");
    });

    // Premium purchase UI is bound by enhancements.js after the app modules load.

    // 7. About This App
    document.getElementById("menu-about-btn")?.addEventListener("click", () => {
      menu?.classList.add("hidden");
      this.openFeatureInfo("About CircleX", `
        <p><strong>CircleX</strong> — Private Squad &amp; Real-Time Messaging App</p>
        <p>রিয়েল-টাইম চ্যাট, গ্রুপ ম্যানেজমেন্ট, ভয়েস নোট, লাইভ ক্যামেরা ও কাস্টম থিমসহ তৈরি।</p>
      `);
    });

    // 8. Log Out
    document.getElementById("menu-logout-btn")?.addEventListener("click", async () => {
      menu?.classList.add("hidden");
      if (typeof AuthManager !== "undefined" && typeof AuthManager.logout === "function") {
        await AuthManager.logout();
      } else if (typeof auth !== "undefined" && auth) {
        await auth.signOut();
      }
    });
  },


  bindBlankAreaContextMenu() {
    const root = document.getElementById("app-view");
    const menu = document.getElementById("blank-area-context-menu");
    if (!root || !menu || root.dataset.blankContextBound === "1") return;
    root.dataset.blankContextBound = "1";

    const ignored = [
      "input", "textarea", "select", "button", "a", "[contenteditable='true']",
      ".chat-item", ".message-row", ".message-bubble", ".group-context-menu",
      ".three-dot-dropdown", ".modal-backdrop", ".emoji-picker", ".attach-popup",
      ".chat-header", ".message-input-bar", ".sidebar-header", ".bottom-nav-bar",
      ".sidebar-tabs", ".search-bar-wrap", ".current-user-box"
    ].join(",");

    root.addEventListener("contextmenu", (e) => {
      if (root.classList.contains("hidden") || e.target.closest(ignored)) return;
      if (e.target !== root && !e.target.closest(".sidebar, .chat-panel")) return;
      e.preventDefault();
      this.hideUserContextMenu();
      this.hideGroupContextMenu();
      this.openBlankAreaContextMenu(e.clientX, e.clientY);
    });

    menu.addEventListener("click", (e) => {
      const item = e.target.closest("[data-blank-action]");
      if (!item) return;
      e.preventDefault();
      const action = item.dataset.blankAction;
      this.hideBlankAreaContextMenu();

      if (action === "add-contact") {
        const input = document.getElementById("new-contact-email");
        if (input) input.value = "";
        document.getElementById("add-contact-modal")?.classList.remove("hidden");
        input?.focus();
      } else if (action === "create-group") {
        this.openGroupModal();
      } else if (action === "theme") {
        document.getElementById("menu-change-theme-btn")?.click();
      } else if (action === "light-dark") {
        document.getElementById("menu-light-dark-btn")?.click();
      } else if (action === "more-info") {
        document.getElementById("menu-linked-device-btn")?.click();
      } else if (action === "app-info") {
        document.getElementById("menu-about-btn")?.click();
      } else if (action === "support") {
        this.openSupportWindow();
      } else if (action === "exit") {
        document.getElementById("menu-logout-btn")?.click();
      }
    });

    document.addEventListener("click", (e) => {
      if (!menu.classList.contains("hidden") && !menu.contains(e.target)) {
        this.hideBlankAreaContextMenu();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.hideBlankAreaContextMenu();
    });
  },

  openBlankAreaContextMenu(x, y) {
    const menu = document.getElementById("blank-area-context-menu");
    if (!menu) return;
    menu.classList.remove("hidden");
    menu.style.display = "flex";
    menu.style.left = "0px";
    menu.style.top = "0px";
    const rect = menu.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    menu.style.left = left + "px";
    menu.style.top = top + "px";
  },

  hideBlankAreaContextMenu() {
    const menu = document.getElementById("blank-area-context-menu");
    menu?.classList.add("hidden");
    if (menu) menu.style.display = "none";
  },

  openSupportWindow() {
    let modal = document.getElementById("circlex-support-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "circlex-support-modal";
      modal.className = "modal-backdrop";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.innerHTML = `
        <div class="modal-card">
          <div class="modal-header">
            <h3>CircleX Support</h3>
            <button type="button" class="icon-btn" data-support-close aria-label="Close">✕</button>
          </div>
          <div class="modal-body">
            <p class="settings-sub">আপনার সমস্যা বা মতামত লিখুন। ইমেইল যাবে <strong>iononto2012@gmail.com</strong> ঠিকানায়।</p>
            <textarea id="circlex-support-message" rows="5" placeholder="আপনার মেসেজ লিখুন..." style="width:100%;resize:vertical;padding:10px;border:1px solid var(--border-subtle);border-radius:10px;background:var(--bg-main);color:var(--text-primary);font:inherit"></textarea>
            <button type="button" class="btn-primary" data-support-send>ইমেইল লিখে পাঠান</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest("[data-support-close]")) {
          modal.classList.add("hidden");
        }
        if (e.target.closest("[data-support-send]")) {
          const message = document.getElementById("circlex-support-message")?.value.trim();
          if (!message) {
            showToast("আগে আপনার মেসেজ লিখুন", "error");
            return;
          }
          const subject = encodeURIComponent("CircleX Support");
          const body = encodeURIComponent(message + "\n\nAccount: " + (auth?.currentUser?.email || ""));
          window.location.href = "mailto:iononto2012@gmail.com?subject=" + subject + "&body=" + body;
          modal.classList.add("hidden");
        }
      });
    }
    modal.classList.remove("hidden");
    document.getElementById("circlex-support-message")?.focus();
  },

  bindModals() {
    document.getElementById("close-add-contact-btn")?.addEventListener("click", () => {
      document.getElementById("add-contact-modal")?.classList.add("hidden");
    });

    document.getElementById("submit-add-contact-btn")?.addEventListener("click", async () => {
      const emailInput = document.getElementById("new-contact-email");
      const targetEmail = (emailInput?.value || "").trim().toLowerCase();
      if (!targetEmail) {
        showToast("ইমেইল লিখো!", "error");
        return;
      }

      const foundEntry = Object.entries(this.usersMap || {}).find(
        ([, u]) => u && (u.email || "").toLowerCase() === targetEmail
      );

      if (!foundEntry) {
        showToast("এই ইমেইলে কোনো CircleX অ্যাকাউন্ট পাওয়া যায়নি", "error");
        return;
      }

      const [friendUid, friendObj] = foundEntry;
      if (friendUid === this.currentUid) {
        showToast("নিজেকে কন্টাক্টে যুক্ত করা যাবে না", "info");
        return;
      }

      try {
        await db.ref(`hiddenContacts/${this.currentUid}/${friendUid}`).remove();
        await db.ref(`contacts/${this.currentUid}/${friendUid}`).set({
          uid: friendUid,
          email: friendObj.email || targetEmail,
          addedAt: Date.now()
        });
        document.getElementById("add-contact-modal")?.classList.add("hidden");
        showToast(`"${friendObj.name || targetEmail}" কন্টাক্টে যুক্ত হয়েছে!`, "success");
        this.activeTab = "friends";
        this.switchBottomNav("chat");
        document.querySelectorAll(".side-tab").forEach((t) => {
          t.classList.toggle("active", t.getAttribute("data-tab") === "friends");
        });
        document.getElementById("chat-list-container")?.classList.add("hidden");
        document.getElementById("friends-list-container")?.classList.remove("hidden");
        this.renderFriendsList();
      } catch (err) {
        showToast("কন্টাক্ট যুক্ত করা যায়নি: " + err.message, "error");
      }
    });

    document.getElementById("close-feature-info-btn")?.addEventListener("click", () => {
      document.getElementById("feature-info-modal")?.classList.add("hidden");
    });
  },

  openFeatureInfo(title, htmlBody) {
    const titleEl = document.getElementById("feature-info-title");
    const bodyEl = document.getElementById("feature-info-body");
    const modal = document.getElementById("feature-info-modal");
    if (titleEl) titleEl.textContent = title;
    if (bodyEl) bodyEl.innerHTML = htmlBody;
    modal?.classList.remove("hidden");
  },

  bindBottomNav() {
    document.querySelectorAll(".bottom-nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nav = btn.getAttribute("data-nav");
        this.switchBottomNav(nav);
      });
    });

    document.getElementById("settings-profile-btn")?.addEventListener("click", () => {
      document.getElementById("open-profile-btn")?.click();
    });

    document.getElementById("settings-clear-blocked-btn")?.addEventListener("click", async () => {
      if (!this.currentUid) return;
      try {
        await Promise.all(Object.entries(this.blockedUsersMap || {}).map(([uid, info]) =>
          db.ref(`blockedDirectChats/${info?.chatId || getDirectChatId(this.currentUid, uid)}/blockedBy/${this.currentUid}`).remove()
        ));
        await Promise.all([db.ref(`blockedGroups/${this.currentUid}`).remove(), db.ref(`blockedUsers/${this.currentUid}`).remove()]);
        this.blockedGroupsMap = {}; this.blockedUsersMap = {};
        this.renderBlockedList(); this.renderChatsList(); this.renderFriendsList();
        showToast("সব Block করা User ও Group আনব্লক করা হয়েছে", "success");
      } catch (err) {
        showToast("আনব্লক করা যায়নি: " + err.message, "error");
      }
    });
  },

  switchBottomNav(nav) {
    this.bottomNav = nav || "chat";
    document.querySelectorAll(".bottom-nav-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-nav") === this.bottomNav);
    });

    const chatListEl = document.getElementById("chat-list-container");
    const friendsListEl = document.getElementById("friends-list-container");
    const blockedListEl = document.getElementById("blocked-list-container");
    const settingsEl = document.getElementById("settings-panel-container");

    chatListEl?.classList.add("hidden");
    friendsListEl?.classList.add("hidden");
    blockedListEl?.classList.add("hidden");
    settingsEl?.classList.add("hidden");

    if (this.bottomNav === "chat") {
      if (this.activeTab === "friends") {
        friendsListEl?.classList.remove("hidden");
      } else {
        chatListEl?.classList.remove("hidden");
      }
    } else if (this.bottomNav === "blocked") {
      blockedListEl?.classList.remove("hidden");
      this.renderBlockedList();
    } else if (this.bottomNav === "setting") {
      settingsEl?.classList.remove("hidden");
      this.updateUserTierUI();
    }
  },

  renderBlockedList() {
    const container = document.getElementById("blocked-list-container");
    if (!container) return;
    const blockedGroups = Object.entries(this.blockedGroupsMap || {});
    const blockedUsers = Object.entries(this.blockedUsersMap || {});
    if (!blockedGroups.length && !blockedUsers.length) {
      container.innerHTML = `<div class="empty-state"><p>কোনো ব্লকড চ্যাট বা গ্রুপ নেই।</p></div>`;
      return;
    }
    container.innerHTML = "";
    blockedGroups.forEach(([groupId, info]) => {
      const groupName = info?.groupName || this.groupsMap?.[groupId]?.name || "Blocked Group";
      const item = document.createElement("div"); item.className = "chat-item";
      item.innerHTML = `<div class="avatar-wrapper"><div class="avatar-fallback">${escapeHTML(getInitials(groupName))}</div></div><div class="chat-item-body"><div class="chat-item-top"><span class="chat-item-name">${escapeHTML(groupName)}</span><button type="button" class="unblock-mini-btn">Unblock</button></div><div class="chat-item-bottom"><span class="chat-item-preview">Blocked Group</span></div></div>`;
      item.querySelector(".unblock-mini-btn")?.addEventListener("click", async e => { e.stopPropagation(); try { await db.ref(`blockedGroups/${this.currentUid}/${groupId}`).remove(); showToast(groupName + " আনব্লক করা হয়েছে", "success"); } catch (err) { showToast("আনব্লক করা যায়নি: " + err.message, "error"); } });
      container.appendChild(item);
    });
    blockedUsers.forEach(([userId, info]) => {
      const user = this.usersMap?.[userId] || {};
      const userName = info?.name || user.name || user.email || "Blocked User";
      const item = document.createElement("div"); item.className = "chat-item";
      item.innerHTML = `<div class="avatar-wrapper"><div class="avatar-fallback">${escapeHTML(getInitials(userName))}</div></div><div class="chat-item-body"><div class="chat-item-top"><span class="chat-item-name">${escapeHTML(userName)}</span><button type="button" class="unblock-mini-btn">Unblock</button></div><div class="chat-item-bottom"><span class="chat-item-preview">Blocked User</span></div></div>`;
      item.querySelector(".unblock-mini-btn")?.addEventListener("click", async e => { e.stopPropagation(); try { await db.ref(`blockedDirectChats/${info?.chatId || getDirectChatId(this.currentUid,userId)}/blockedBy/${this.currentUid}`).remove(); await db.ref(`blockedUsers/${this.currentUid}/${userId}`).remove(); showToast(userName + " আনব্লক করা হয়েছে", "success"); } catch (err) { showToast("আনব্লক করা যায়নি: " + err.message, "error"); } });
      container.appendChild(item);
    });
  },
  listenUsers() {
    db.ref("users").on("value", (snap) => {
      this.usersMap = snap.val() || {};
      this.updateUserTierUI();
      this.renderFriendsList();
      this.renderChatsList();
      if (typeof ChatManager !== "undefined" && ChatManager.currentChat) {
        ChatManager.refreshHeaderPresence();
      }
    });
  },

  listenGroups() {
    db.ref("groups").on("value", (snap) => {
      this.groupsMap = snap.val() || {};
      this.renderChatsList();
    });
  },

  listenMyChatSummaries() {
    db.ref(`userChats/${this.currentUid}`).on("value", (snap) => {
      this.userChatsMeta = snap.val() || {};
      this.syncMessageSoundListeners();
      this.renderChatsList();
    });
  },

  syncMessageSoundListeners() {
    const wanted = new Set(Object.entries(this.userChatsMeta || {})
      .filter(([chatId, meta]) => meta && !meta.isSavedMessages && !String(chatId).startsWith("saved_"))
      .map(([chatId]) => chatId));
    Object.entries(this.messageSoundRefs || {}).forEach(([chatId, entry]) => {
      if (wanted.has(chatId)) return;
      entry.query.off("child_added", entry.handler);
      delete this.messageSoundRefs[chatId];
    });
    wanted.forEach(chatId => {
      if (this.messageSoundRefs[chatId]) return;
      const query = db.ref("messages/" + chatId).limitToLast(1);
      query.once("value").then(initial => {
        if (!this.userChatsMeta?.[chatId] || this.messageSoundRefs[chatId]) return;
        const baseline = new Set(Object.keys(initial.val() || {}));
        const handler = snap => {
          if (baseline.has(snap.key)) { baseline.delete(snap.key); return; }
          const msg = snap.val();
          if (!msg || msg.type === "call" || msg.senderId === this.currentUid) return;
          try {
            const audio = new Audio("Itachi%20Mangekyou%20Sharingan%20Sound%20Effect%20%5BgXfLHWTP8fM%5D.mp3");
            audio.volume = 0.7;
            const playing = audio.play();
            if (playing?.catch) playing.catch(() => {});
          } catch (_) {}
        };
        this.messageSoundRefs[chatId] = { query, handler };
        query.on("child_added", handler);
      }).catch(() => {});
    });
  },

  listenBlockedGroups() {
    db.ref(`blockedGroups/${this.currentUid}`).on("value", (snap) => {
      this.blockedGroupsMap = snap.val() || {};
      this.renderChatsList();
      this.renderBlockedList();
    });
  },

  listenBlockedUsers() {
    db.ref(`blockedUsers/${this.currentUid}`).on("value", (snap) => {
      this.blockedUsersMap = snap.val() || {};
      this.renderFriendsList();
      this.renderChatsList();
      this.renderBlockedList();
    });
  },

  listenHiddenContacts() {
    db.ref(`hiddenContacts/${this.currentUid}`).on("value", snap => {
      this.hiddenContactsMap = snap.val() || {};
      this.renderFriendsList();
    });
  },

  listenContacts() {
    db.ref(`contacts/${this.currentUid}`).on("value", (snap) => {
      this.contactsMap = snap.val() || {};
      this.renderFriendsList();
    });
  },

  renderFriendsList() {
    const container = document.getElementById("friends-list-container");
    if (!container) return;

    const hasExplicitContacts = Object.keys(this.contactsMap || {}).length > 0;

    const others = Object.values(this.usersMap).filter((u) => {
      if (!u || u.uid === this.currentUid) return false;
      if (this.blockedUsersMap?.[u.uid] || this.hiddenContactsMap?.[u.uid]) return false;
      if (hasExplicitContacts && !this.contactsMap[u.uid]) return false;
      if (!this.searchQuery) return true;
      return (u.name || "").toLowerCase().includes(this.searchQuery) ||
             (u.email || "").toLowerCase().includes(this.searchQuery);
    });

    const badge = document.getElementById("online-count-badge");
    if (badge) {
      const onlineCount = others.filter((u) => u && u.online).length;
      badge.textContent = String(onlineCount);
    }

    if (!others.length) {
      container.innerHTML = `<div class="empty-state"><p>কোনো ফ্রেন্ড পাওয়া যায়নি। ⋮ মেনু থেকে "Add New Contact" দিয়ে কন্টাক্ট যুক্ত করো।</p></div>`;
      return;
    }

    container.innerHTML = "";
    others.forEach((friend) => {
      const item = document.createElement("div");
      item.className = "chat-item";
      const initials = getInitials(friend.name);
      const avatarHtml = friend.photoURL
        ? `<img src="${escapeHTML(friend.photoURL)}" alt="" class="avatar" />`
        : `<div class="avatar-fallback">${escapeHTML(initials)}</div>`;

      item.innerHTML = `
        <div class="avatar-wrapper">
          ${avatarHtml}
          <span class="status-dot ${friend.online ? "online" : ""}"></span>
        </div>
        <div class="chat-item-body">
          <div class="chat-item-top">
            <span class="chat-item-name">${escapeHTML(friend.name)}</span>
          </div>
          <div class="chat-item-bottom">
            <span class="chat-item-preview">${escapeHTML(friend.bio || (friend.online ? "Online" : "Offline"))}</span>
          </div>
        </div>
      `;

      const friendChatId = getDirectChatId(this.currentUid, friend.uid);
      this.bindUserContextTarget(item, friend, friendChatId, "contact");
      item.addEventListener("click", (e) => {
        if (item.dataset.contextTriggered === "1") { item.dataset.contextTriggered = "0"; e.preventDefault(); e.stopPropagation(); return; }
        document.getElementById("app-view")?.classList.add("chat-open");
        ChatManager.openDirectChat(friendChatId, friend);
      });

      container.appendChild(item);
    });
  },

  renderChatsList() {
    const container = document.getElementById("chat-list-container");
    if (!container) return;

    const entries = [];

    Object.entries(this.userChatsMeta).forEach(([chatId, meta]) => {
      // Saved Messages belongs under Settings, never in the ordinary chat list.
      if (meta?.isSavedMessages || String(chatId).startsWith("saved_")) return;
      if (meta && meta.type === "group") return;
      const peerId = meta?.peerId || chatId.split("_").find((id) => id !== this.currentUid);
      const peer = this.usersMap[peerId];
      if (!peer || this.blockedUsersMap?.[peerId]) return;

      entries.push({
        chatId,
        type: "direct",
        peer,
        title: peer.name,
        photoURL: peer.photoURL || "",
        online: Boolean(peer.online),
        lastMessage: meta?.lastMessage || "",
        lastTime: meta?.lastTime || 0,
        unread: meta?.unread || 0
      });
    });

    Object.entries(this.groupsMap).forEach(([groupId, group]) => {
      if (!group || !group.members || !group.members[this.currentUid]) return;
      if (this.blockedGroupsMap && this.blockedGroupsMap[groupId]) return;

      const meta = this.userChatsMeta[groupId] || {};
      const normalizedGroup = { id: groupId, ...group };

      entries.push({
        chatId: groupId,
        type: "group",
        group: normalizedGroup,
        title: normalizedGroup.name || "Squad Group",
        photoURL: normalizedGroup.photoURL || "",
        online: false,
        lastMessage: meta.lastMessage || normalizedGroup.lastMessage || "গ্রুপ তৈরি হয়েছে",
        lastTime: meta.lastTime || normalizedGroup.lastTime || normalizedGroup.createdAt || 0,
        unread: meta.unread || 0
      });
    });

    const filtered = entries
      .filter((e) => !this.searchQuery || e.title.toLowerCase().includes(this.searchQuery))
      .sort((a, b) => (b.lastTime || 0) - (a.lastTime || 0));

    if (!filtered.length) {
      container.innerHTML = `<div class="empty-state"><p>এখনো কোনো চ্যাট নেই। "স্কোয়াড মেম্বার" ট্যাব থেকে ফ্রেন্ড সিলেক্ট করো অথবা ⋮ মেনু দিয়ে গ্রুপ বানাও।</p></div>`;
      return;
    }

    container.innerHTML = "";
    filtered.forEach((entry) => {
      const item = document.createElement("div");
      const isActive = ChatManager?.currentChat?.chatId === entry.chatId;
      item.className = `chat-item ${isActive ? "active" : ""}`;

      const avatarHtml = entry.photoURL
        ? `<img src="${escapeHTML(entry.photoURL)}" alt="" class="avatar" />`
        : `<div class="avatar-fallback">${escapeHTML(getInitials(entry.title))}</div>`;

      item.innerHTML = `
        <div class="avatar-wrapper">
          ${avatarHtml}
          ${entry.type === "direct" ? `<span class="status-dot ${entry.online ? "online" : ""}"></span>` : ""}
        </div>
        <div class="chat-item-body">
          <div class="chat-item-top">
            <span class="chat-item-name">${escapeHTML(entry.title)}</span>
            <span class="chat-item-time">${formatTime(entry.lastTime)}</span>
          </div>
          <div class="chat-item-bottom">
            <span class="chat-item-preview">${escapeHTML(entry.lastMessage || "মেসেজ শুরু করো")}</span>
            ${entry.unread > 0 ? `<span class="unread-badge">${entry.unread}</span>` : ""}
          </div>
        </div>
      `;

      if (entry.type === "direct") this.bindUserContextTarget(item, entry.peer, entry.chatId, "chat");

      let pressTimer = null;
      let longPressed = false;
      let startX = 0;
      let startY = 0;

      if (entry.type === "group") {
        const groupObj = { ...entry.group, id: entry.group?.id || entry.chatId };

        const startPress = (e) => {
          longPressed = false;
          const touch = e.touches && e.touches[0];
          startX = touch ? touch.clientX : (e.clientX || 120);
          startY = touch ? touch.clientY : (e.clientY || 180);

          clearTimeout(pressTimer);
          pressTimer = setTimeout(() => {
            longPressed = true;
            this.openGroupContextMenu(groupObj, startX, startY);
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

        item.addEventListener("mousedown", startPress);
        item.addEventListener("mousemove", movePress);
        item.addEventListener("mouseup", cancelPress);
        item.addEventListener("mouseleave", cancelPress);

        item.addEventListener("touchstart", startPress, { passive: true });
        item.addEventListener("touchmove", movePress, { passive: true });
        item.addEventListener("touchend", cancelPress);
        item.addEventListener("touchcancel", cancelPress);

        item.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          longPressed = true;
          this.openGroupContextMenu(groupObj, e.clientX || 120, e.clientY || 180);
        });
      }

      item.addEventListener("click", (e) => {
        if (item.dataset.contextTriggered === "1") { item.dataset.contextTriggered = "0"; e.preventDefault(); e.stopPropagation(); return; }
        if (longPressed) {
          e.preventDefault();
          e.stopPropagation();
          longPressed = false;
          return;
        }
        document.getElementById("app-view")?.classList.add("chat-open");
        if (entry.type === "direct") {
          ChatManager.openDirectChat(entry.chatId, entry.peer);
        } else {
          ChatManager.openGroupChat(entry.chatId, { ...entry.group, id: entry.group?.id || entry.chatId });
        }
      });

      container.appendChild(item);
    });
  },

  bindUserContextMenu() {
    const menu = document.getElementById("user-context-menu");
    if (!menu || menu.dataset.bound === "1") return;
    menu.dataset.bound = "1";
    menu.addEventListener("click", e => e.stopPropagation());
    document.addEventListener("click", e => { if (!menu.classList.contains("hidden") && !menu.contains(e.target)) this.hideUserContextMenu(); });
    document.getElementById("ctx-block-user-btn")?.addEventListener("click", e => { e.stopPropagation(); this.handleBlockUser(); });
    document.getElementById("ctx-delete-user-btn")?.addEventListener("click", e => { e.stopPropagation(); this.handleDeleteUser(); });
    document.getElementById("ctx-report-user-btn")?.addEventListener("click", e => { e.stopPropagation(); this.handleReportUser(); });
  },

  bindUserContextTarget(item, user, chatId, source) {
    let timer = null;
    const open = (x, y) => { item.dataset.contextTriggered = "1"; this.openUserContextMenu(user, chatId, source, x, y); };
    item.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); open(e.clientX, e.clientY); });
    item.addEventListener("touchstart", e => { const t=e.touches?.[0]; if (!t) return; timer=setTimeout(()=>open(t.clientX,t.clientY),500); }, {passive:true});
    item.addEventListener("touchmove", () => { if(timer) clearTimeout(timer); timer=null; }, {passive:true});
    ["touchend","touchcancel"].forEach(name=>item.addEventListener(name,()=>{if(timer)clearTimeout(timer);timer=null;}));
  },

  openUserContextMenu(user, chatId, source, x, y) {
    const menu=document.getElementById("user-context-menu"), title=document.getElementById("user-menu-title"), del=document.getElementById("ctx-delete-user-btn");
    if(!menu || !user?.uid) return;
    this.contextTargetUser={user,chatId,source};
    if(title) title.textContent=user.name || user.email || "User";
    if(del) del.textContent=source === "contact" ? "🗑️ Delete Chat / Contact" : "🗑️ Delete Chat";
    menu.classList.remove("hidden"); menu.style.display="flex";
    const w=menu.offsetWidth||205,h=menu.offsetHeight||160;
    menu.style.left=`${Math.max(12,Math.min(x,innerWidth-w-12))}px`;
    menu.style.top=`${Math.max(12,Math.min(y,innerHeight-h-12))}px`;
  },

  hideUserContextMenu() { const menu=document.getElementById("user-context-menu"); menu?.classList.add("hidden"); if(menu)menu.style.display="none"; this.contextTargetUser=null; },

  async closeContextChat(chatId) {
    if(ChatManager?.currentChat?.chatId!==chatId) return;
    ChatManager.cleanupListeners(); ChatManager.currentChat=null;
    document.getElementById("active-chat-container")?.classList.add("hidden");
    document.getElementById("empty-chat-state")?.classList.remove("hidden");
    document.getElementById("app-view")?.classList.remove("chat-open");
  },

  async handleBlockUser() {
    const target=this.contextTargetUser; this.hideUserContextMenu();
    if(!target?.user?.uid || !this.currentUid || target.user.uid===this.currentUid) return;
    try {
      if (target.chatId) {
        await db.ref(`userChats/${this.currentUid}/${target.chatId}`).update({type:"direct", peerId:target.user.uid});
        await db.ref(`blockedDirectChats/${target.chatId}/blockedBy/${this.currentUid}`).set(true);
      }
      await db.ref(`blockedUsers/${this.currentUid}/${target.user.uid}`).set({uid:target.user.uid,name:target.user.name||"",chatId:target.chatId||getDirectChatId(this.currentUid,target.user.uid),blockedAt:firebase.database.ServerValue.TIMESTAMP});
      if(target.chatId) await db.ref(`userChats/${this.currentUid}/${target.chatId}`).remove();
      await this.closeContextChat(target.chatId);
      showToast(`${target.user.name||"User"}-কে Block করা হয়েছে`,"success");
    } catch(err) { showToast("Block করা যায়নি: "+err.message,"error"); }
  },

  async handleDeleteUser() {
    const target=this.contextTargetUser; this.hideUserContextMenu();
    if(!target?.user?.uid || !this.currentUid) return;
    try {
      const updates={}; if(target.chatId) updates[`userChats/${this.currentUid}/${target.chatId}`]=null;
      updates[`contacts/${this.currentUid}/${target.user.uid}`]=null;
      updates[`hiddenContacts/${this.currentUid}/${target.user.uid}`]={hiddenAt:firebase.database.ServerValue.TIMESTAMP};
      await db.ref().update(updates); await this.closeContextChat(target.chatId);
      showToast("Chat / Contact মুছে ফেলা হয়েছে","success");
    } catch(err) { showToast("Delete করা যায়নি: "+err.message,"error"); }
  },

  async handleReportUser() {
    const target=this.contextTargetUser; this.hideUserContextMenu();
    if(!target?.user?.uid || !this.currentUid || target.user.uid===this.currentUid) return;
    try {
      const ref=db.ref(`userReports/${target.user.uid}`).push();
      await ref.set({reportedUid:target.user.uid,reportedName:target.user.name||"",reportedBy:this.currentUid,timestamp:firebase.database.ServerValue.TIMESTAMP});
      showToast("User report জমা হয়েছে","success");
    } catch(err) { showToast("Report পাঠানো যায়নি: "+err.message,"error"); }
  },
  bindGroupContextMenu() {
    if (this._ctxBound) return;
    this._ctxBound = true;

    const menu = document.getElementById("group-context-menu");
    menu?.addEventListener("click", (e) => {
      e.stopPropagation();
    });

    document.addEventListener("click", (e) => {
      if (!menu || menu.classList.contains("hidden")) return;
      if (!menu.contains(e.target) && !e.target.closest(".chat-item")) {
        this.hideGroupContextMenu();
      }
    });

    document.getElementById("ctx-left-group-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.handleLeftGroup();
    });

    document.getElementById("ctx-delete-group-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.handleDeleteGroup();
    });

    document.getElementById("ctx-report-group-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.handleReportGroup();
    });

    document.getElementById("ctx-block-group-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.handleBlockGroup();
    });
  },

  openGroupContextMenu(group, x, y) {
    const menu = document.getElementById("group-context-menu");
    const titleEl = document.getElementById("group-menu-title");
    if (!menu || !group) return;

    this.contextTargetGroup = { ...group, id: group.id || group.chatId };
    if (titleEl) titleEl.textContent = this.contextTargetGroup.name || "Squad Group";

    menu.classList.remove("hidden");
    menu.style.display = "flex";
    const menuW = menu.offsetWidth || 200;
    const menuH = menu.offsetHeight || 170;
    const safeX = Math.min(Math.max(12, x), window.innerWidth - menuW - 12);
    const safeY = Math.min(Math.max(12, y), window.innerHeight - menuH - 12);

    menu.style.left = `${safeX}px`;
    menu.style.top = `${safeY}px`;
  },

  hideGroupContextMenu() {
    const menu = document.getElementById("group-context-menu");
    if (menu) {
      menu.classList.add("hidden");
      menu.style.display = "none";
    }
    this.contextTargetGroup = null;
  },

  async handleLeftGroup() {
    const group = this.contextTargetGroup;
    this.hideGroupContextMenu();
    if (!group || !group.id || !this.currentUid) return;

    if (group.ownerUid === this.currentUid || group.createdBy === this.currentUid || group.members?.[this.currentUid] === "owner") {
      showToast("Group Owner আগে ownership transfer করুন অথবা Group Delete করুন", "error");
      return;
    }

    try {
      await db.ref(`groups/${group.id}/members/${this.currentUid}`).remove();
      await db.ref(`userChats/${this.currentUid}/${group.id}`).remove();
      if (ChatManager?.currentChat?.chatId === group.id) {
        ChatManager.cleanupListeners();
        ChatManager.currentChat = null;
        document.getElementById("active-chat-container")?.classList.add("hidden");
        document.getElementById("empty-chat-state")?.classList.remove("hidden");
      }
      showToast(`"${group.name}" গ্রুপ থেকে বের হয়ে গেছো`, "info");
    } catch (err) {
      showToast("গ্রুপ ছাড়া যায়নি: " + err.message, "error");
    }
  },

  async handleDeleteGroup() {
    const group = this.contextTargetGroup;
    this.hideGroupContextMenu();
    if (!group || !group.id || !this.currentUid) return;

    try {
      const isCreator = group.createdBy === this.currentUid || group.ownerUid === this.currentUid || ["owner", "admin"].includes(group.members?.[this.currentUid]);
      if (isCreator) {
        const memberIds = Object.keys(group.members || {});
        const updates = {
          [`groups/${group.id}`]: null,
          [`messages/${group.id}`]: null
        };
        memberIds.forEach((uid) => {
          updates[`userChats/${uid}/${group.id}`] = null;
        });
        await db.ref().update(updates);
        if (firestore) {
          await firestore.collection("chats").doc(group.id).delete().catch(() => {});
        }
        showToast(`"${group.name}" গ্রুপটি ডিলিট করা হয়েছে`, "info");
      } else {
        await db.ref(`groups/${group.id}/members/${this.currentUid}`).remove();
        await db.ref(`userChats/${this.currentUid}/${group.id}`).remove();
        showToast("গ্রুপ থেকে বের হয়ে চ্যাট মুছে ফেলা হয়েছে", "info");
      }

      if (ChatManager?.currentChat?.chatId === group.id) {
        ChatManager.cleanupListeners();
        ChatManager.currentChat = null;
        document.getElementById("active-chat-container")?.classList.add("hidden");
        document.getElementById("empty-chat-state")?.classList.remove("hidden");
      }
    } catch (err) {
      showToast("ডিলিট করা যায়নি: " + err.message, "error");
    }
  },

  async handleReportGroup() {
    const group = this.contextTargetGroup;
    this.hideGroupContextMenu();
    if (!group || !group.id || !this.currentUid) return;

    try {
      const reportRef = db.ref(`groupReports/${group.id}`).push();
      await reportRef.set({
        groupId: group.id,
        groupName: group.name || "",
        reportedBy: this.currentUid,
        timestamp: firebase.database.ServerValue.TIMESTAMP
      });
      showToast(`"${group.name}" গ্রুপের বিরুদ্ধে রিপোর্ট জমা হয়েছে`, "success");
    } catch (err) {
      showToast("রিপোর্ট পাঠানো যায়নি: " + err.message, "error");
    }
  },

  async handleBlockGroup() {
    const group = this.contextTargetGroup;
    this.hideGroupContextMenu();
    if (!group || !group.id || !this.currentUid) return;

    try {
      await db.ref(`blockedGroups/${this.currentUid}/${group.id}`).set({
        groupId: group.id,
        groupName: group.name || "",
        blockedAt: firebase.database.ServerValue.TIMESTAMP
      });
      await db.ref(`userChats/${this.currentUid}/${group.id}`).remove();
      if (ChatManager?.currentChat?.chatId === group.id) {
        ChatManager.cleanupListeners();
        ChatManager.currentChat = null;
        document.getElementById("active-chat-container")?.classList.add("hidden");
        document.getElementById("empty-chat-state")?.classList.remove("hidden");
      }
      showToast(`"${group.name}" গ্রুপটি ব্লক করা হয়েছে`, "info");
    } catch (err) {
      showToast("ব্লক করা যায়নি: " + err.message, "error");
    }
  },

  openGroupModal() {
    const checklist = document.getElementById("group-members-checklist");
    const nameInput = document.getElementById("group-name-input");
    if (!checklist || !nameInput) return;

    nameInput.value = "";
    checklist.innerHTML = "";

    const others = Object.values(this.usersMap).filter((u) => u && u.uid !== this.currentUid);
    if (!others.length) {
      checklist.innerHTML = `<p class="preview-text">গ্রুপে যুক্ত করার মতো অন্য মেম্বার এখনো নেই।</p>`;
    } else {
      others.forEach((u) => {
        const row = document.createElement("label");
        row.className = "checklist-item";
        row.innerHTML = `<input type="checkbox" value="${escapeHTML(u.uid)}" /> <span>${escapeHTML(u.name)}</span>`;
        checklist.appendChild(row);
      });
    }

    document.getElementById("group-modal")?.classList.remove("hidden");
  },

  async createGroup() {
    const name = document.getElementById("group-name-input")?.value.trim();
    if (!name) {
      showToast("গ্রুপের নাম লিখো!", "error");
      return;
    }

    const checked = Array.from(document.querySelectorAll("#group-members-checklist input:checked")).map((i) => i.value);
    const members = { [this.currentUid]: "admin" };
    checked.forEach((uid) => {
      members[uid] = "member";
    });

    const groupId = "grp_" + db.ref("groups").push().key;
    const now = firebase.database.ServerValue.TIMESTAMP;

    const groupData = {
      id: groupId,
      name,
      createdBy: this.currentUid,
      createdAt: now,
      lastMessage: `${AuthManager.currentProfile?.name || "Someone"} গ্রুপটি তৈরি করেছে`,
      lastTime: now,
      ownerUid: this.currentUid,
      members: { ...members, [this.currentUid]: "owner" }
    };

    try {
      await db.ref(`groups/${groupId}`).set(groupData);
      const updates = {};
      Object.keys(members).forEach((uid) => {
        updates[`userChats/${uid}/${groupId}`] = {
          type: "group",
          title: name,
          lastMessage: groupData.lastMessage,
          lastTime: now,
          unread: 0
        };
      });
      await db.ref().update(updates);

      document.getElementById("group-modal")?.classList.add("hidden");
      showToast(`"${name}" গ্রুপ তৈরি হয়েছে!`, "success");
      document.getElementById("app-view")?.classList.add("chat-open");
      ChatManager.openGroupChat(groupId, groupData);
    } catch (err) {
      showToast("গ্রুপ তৈরি করা যায়নি: " + err.message, "error");
    }
  }
};
