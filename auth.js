// js/auth.js — Authentication, User Profile Sync & Session Lifecycle

const AuthManager = {
  currentUser: null,
  currentProfile: null,
  _bound: false,

  init() {
    if (this._bound) return;
    this._bound = true;

    this.bindAuthTabs();
    this.bindAuthForm();
    this.bindProfileModal();
    this.listenAuthState();
  },

  bindAuthTabs() {
    const tabLogin = document.getElementById("tab-login");
    const tabSignup = document.getElementById("tab-signup");
    const nameGroup = document.getElementById("signup-name-group");
    const submitBtn = document.getElementById("auth-submit-btn");

    const setMode = (mode) => {
      const isSignup = mode === "signup";
      tabLogin?.classList.toggle("active", !isSignup);
      tabSignup?.classList.toggle("active", isSignup);
      nameGroup?.classList.toggle("hidden", !isSignup);
      if (submitBtn) {
        submitBtn.textContent = isSignup ? "অ্যাকাউন্ট তৈরি করুন" : "প্রবেশ করুন";
      }
      document.getElementById("auth-form")?.setAttribute("data-mode", mode);
    };

    tabLogin?.addEventListener("click", () => setMode("login"));
    tabSignup?.addEventListener("click", () => setMode("signup"));
    setMode("login");
  },

  bindAuthForm() {
    const form = document.getElementById("auth-form");
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (typeof auth === "undefined" || !auth) {
        showToast("Firebase Auth কনফিগার করা নেই", "error");
        return;
      }

      const mode = form.getAttribute("data-mode") || "login";
      const nameInput = document.getElementById("auth-name");
      const emailInput = document.getElementById("auth-email");
      const passInput = document.getElementById("auth-password");
      const submitBtn = document.getElementById("auth-submit-btn");

      const email = (emailInput?.value || "").trim();
      const password = passInput?.value || "";
      const displayName = (nameInput?.value || "").trim();

      if (!email || !password) {
        showToast("ইমেইল ও পাসওয়ার্ড লিখো!", "error");
        return;
      }

      if (mode === "signup" && !displayName) {
        showToast("তোমার ডিসপ্লে নেম লিখো!", "error");
        return;
      }

      if (submitBtn) submitBtn.disabled = true;

      try {
        if (mode === "signup") {
          const cred = await auth.createUserWithEmailAndPassword(email, password);
          const user = cred.user;
          await user.updateProfile({ displayName });
          await this.ensureUserRecord(user, displayName);
          showToast("অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!", "success");
        } else {
          const cred = await auth.signInWithEmailAndPassword(email, password);
          await this.ensureUserRecord(cred.user);
          showToast("CircleX-এ স্বাগতম!", "success");
        }
      } catch (err) {
        showToast(err.message || "অথেনটিকেশন ব্যর্থ হয়েছে", "error");
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  },

  async ensureUserRecord(user, preferredName = "") {
    if (!user || typeof db === "undefined" || !db) return;
    const uid = user.uid;
    const cleanEmail = (user.email || "").trim().toLowerCase();
    const userRef = db.ref(`users/${uid}`);
    const snap = await userRef.once("value");
    const existing = snap.val() || {};

    const fallbackName =
      preferredName ||
      existing.name ||
      user.displayName ||
      (cleanEmail ? cleanEmail.split("@")[0] : "Squad Member");

    const isAdminAccount = cleanEmail === "iononto2012@gmail.com";
    const isPremium = isAdminAccount ? true : Boolean(existing.isPremium || existing.tier === "premium");

    const payload = {
      uid,
      email: cleanEmail || existing.email || "",
      name: fallbackName,
      bio: existing.bio || "CircleX Squad Member",
      photoURL: existing.photoURL || user.photoURL || "",
      isPremium,
      tier: isPremium ? "premium" : (existing.tier || "free"),
      role: isAdminAccount ? "admin" : (existing.role || "member"),
      updatedAt: Date.now()
    };

    if (!existing.createdAt) {
      payload.createdAt = Date.now();
    }

    await userRef.update(payload);
    this.currentProfile = { ...existing, ...payload };
    this.renderMyProfileUI(this.currentProfile);
  },

  listenAuthState() {
    if (typeof auth === "undefined" || !auth) return;

    auth.onAuthStateChanged(async (user) => {
      const authView = document.getElementById("auth-view");
      const appView = document.getElementById("app-view");

      if (user) {
        this.currentUser = user;
        authView?.classList.remove("active");
        authView?.classList.add("hidden");
        appView?.classList.remove("hidden");

        await this.ensureUserRecord(user);

        db.ref(`users/${user.uid}`).on("value", (snap) => {
          const profile = snap.val();
          if (profile) {
            this.currentProfile = profile;
            this.renderMyProfileUI(profile);
          }
        });

        if (typeof PresenceManager !== "undefined" && typeof PresenceManager.init === "function") {
          PresenceManager.init(user.uid);
        }
        if (typeof ChatListManager !== "undefined" && typeof ChatListManager.init === "function") {
          ChatListManager.init(user.uid);
        }
        if (typeof ChatManager !== "undefined" && typeof ChatManager.init === "function") {
          ChatManager.init(user.uid);
        }
      } else {
        this.currentUser = null;
        this.currentProfile = null;

        if (typeof ChatManager !== "undefined" && typeof ChatManager.cleanupListeners === "function") {
          ChatManager.cleanupListeners();
        }

        appView?.classList.add("hidden");
        appView?.classList.remove("chat-open");
        authView?.classList.remove("hidden");
        authView?.classList.add("active");
      }
    });
  },

  renderMyProfileUI(profile) {
    if (!profile) return;
    const nameEl = document.getElementById("my-display-name");
    const statusEl = document.getElementById("my-status-text");
    const avatarImg = document.getElementById("my-avatar");
    const avatarFallback = document.getElementById("my-avatar-fallback");
    const tierBadge = document.getElementById("user-tier-badge");

    const title = profile.name || "Squad Member";
    if (nameEl) nameEl.textContent = title;
    if (statusEl) statusEl.textContent = profile.bio || "CircleX Squad Member";

    if (avatarImg && avatarFallback) {
      if (profile.photoURL) {
        avatarImg.src = profile.photoURL;
        avatarImg.classList.remove("hidden");
        avatarFallback.classList.add("hidden");
      } else {
        avatarImg.src = "";
        avatarImg.classList.add("hidden");
        avatarFallback.textContent = getInitials(title);
        avatarFallback.classList.remove("hidden");
      }
    }

    if (tierBadge) {
      const isPremium = Boolean(profile.isPremium || profile.tier === "premium");
      if (isPremium) {
        tierBadge.textContent = "Premium User";
        tierBadge.className = "tier-badge premium";
      } else {
        tierBadge.textContent = "Free User";
        tierBadge.className = "tier-badge free";
      }
    }
  },

  bindProfileModal() {
    document.getElementById("open-profile-btn")?.addEventListener("click", () => {
      const p = this.currentProfile || {};
      const nameInp = document.getElementById("profile-name-input");
      const bioInp = document.getElementById("profile-bio-input");
      const urlInp = document.getElementById("profile-avatar-url");

      if (nameInp) nameInp.value = p.name || "";
      if (bioInp) bioInp.value = p.bio || "";
      if (urlInp) urlInp.value = p.photoURL || "";

      document.getElementById("profile-modal")?.classList.remove("hidden");
    });

    document.querySelectorAll(".close-modal").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-target");
        if (targetId) {
          document.getElementById(targetId)?.classList.add("hidden");
        }
      });
    });

    document.getElementById("save-profile-btn")?.addEventListener("click", async () => {
      if (!this.currentUser) return;
      const name = (document.getElementById("profile-name-input")?.value || "").trim();
      const bio = (document.getElementById("profile-bio-input")?.value || "").trim();
      const photoURL = (document.getElementById("profile-avatar-url")?.value || this.currentProfile?.photoURL || "").trim();

      if (!name) {
        showToast("নাম খালি রাখা যাবে না!", "error");
        return;
      }

      try {
        await this.currentUser.updateProfile({ displayName: name, photoURL: photoURL || null });
        await db.ref(`users/${this.currentUser.uid}`).update({
          name,
          bio: bio || "CircleX Squad Member",
          photoURL,
          updatedAt: Date.now()
        });
        document.getElementById("profile-modal")?.classList.add("hidden");
        showToast("প্রোফাইল আপডেট হয়েছে!", "success");
      } catch (err) {
        showToast("প্রোফাইল সেভ করা যায়নি: " + err.message, "error");
      }
    });
  },

  async logout() {
    try {
      if (this.currentUser && typeof db !== "undefined" && db) {
        await db.ref(`users/${this.currentUser.uid}`).update({
          online: false,
          lastSeen: Date.now()
        }).catch(() => {});
      }
      if (typeof auth !== "undefined" && auth) {
        await auth.signOut();
      }
      showToast("লগআউট সম্পন্ন হয়েছে", "info");
    } catch (err) {
      showToast("লগআউট করা যায়নি: " + err.message, "error");
    }
  }
};

document.addEventListener("DOMContentLoaded", () => {
  AuthManager.init();
});
