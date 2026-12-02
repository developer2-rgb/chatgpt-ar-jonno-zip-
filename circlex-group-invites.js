/* CircleX group invite links: same-page preview, explicit join, member-only chat. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const currentUid = () => auth?.currentUser?.uid || "";
  let overlay = null, activeGroup = null, busy = false;

  function makeOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.id = "cx-group-invite-overlay";
    overlay.className = "cx-group-invite-overlay hidden";
    overlay.innerHTML = '<section class="cx-group-invite-card" role="dialog" aria-modal="true" aria-labelledby="cx-invite-name"><div class="cx-group-invite-head"><div id="cx-invite-avatar" class="cx-group-invite-avatar">CX</div><div><h3 id="cx-invite-name">CircleX Group</h3><span id="cx-invite-members" class="settings-sub"></span></div></div><p id="cx-invite-description"></p><p id="cx-invite-status" class="cx-group-invite-status"></p><div class="cx-group-invite-actions"><button type="button" id="cx-invite-cancel" class="cx-group-invite-cancel">Close</button><button type="button" id="cx-invite-join" class="cx-group-join-now">Join Now</button></div></section>';
    document.body.appendChild(overlay);
    $("cx-invite-cancel").addEventListener("click", closePreview);
    $("cx-invite-join").addEventListener("click", joinGroup);
    overlay.addEventListener("click", e => { if (e.target === overlay) closePreview(); });
    return overlay;
  }

  function closePreview() {
    overlay?.classList.add("hidden");
    activeGroup = null;
    busy = false;
  }

  function setStatus(message) {
    const el = $("cx-invite-status");
    if (el) el.textContent = message || "";
  }

  function setJoinButton(label, disabled) {
    const b = $("cx-invite-join");
    if (!b) return;
    b.textContent = label;
    b.disabled = !!disabled;
    b.style.opacity = disabled ? ".65" : "1";
  }

  async function showGroupPreview(code) {
    if (!currentUid()) {
      showToast("Group invite দেখতে আগে CircleX-এ লগইন করুন", "info");
      return;
    }
    makeOverlay().classList.remove("hidden");
    setStatus("Group information loading…");
    setJoinButton("Join Now", true);
    try {
      const snap = await db.ref("groups").orderByChild("inviteCode").equalTo(code).once("value");
      const entry = Object.entries(snap.val() || {})[0];
      if (!entry) {
        setStatus("এই group invite link সঠিক নয় বা আর সক্রিয় নেই।");
        $("cx-invite-name").textContent = "Group পাওয়া যায়নি";
        $("cx-invite-members").textContent = "";
        $("cx-invite-description").textContent = "";
        return;
      }
      const [groupId, group] = entry;
      activeGroup = { id: groupId, ...group, inviteCode: code };
      const memberCount = Object.keys(group.members || {}).length;
      $("cx-invite-name").textContent = group.name || "CircleX Group";
      $("cx-invite-members").textContent = memberCount + " members";
      $("cx-invite-description").textContent = group.description || group.about || "এই CircleX group-এ যোগ দিয়ে সদস্যদের সঙ্গে কথা বলুন।";
      const avatar = $("cx-invite-avatar");
      if (group.photoURL) {
        const img = document.createElement("img");
        img.src = group.photoURL; img.alt = ""; img.className = "cx-group-invite-avatar";
        img.id = "cx-invite-avatar";
        avatar.replaceWith(img);
      } else {
        const fallback = document.createElement("div");
        fallback.id = "cx-invite-avatar";
        fallback.className = "cx-group-invite-avatar";
        fallback.textContent = (group.name || "CX").slice(0, 2).toUpperCase();
        avatar.replaceWith(fallback);
      }
      if (group.members?.[currentUid()]) {
        setStatus("আপনি এই group-এর সদস্য।");
        setJoinButton("Open Group", false);
      } else {
        const request = await db.ref("groupJoinRequests/" + groupId + "/" + currentUid()).once("value").catch(() => null);
        const status = request?.val()?.status;
        if (status === "pending") {
          setStatus("আপনার Join Request admin-এর অনুমোদনের অপেক্ষায় আছে।");
          setJoinButton("Request Pending", true);
        } else if (status === "blocked") {
          setStatus("আপনার request এই group-এর admin block করেছেন।");
          setJoinButton("Join unavailable", true);
        } else {
          setStatus(group.requireAdminApproval ? "Join করতে admin-এর অনুমোদন লাগবে।" : "Join করলে আপনি member হিসেবে message করতে পারবেন।");
          setJoinButton(group.requireAdminApproval ? "Request to Join" : "Join Now", false);
        }
      }
    } catch (error) {
      setStatus("Group তথ্য লোড করা যায়নি: " + (error.message || "unknown error"));
    }
  }

  async function joinGroup() {
    if (!activeGroup || busy || !currentUid()) return;
    busy = true;
    const button = $("cx-invite-join");
    if (button) { button.disabled = true; button.textContent = "Please wait…"; }
    try {
      const groupId = activeGroup.id;
      const fresh = await db.ref("groups/" + groupId).once("value");
      const group = fresh.val();
      if (!group || group.inviteCode !== activeGroup.inviteCode) throw new Error("এই invite link আর বৈধ নেই");
      if (group.members?.[currentUid()]) {
        closePreview();
        document.getElementById("app-view")?.classList.add("chat-open");
        ChatManager.openGroupChat(groupId, { id: groupId, ...group });
        return;
      }
      if (group.requireAdminApproval) {
        const requestRef = db.ref("groupJoinRequests/" + groupId + "/" + currentUid());
        const existing = (await requestRef.once("value")).val();
        if (existing?.status === "blocked") throw new Error("আপনার join request block করা হয়েছে");
        await requestRef.set({
          uid: currentUid(),
          email: auth.currentUser.email || "",
          createdAt: firebase.database.ServerValue.TIMESTAMP,
          status: "pending"
        });
        setStatus("Join Request পাঠানো হয়েছে। Admin approve করলে আপনি member হবেন।");
        setJoinButton("Request Pending", true);
        return;
      }
      const updates = {};
      updates["groups/" + groupId + "/members/" + currentUid()] = "member";
      updates["userChats/" + currentUid() + "/" + groupId] = {
        type: "group", title: group.name || "Group",
        lastMessage: "আপনি invite link দিয়ে join করেছেন",
        lastTime: firebase.database.ServerValue.TIMESTAMP, unread: 0
      };
      await db.ref().update(updates);
      const joined = { ...group, members: { ...(group.members || {}), [currentUid()]: "member" } };
      closePreview();
      document.getElementById("app-view")?.classList.add("chat-open");
      ChatManager.openGroupChat(groupId, { id: groupId, ...joined });
      showToast("আপনি group-এর member হয়েছেন", "success");
    } catch (error) {
      setStatus(error.message || "Group-এ join করা যায়নি");
      setJoinButton("Try Again", false);
    } finally {
      busy = false;
    }
  }

  function parseInviteUrl(raw) {
    try {
      const url = new URL(raw, location.href);
      if (url.origin !== location.origin) return null;
      const code = url.searchParams.get("joinGroup");
      return code ? { code } : null;
    } catch { return null; }
  }

  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a.cx-message-link");
    if (!anchor) return;
    const invite = parseInviteUrl(anchor.href);
    if (!invite) return; // External links keep target=_blank behaviour.
    event.preventDefault();
    event.stopPropagation();
    showGroupPreview(invite.code);
  });

  function handleQueryInvite() {
    const code = new URLSearchParams(location.search).get("joinGroup");
    if (code && currentUid()) showGroupPreview(code);
  }

  document.addEventListener("DOMContentLoaded", () => {
    auth.onAuthStateChanged(user => { if (user) handleQueryInvite(); });
  });
})();
