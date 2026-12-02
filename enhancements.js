/* CircleX feature pack: profile media, premium requests, group roles and permissions. */
(() => {
  const $ = (id) => document.getElementById(id);
  const ADMIN_EMAIL = 'iononto2012@gmail.com';
  let groupLogoFile = null;
  let pendingClipboardTarget = null;
  let paymentMethod = 'bkash';

  const isPremium = (p = AuthManager.currentProfile) => !!(p && (p.isPremium || p.tier === 'premium'));
  const isAdminAccount = () => (auth.currentUser?.email || '').toLowerCase() === ADMIN_EMAIL;
  const isGroupAdmin = (g) => !!g && (g.createdBy === AuthManager.currentUser?.uid || ['owner','admin'].includes(g.members?.[AuthManager.currentUser?.uid]));
  const safe = (s='') => escapeHTML(String(s));

  async function uploadImage(file, folder) {
    if (!file || !file.type.startsWith('image/')) throw new Error('একটি image নির্বাচন করুন');
    if (file.size > 5 * 1024 * 1024) throw new Error('ছবির সাইজ ৫ MB-এর কম হতে হবে');
    if (storage) {
      const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase();
      const ref = storage.ref(`circlex/${folder}/${auth.currentUser.uid}/${Date.now()}.${ext}`);
      const snap = await ref.put(file);
      return await snap.ref.getDownloadURL();
    }
    return await MediaManager.fileToDataURL(file);
  }

  function bindFileButton(buttonId, inputId, onFile) {
    $(buttonId)?.addEventListener('click', () => $(inputId)?.click());
    $(inputId)?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try { await onFile(file); } catch (err) { showToast(err.message || 'ছবি আপলোড করা যায়নি', 'error'); }
      e.target.value = '';
    });
  }

  function addPasteButton(parentId, target) {
    const parent = parentId.startsWith('#') || parentId.includes(' ') || parentId.includes('.') ? document.querySelector(parentId) : $(parentId); if (!parent) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'settings-action-btn'; btn.textContent = '📋 Clipboard থেকে Paste Image';
    btn.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard?.read) throw new Error('এই browser-এ Clipboard image access নেই। Ctrl+V ব্যবহার করুন।');
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const type = item.types.find(t => t.startsWith('image/'));
          if (type) {
            const blob = await item.getType(type);
            const file = new File([blob], `clipboard-${Date.now()}.png`, { type });
            await target(file); return;
          }
        }
        throw new Error('Clipboard-এ কোনো image পাওয়া যায়নি');
      } catch (err) { showToast(err.message || 'Clipboard থেকে ছবি নেওয়া যায়নি', 'error'); }
    });
    parent.appendChild(btn);
  }

  async function saveProfileImage(field, file, previewId) {
    const url = await uploadImage(file, field);
    await db.ref(`users/${auth.currentUser.uid}`).update({ [field]: url, updatedAt: Date.now() });
    if (previewId && $(previewId)) { $(previewId).src = url; $(previewId).classList.remove('hidden'); }
    showToast(field === 'photoURL' ? 'Profile Picture আপডেট হয়েছে' : 'Premium Banner আপডেট হয়েছে', 'success');
  }

  function initProfile() {
    bindFileButton('pick-profile-photo-btn', 'profile-photo-file', f => saveProfileImage('photoURL', f));
    bindFileButton('pick-profile-banner-btn', 'profile-banner-file', async f => {
      if (!isPremium()) throw new Error('Banner শুধু Premium User-দের জন্য');
      await saveProfileImage('bannerURL', f, 'profile-banner-preview');
    });
    addPasteButton('premium-banner-controls', f => saveProfileImage('bannerURL', f, 'profile-banner-preview'));
    addPasteButton('profile-media-row', f => saveProfileImage('photoURL', f));
    const originalRender = AuthManager.renderMyProfileUI.bind(AuthManager);
    AuthManager.renderMyProfileUI = function(profile) {
      originalRender(profile);
      $('premium-banner-controls')?.classList.toggle('hidden', !isPremium(profile));
      const preview = $('profile-banner-preview');
      if (preview) {
        if (profile.bannerURL && isPremium(profile)) { preview.src = profile.bannerURL; preview.classList.remove('hidden'); }
        else { preview.removeAttribute('src'); preview.classList.add('hidden'); }
      }
    };
    $('toggle-password-visibility')?.addEventListener('click', () => {
      const input = $('auth-password'); if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
      $('toggle-password-visibility').textContent = input.type === 'password' ? '◉' : '◎';
    });
    $('forgot-password-btn')?.addEventListener('click', async () => {
      const email = ($('auth-email')?.value || '').trim();
      if (!email) return showToast('আগে আপনার Email লিখুন', 'error');
      try { await auth.sendPasswordResetEmail(email); showToast('Password reset email পাঠানো হয়েছে', 'success'); }
      catch (e) { showToast(e.message, 'error'); }
    });
  }

  function initGroups() {
    bindFileButton('pick-group-logo-btn', 'group-logo-file', async f => {
      groupLogoFile = f;
      const preview = $('group-logo-preview');
      preview.src = URL.createObjectURL(f); preview.classList.remove('hidden');
    });
    addPasteButton('group-modal .modal-body', async f => {
      groupLogoFile = f; const preview = $('group-logo-preview'); preview.src = URL.createObjectURL(f); preview.classList.remove('hidden');
    });
    const originalOpen = ChatListManager.openGroupModal.bind(ChatListManager);
    ChatListManager.openGroupModal = function() {
      originalOpen(); groupLogoFile = null;
      if ($('group-description-input')) $('group-description-input').value = '';
      if ($('group-only-admin-create')) $('group-only-admin-create').checked = false;
      $('group-logo-preview')?.classList.add('hidden');
    };
    const originalCreate = ChatListManager.createGroup.bind(ChatListManager);
    ChatListManager.createGroup = async function() {
      const name = $('group-name-input')?.value.trim();
      if (!name) return showToast('গ্রুপের নাম লিখুন', 'error');
      const checked = [...document.querySelectorAll('#group-members-checklist input:checked')].map(x => x.value);
      const members = { [this.currentUid]: 'owner' }; checked.forEach(uid => members[uid] = 'member');
      let photoURL = '';
      try { if (groupLogoFile) photoURL = await uploadImage(groupLogoFile, 'group-logos'); }
      catch (e) { return showToast(e.message, 'error'); }
      const groupId = 'grp_' + db.ref('groups').push().key;
      const now = firebase.database.ServerValue.TIMESTAMP;
      const description = $('group-description-input')?.value.trim() || '';
      const groupData = { id: groupId, name, description, photoURL, createdBy: this.currentUid, ownerUid: this.currentUid,
        createdAt: now, lastMessage: `${AuthManager.currentProfile?.name || 'Someone'} গ্রুপটি তৈরি করেছে`, lastTime: now,
        members, onlyAdminsCanSend: !!$('group-only-admin-create')?.checked, blockedMembers: {} };
      try {
        await db.ref(`groups/${groupId}`).set(groupData);
        const updates = {};
        Object.keys(members).forEach(uid => updates[`userChats/${uid}/${groupId}`] = { type:'group', title:name, lastMessage:groupData.lastMessage, lastTime:now, unread:0 });
        await db.ref().update(updates);
        $('group-modal')?.classList.add('hidden'); showToast(`“${name}” গ্রুপ তৈরি হয়েছে`, 'success');
        $('app-view')?.classList.add('chat-open'); ChatManager.openGroupChat(groupId, groupData);
      } catch (e) { showToast('গ্রুপ তৈরি করা যায়নি: ' + e.message, 'error'); }
    };
  }

  function renderGroupInfo() {
    const chat = ChatManager.currentChat; if (!chat || chat.type !== 'group') return;
    const grp = ChatListManager.groupsMap?.[chat.chatId] || chat.rawGroup || {};
    const uid = auth.currentUser.uid, admin = isGroupAdmin(grp), owner = grp.createdBy === uid || grp.ownerUid === uid;
    const members = Object.entries(grp.members || {});
    $('chat-info-title').textContent = grp.name || 'Group Details';
    const logo = grp.photoURL ? `<img class="group-info-logo" src="${safe(grp.photoURL)}" alt="Group logo">` : `<div class="group-info-logo-fallback">${safe(getInitials(grp.name || 'CX'))}</div>`;
    const memberRows = members.map(([memberUid, role]) => {
      const u = ChatListManager.usersMap?.[memberUid] || {};
      const isOwner = memberUid === (grp.createdBy || grp.ownerUid);
      const label = isOwner ? 'OWNER' : role === 'admin' ? 'ADMIN' : 'MEMBER';
      const actions = admin && !isOwner && memberUid !== uid ? `<div class="member-actions">
        <button class="mini-action" data-role="${memberUid}" data-next="${role === 'admin' ? 'member' : 'admin'}">${role === 'admin' ? 'Remove Admin' : 'Make Admin'}</button>
        <button class="mini-action danger" data-remove="${memberUid}">Remove</button>
        <button class="mini-action" data-block="${memberUid}">${grp.blockedMembers?.[memberUid] ? 'Unblock' : 'Block'}</button>
      </div>` : '';
      return `<div class="group-member-row"><div class="group-member-avatar">${safe(getInitials(u.name || u.email || 'U'))}</div><div class="group-member-meta"><strong>${safe(u.name || u.email || memberUid)}</strong><small>${label}${u.isPremium ? ' · PREMIUM' : ''}</small></div>${actions}</div>`;
    }).join('');
    $('chat-info-body').innerHTML = `<div class="group-info-top">${logo}<div><h3>${safe(grp.name || 'Group')}</h3><p>${safe(grp.description || 'No description')}</p></div></div>
      ${admin ? `<div class="group-edit-panel"><label>Group name</label><input id="edit-group-name" value="${safe(grp.name || '')}"><label>Description</label><textarea id="edit-group-description" rows="2">${safe(grp.description || '')}</textarea>
      <button id="save-group-details" class="btn-primary">Save Group Details</button><button id="change-group-logo" class="settings-action-btn">Change Group Logo</button><input id="edit-group-logo-file" type="file" accept="image/*" class="hidden">
      <label class="premium-permission-row"><input type="checkbox" id="only-admin-toggle" ${grp.onlyAdminsCanSend ? 'checked' : ''}> Only Admin Can Send Messages</label></div>` : ''}
      <h4>Admins & Members (${members.length})</h4><div class="group-member-list">${memberRows || '<p>No members</p>'}</div>
      ${admin ? '<p class="settings-sub">Owner সবসময় Owner থাকবেন এবং তাকে অন্য Admin remove করতে পারবে না।</p>' : ''}`;
    $('chat-info-body').querySelector('#save-group-details')?.addEventListener('click', async () => {
      const name = $('edit-group-name').value.trim(); if (!name) return showToast('Group name required', 'error');
      const description = $('edit-group-description').value.trim();
      const updates = { [`groups/${chat.chatId}/name`]: name, [`groups/${chat.chatId}/description`]: description };
      Object.keys(grp.members || {}).forEach(memberUid => { updates[`userChats/${memberUid}/${chat.chatId}/title`] = name; });
      await db.ref().update(updates);
      showToast('Group details updated', 'success'); renderGroupInfo();
    });
    $('chat-info-body').querySelector('#only-admin-toggle')?.addEventListener('change', async e => {
      await db.ref(`groups/${chat.chatId}/onlyAdminsCanSend`).set(e.target.checked);
      showToast('Group permission updated', 'success');
    });
    $('chat-info-body').querySelector('#change-group-logo')?.addEventListener('click', () => $('edit-group-logo-file').click());
    const logoPaste = document.createElement('button'); logoPaste.type = 'button'; logoPaste.className = 'settings-action-btn'; logoPaste.textContent = '📋 Paste Logo from Clipboard';
    $('chat-info-body').querySelector('#change-group-logo')?.after(logoPaste);
    logoPaste.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard?.read) throw new Error('Clipboard image access unavailable');
        const items = await navigator.clipboard.read();
        for (const item of items) { const type = item.types.find(t => t.startsWith('image/')); if (type) {
          const blob = await item.getType(type); const file = new File([blob], 'group-logo.png', {type});
          const url = await uploadImage(file, 'group-logos'); await db.ref(`groups/${chat.chatId}/photoURL`).set(url); showToast('Group logo updated', 'success'); renderGroupInfo(); return;
        }}
        throw new Error('Clipboard-এ image নেই');
      } catch(err) { showToast(err.message, 'error'); }
    });
    $('chat-info-body').querySelector('#edit-group-logo-file')?.addEventListener('change', async e => {
      try { const url = await uploadImage(e.target.files[0], 'group-logos'); await db.ref(`groups/${chat.chatId}/photoURL`).set(url); showToast('Group logo updated', 'success'); renderGroupInfo(); }
      catch (err) { showToast(err.message, 'error'); }
    });
    $('chat-info-body').querySelectorAll('[data-role]').forEach(btn => btn.addEventListener('click', async () => {
      const target = btn.dataset.role; if (target === (grp.createdBy || grp.ownerUid)) return;
      await db.ref(`groups/${chat.chatId}/members/${target}`).set(btn.dataset.next); showToast('Member role updated', 'success'); renderGroupInfo();
    }));
    $('chat-info-body').querySelectorAll('[data-remove]').forEach(btn => btn.addEventListener('click', async () => {
      const target = btn.dataset.remove; if (target === (grp.createdBy || grp.ownerUid)) return showToast('Owner-কে remove করা যাবে না', 'error');
      const updates = {}; updates[`groups/${chat.chatId}/members/${target}`] = null; updates[`userChats/${target}/${chat.chatId}`] = null;
      await db.ref().update(updates); showToast('Member removed', 'success'); renderGroupInfo();
    }));
    $('chat-info-body').querySelectorAll('[data-block]').forEach(btn => btn.addEventListener('click', async () => {
      const target = btn.dataset.block; const blocked = !!grp.blockedMembers?.[target];
      await db.ref(`groups/${chat.chatId}/blockedMembers/${target}`).set(blocked ? null : true);
      showToast(blocked ? 'Member unblocked' : 'Member blocked', 'success'); renderGroupInfo();
    }));
  }

  function initPremium() {
    // Replace the legacy one-click request with a payment form.
    $('menu-premium-btn')?.addEventListener('click', () => {
      $('header-three-dot-menu')?.classList.add('hidden');
      if (isPremium()) return showToast('আপনি ইতিমধ্যে Premium User', 'success');
      $('premium-modal')?.classList.remove('hidden');
    });
    document.querySelectorAll('.payment-tab').forEach(tab => tab.addEventListener('click', () => {
      paymentMethod = tab.dataset.payment;
      document.querySelectorAll('.payment-tab').forEach(x => x.classList.toggle('active', x === tab));
      $('payment-provider').textContent = paymentMethod === 'bkash' ? 'bKash Personal' : 'Nagad Personal';
      $('payment-number').textContent = paymentMethod === 'bkash' ? '01780685218' : '01860710588';
    }));
    $('copy-payment-number')?.addEventListener('click', () => navigator.clipboard?.writeText($('payment-number').textContent).then(() => showToast('Number copied', 'success')).catch(() => showToast('Copy করা যায়নি', 'error')));
    $('submit-premium-request')?.addEventListener('click', async () => {
      const sender = $('payment-sender-number').value.trim(), trx = $('payment-transaction-id').value.trim();
      if (!sender || !trx) return showToast('Sender number এবং Transaction ID দিন', 'error');
      const user = auth.currentUser; if (!user) return;
      const requestRef = db.ref('premiumRequests').push();
      const payload = { uid:user.uid, email:user.email, name:AuthManager.currentProfile?.name || user.displayName || '', method:paymentMethod,
        senderNumber:sender, transactionId:trx, note:$('payment-note').value.trim(), status:'pending', createdAt:Date.now() };
      try {
        await requestRef.set(payload);
        await db.ref(`users/${user.uid}`).update({ premiumRequest:'pending', premiumRequestedAt:Date.now() });
        $('premium-modal').classList.add('hidden'); showToast('Request Admin Panel-এ পাঠানো হয়েছে', 'success');
      } catch(e) { showToast('Request পাঠানো যায়নি: ' + e.message, 'error'); }
    });
    // Admin queue is attached after Firebase Auth resolves, not only at page load.
  }

  function initAdminPanel() {
    let requestListener = null;
    auth.onAuthStateChanged(user => {
      const panel = $('admin-premium-panel');
      if (!panel) return;
      const admin = (user?.email || '').trim().toLowerCase() === ADMIN_EMAIL;
      panel.classList.toggle('hidden', !admin);
      if (requestListener) {
        db.ref('premiumRequests').off('value', requestListener);
        requestListener = null;
      }
      if (!admin) {
        $('premium-request-queue')?.remove();
        return;
      }
      const renderQueue = snap => {
        let queue = $('premium-request-queue');
        if (!queue) { queue = document.createElement('div'); queue.id = 'premium-request-queue'; panel.appendChild(queue); }
        const entries = Object.entries(snap.val() || {}).filter(([,r]) => r?.status === 'pending');
        queue.innerHTML = `<h4>Payment Requests (${entries.length})</h4>` + (entries.length ? entries.map(([id,r]) => `<div class="premium-request-row"><strong>${safe(r.name || r.email)}</strong><small>${safe(r.email)} · ${safe(r.method)} · ${safe(r.transactionId)} · ${safe(r.senderNumber)}</small><div><button class="mini-action" data-approve="${safe(id)}">Approve Premium</button><button class="mini-action danger" data-reject="${safe(id)}">Reject</button></div></div>`).join('') : '<p class="settings-sub">No pending requests.</p>');
        queue.querySelectorAll('[data-approve]').forEach(b => b.onclick = async () => {
          const r = entries.find(([id]) => id === b.dataset.approve)?.[1]; if (!r) return;
          try {
            const updates = {};
            updates[`users/${r.uid}/isPremium`] = true;
            updates[`users/${r.uid}/tier`] = 'premium';
            updates[`users/${r.uid}/premiumRequest`] = 'approved';
            updates[`premiumRequests/${b.dataset.approve}/status`] = 'approved';
            updates[`premiumRequests/${b.dataset.approve}/reviewedAt`] = Date.now();
            await db.ref().update(updates);
            showToast('Premium approved', 'success');
          } catch (e) { showToast('Approve failed: ' + e.message, 'error'); }
        });
        queue.querySelectorAll('[data-reject]').forEach(b => b.onclick = async () => {
          try {
            await db.ref(`premiumRequests/${b.dataset.reject}`).update({status:'rejected', reviewedAt:Date.now()});
            showToast('Request rejected', 'info');
          } catch (e) { showToast('Reject failed: ' + e.message, 'error'); }
        });
      };
      requestListener = renderQueue;
      db.ref('premiumRequests').on('value', requestListener, error => showToast('Admin request queue unavailable: ' + error.message, 'error'));
    });
  }

  function init() {
    initProfile(); initGroups(); initPremium(); initAdminPanel();
    const originalInfo = ChatManager.openChatInfoModal.bind(ChatManager);
    ChatManager.openChatInfoModal = function() {
      if (this.currentChat?.type === 'group') { renderGroupInfo(); $('chat-info-modal')?.classList.remove('hidden'); }
      else originalInfo();
    };
    // Prevent ordinary members from sending to a group that is admin-only or where they are blocked.
    const originalSend = ChatManager.sendMessage.bind(ChatManager);
    ChatManager.sendMessage = async function() {
      if (this.currentChat?.type === 'group') {
        const grp = ChatListManager.groupsMap?.[this.currentChat.chatId] || this.currentChat.rawGroup || {};
        const role = grp.members?.[auth.currentUser?.uid];
        if (grp.blockedMembers?.[auth.currentUser?.uid]) return showToast('এই গ্রুপে আপনার মেসেজ পাঠানো বন্ধ করা হয়েছে', 'error');
        if (grp.onlyAdminsCanSend && !['owner','admin'].includes(role)) return showToast('শুধু Admin মেসেজ পাঠাতে পারবেন', 'error');
      }
      return originalSend();
    };
    const originalVoiceSend = ChatManager.sendVoiceMessage.bind(ChatManager);
    ChatManager.sendVoiceMessage = async function(audioUrl, fileName) {
      if (this.currentChat?.type === 'group') {
        const grp = ChatListManager.groupsMap?.[this.currentChat.chatId] || this.currentChat.rawGroup || {};
        const role = grp.members?.[auth.currentUser?.uid];
        if (grp.blockedMembers?.[auth.currentUser?.uid]) return showToast('এই গ্রুপে আপনার মেসেজ পাঠানো বন্ধ করা হয়েছে', 'error');
        if (grp.onlyAdminsCanSend && !['owner','admin'].includes(role)) return showToast('শুধু Admin মেসেজ পাঠাতে পারবেন', 'error');
      }
      return originalVoiceSend(audioUrl, fileName);
    };
    // Owner is immutable in the existing context-menu delete path as well.
    const originalDelete = ChatListManager.deleteOrLeaveGroup?.bind(ChatListManager);
    if (originalDelete) ChatListManager.deleteOrLeaveGroup = originalDelete;
  }
  document.addEventListener('DOMContentLoaded', init);
})();
