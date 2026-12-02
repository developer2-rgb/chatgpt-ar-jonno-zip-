/* CircleX saved messages, composer context actions, clipboard media and reliable image updates. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const uid = () => auth?.currentUser?.uid || '';
  const premium = () => !!(AuthManager?.currentProfile?.isPremium || AuthManager?.currentProfile?.tier === 'premium' || (auth?.currentUser?.email || '').toLowerCase() === 'iononto2012@gmail.com');
  const isImage = f => !!f && (f.type || '').startsWith('image/');
  const safeName = f => (f?.name || 'attachment').replace(/[^a-z0-9._-]/gi, '_');

  async function uploadImage(file, folder) {
    if (!file || !isImage(file)) throw new Error('একটি image নির্বাচন করুন');
    if (file.size > 8 * 1024 * 1024) throw new Error('মূল ছবির সাইজ ৮ MB-এর কম হতে হবে');
    const image = new Image();
    const source = URL.createObjectURL(file);
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('ছবিটি পড়া যায়নি'));
        image.src = source;
      });
      const maxSide = folder === 'app-logo' ? 320 : 384;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Image compression সমর্থিত নয়');
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      let quality = 0.78;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > 190000 && quality > 0.4) {
        quality -= 0.08;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length > 190000) throw new Error('ছবিটি আরও ছোট করে নির্বাচন করুন (সর্বোচ্চ প্রায় ১৪০ KB)');
      return dataUrl;
    } finally {
      URL.revokeObjectURL(source);
    }
  }

  function applyAppLogo(dataUrl) {
    document.querySelectorAll('.brand-logo').forEach(el => {
      if (dataUrl) {
        el.textContent = '';
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = 'CircleX Logo';
        img.className = 'cx-app-logo-image';
        el.appendChild(img);
      } else {
        el.textContent = 'CX';
      }
    });
    let favicon = document.querySelector('link[rel="icon"]');
    if (favicon && dataUrl) favicon.href = dataUrl;
    else if (favicon) favicon.href = 'logo.png';
  }

  function bindAppLogo() {
    if (!db) return;
    db.ref('appSettings/brandLogo').on('value', snap => applyAppLogo(snap.val() || ''));
    const panel = $('admin-brand-logo-panel');
    const updateAdminPanel = user => panel?.classList.toggle('hidden', (user?.email || '').toLowerCase() !== 'iononto2012@gmail.com');
    updateAdminPanel(auth?.currentUser);
    auth?.onAuthStateChanged?.(updateAdminPanel);
    $('pick-app-logo-btn')?.addEventListener('click', () => $('app-logo-file')?.click());
    $('app-logo-file')?.addEventListener('change', async e => {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file) return;
      if ((auth?.currentUser?.email || '').toLowerCase() !== 'iononto2012@gmail.com') return showToast('শুধু Admin App Logo পরিবর্তন করতে পারবেন', 'error');
      try {
        const dataUrl = await uploadImage(file, 'app-logo');
        await db.ref('appSettings/brandLogo').set(dataUrl);
        showToast('App Logo পরিবর্তন হয়েছে', 'success');
      } catch (err) { showToast('App Logo পরিবর্তন হয়নি: ' + err.message, 'error'); }
    });
  }

  function setImagePreview(file, imgId) {
    const img = $(imgId); if (!img) return;
    if (img.dataset.objectUrl) URL.revokeObjectURL(img.dataset.objectUrl);
    img.dataset.objectUrl = URL.createObjectURL(file);
    img.src = img.dataset.objectUrl; img.classList.remove('hidden');
  }

  async function bindReliableLogos() {
    // Capture-phase handlers replace legacy listeners, preventing stale/duplicate uploads.
    $('profile-photo-file')?.addEventListener('change', async e => {
      e.stopImmediatePropagation();
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file || !uid()) return;
      try {
        const url = await uploadImage(file, 'profile-photos');
        await db.ref('users/' + uid()).update({photoURL:url, updatedAt:Date.now()});
        if (AuthManager.currentProfile) AuthManager.currentProfile.photoURL = url;
        AuthManager.renderMyProfileUI(AuthManager.currentProfile);
        showToast('Profile picture সফলভাবে পরিবর্তন হয়েছে', 'success');
      } catch(err) { showToast('Profile picture পরিবর্তন হয়নি: ' + err.message, 'error'); }
    }, true);

    $('group-logo-file')?.addEventListener('change', e => {
      e.stopImmediatePropagation();
      const file = e.target.files?.[0]; if (!file) return;
      window.CircleXPendingGroupLogo = file;
      setImagePreview(file, 'group-logo-preview');
      e.target.value = '';
    }, true);

    $('pick-group-logo-btn')?.addEventListener('click', e => {
      // Keep the original picker trigger; only one listener should open the file dialog.
      e.stopImmediatePropagation();
      $('group-logo-file')?.click();
    }, true);

    document.addEventListener('change', async e => {
      if (e.target?.id !== 'edit-group-logo-file') return;
      e.stopImmediatePropagation();
      const file = e.target.files?.[0]; e.target.value = '';
      const chat = ChatManager?.currentChat;
      if (!file || !chat || chat.type !== 'group') return;
      const grp = ChatListManager?.groupsMap?.[chat.chatId] || chat.rawGroup || {};
      if (!(grp.createdBy === uid() || ['owner','admin'].includes(grp.members?.[uid()]))) return showToast('শুধু Group Admin logo বদলাতে পারবেন', 'error');
      try {
        const url = await uploadImage(file, 'group-logos');
        await db.ref('groups/' + chat.chatId + '/photoURL').set(url);
        chat.photoURL = url; if (chat.rawGroup) chat.rawGroup.photoURL = url;
        if (ChatListManager.groupsMap?.[chat.chatId]) ChatListManager.groupsMap[chat.chatId].photoURL = url;
        ChatManager.refreshHeaderPresence();
        ChatListManager.renderChatsList();
        showToast('Group logo সফলভাবে পরিবর্তন হয়েছে', 'success');
        ChatManager.openChatInfoModal();
      } catch(err) { showToast('Group logo পরিবর্তন হয়নি: ' + err.message, 'error'); }
    }, true);
  }

  function installSavedMessages() {
    const button = $('settings-saved-messages-btn');
    if (!button || button.dataset.bound === 'true') return;
    button.dataset.bound = 'true';
    button.addEventListener('click', async () => {
      if (!uid()) return showToast('আগে লগইন করুন', 'error');
      const id = 'saved_' + uid();
      const me = AuthManager?.currentProfile || {};
      try {
        await db.ref('userChats/' + uid() + '/' + id).update({
          type: 'direct',
          peerId: uid(),
          title: 'Saved Messages',
          lastMessage: 'নিজের জন্য সংরক্ষিত মেসেজ',
          lastTime: Date.now(),
          unread: 0,
          isSavedMessages: true
        });
        $('app-view')?.classList.add('chat-open');
        await ChatManager.openDirectChat(id, {
          uid: uid(),
          name: 'Saved Messages',
          photoURL: me.photoURL || ''
        });
        if ($('peer-name')) $('peer-name').textContent = 'Saved Messages';
        if ($('peer-presence-text')) $('peer-presence-text').textContent = 'শুধু আপনি দেখতে পাবেন';
      } catch (err) {
        showToast('Saved Messages খোলা যায়নি: ' + (err.message || 'Unknown error'), 'error');
      }
    });
  }
  function ensureComposerMenu() {
    const input = $('message-input'); if (!input || $('cx-composer-menu')) return;
    const menu = document.createElement('div');
    menu.id='cx-composer-menu'; menu.className='cx-composer-menu hidden';
    menu.innerHTML = '<button type="button" data-action="paste">📋 Paste</button><button type="button" data-action="upload">📎 Upload</button><button type="button" data-action="design">🎨 Change Design</button>';
    document.body.appendChild(menu);
    const design = document.createElement('div'); design.id='cx-design-menu'; design.className='cx-design-menu hidden';
    design.innerHTML = '<strong>Writing box design</strong><button data-design="classic">Classic</button><button data-design="midnight">Midnight</button><button data-design="glass">Glass</button><button data-design="platinum">✦ Platinum Premium</button>';
    document.body.appendChild(design);

    const place = (el, x, y) => {
      el.classList.remove('hidden');
      const w=el.offsetWidth||190,h=el.offsetHeight||160;
      el.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';
      el.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px';
    };
    input.addEventListener('contextmenu', e => { e.preventDefault(); design.classList.add('hidden'); place(menu,e.clientX,e.clientY); });
    document.addEventListener('click', e => {
      if (!menu.contains(e.target) && !design.contains(e.target)) { menu.classList.add('hidden'); design.classList.add('hidden'); }
    });
    menu.addEventListener('click', async e => {
      const action=e.target.closest('button')?.dataset.action; if(!action)return;
      menu.classList.add('hidden');
      if(action==='upload') { $('media-file-input')?.click(); return; }
      if(action==='design') { place(design,Math.min(innerWidth-210, e.clientX||20),Math.min(innerHeight-190,e.clientY||20)); return; }
      if(action==='paste') await pasteFromClipboard();
    });
    design.addEventListener('click', e => {
      const btn=e.target.closest('[data-design]'); if(!btn)return;
      const choice=btn.dataset.design;
      if(choice==='platinum' && !premium()) return showToast('Platinum design শুধু Premium User-দের জন্য', 'error');
      localStorage.setItem('cx_composer_design',choice); applyComposerDesign();
      design.classList.add('hidden'); showToast('Writing box design পরিবর্তন হয়েছে', 'success');
    });
    document.addEventListener('paste', e => {
      const target = e.target;
      if (target !== input && !target?.closest?.('#message-input')) return;
      const files = [...(e.clipboardData?.items || [])].filter(i => i.kind==='file').map(i=>i.getAsFile()).filter(Boolean);
      if(files.length) { e.preventDefault(); acceptPastedFile(files[0]); }
    });
    applyComposerDesign();
  }

  async function pasteFromClipboard() {
    try {
      if (navigator.clipboard?.read) {
        const items=await navigator.clipboard.read();
        for(const item of items) {
          const type=item.types.find(t=>t.startsWith('image/') || t==='application/pdf' || t==='application/zip' || t==='application/octet-stream');
          if(type) { const blob=await item.getType(type); const ext=(type.split('/')[1]||'bin').replace(/[^a-z0-9]/gi,''); return acceptPastedFile(new File([blob],'clipboard-attachment.'+ext,{type})); }
        }
      }
      const text=await navigator.clipboard.readText();
      if(text) { const input=$('message-input'); input.setRangeText(text,input.selectionStart,input.selectionEnd,'end'); input.focus(); return; }
      throw new Error('Clipboard-এ paste করার মতো কিছু নেই');
    } catch(err) { showToast('Paste করা যায়নি: '+(err.message||'Clipboard permission দিন'), 'error'); }
  }

  function acceptPastedFile(file) {
    if(!file)return;
    if(file.size>20*1024*1024)return showToast('ফাইল ২০ MB-এর কম হতে হবে', 'error');
    const accepted = typeof MediaManager.setSelectedFile === 'function'
      ? MediaManager.setSelectedFile(file)
      : (MediaManager.selectedFile = file, MediaManager.showPreview(file), true);
    if (!accepted) return;
    ensureMediaEditor();
    const editTools=$('cx-media-edit-tools'); if(editTools){editTools.dataset.rotation='0';editTools.dataset.filter='none';}
    const preview=$('media-preview-img'); if(preview){preview.style.transform='';preview.style.filter='';}
    showToast('Clipboard file preview-তে যোগ হয়েছে', 'success');
  }

  function ensureMediaEditor() {
    const bar=$('media-preview-bar'); if(!bar || $('cx-media-edit-tools'))return;
    const tools=document.createElement('div'); tools.id='cx-media-edit-tools'; tools.className='cx-media-edit-tools';
    tools.innerHTML='<button type="button" data-edit="rotate">↻ Rotate</button><button type="button" data-edit="gray">◐ B&W</button><button type="button" data-edit="warm">☀ Warm</button><button type="button" data-edit="reset">Reset</button>';
    bar.appendChild(tools);
    let rotation=0, filter='none';
    tools.addEventListener('click', e => {
      const action=e.target.closest('button')?.dataset.edit; if(!action)return;
      const img=$('media-preview-img');
      if(action==='rotate') rotation=(rotation+90)%360;
      if(action==='gray') filter='grayscale(1)';
      if(action==='warm') filter='sepia(.45) saturate(1.35)';
      if(action==='reset') { rotation=0;filter='none'; }
      if(img) { img.style.transform='rotate('+rotation+'deg)';img.style.filter=filter; }
      tools.dataset.rotation=String(rotation);tools.dataset.filter=filter;
    });
  }

  async function applyMediaEdits() {
    const file=MediaManager?.selectedFile, tools=$('cx-media-edit-tools');
    if(!file || !isImage(file) || !tools)return file;
    const rotation=Number(tools.dataset.rotation||0), filter=tools.dataset.filter||'none';
    if(!rotation && filter==='none')return file;
    const image=new Image(), src=URL.createObjectURL(file);
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=src;});
    const swap=rotation%180!==0, canvas=document.createElement('canvas');
    canvas.width=swap?image.naturalHeight:image.naturalWidth;canvas.height=swap?image.naturalWidth:image.naturalHeight;
    const ctx=canvas.getContext('2d');ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(rotation*Math.PI/180);ctx.filter=filter;
    ctx.drawImage(image,-image.naturalWidth/2,-image.naturalHeight/2);
    URL.revokeObjectURL(src);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,file.type||'image/png',.92));
    if(!blob)throw new Error('Image edit apply করা যায়নি');
    const edited=new File([blob],file.name||'edited-image.png',{type:blob.type||'image/png'});
    if (typeof MediaManager.setSelectedFile === 'function') MediaManager.setSelectedFile(edited);
    else { MediaManager.selectedFile=edited; MediaManager.showPreview(edited); }
    const preview=$('media-preview-img');if(preview){preview.style.transform='';preview.style.filter='';}
    tools.dataset.rotation='0';tools.dataset.filter='none';
    return edited;
  }

  function applyComposerDesign() {
    const input=$('message-input'); if(!input)return;
    let choice=localStorage.getItem('cx_composer_design');
    if(!choice) choice=premium()?'platinum':'classic';
    if(choice==='platinum'&&!premium())choice='classic';
    input.dataset.design=choice;
    document.documentElement.classList.toggle('cx-platinum-user',premium());
  }

  function overrideCreateGroup() {
    if(!ChatListManager || ChatListManager._cxSavedCreateWrapped)return;
    ChatListManager._cxSavedCreateWrapped=true;
    ChatListManager.createGroup=async function() {
      const name=$('group-name-input')?.value.trim(); if(!name)return showToast('গ্রুপের নাম লিখুন','error');
      const checked=[...document.querySelectorAll('#group-members-checklist input:checked')].map(x=>x.value);
      const members={[uid()]:'owner'};checked.forEach(id=>members[id]='member');
      const file=window.CircleXPendingGroupLogo; let photoURL='';
      try { if(file)photoURL=await uploadImage(file,'group-logos'); }
      catch(err){return showToast('Group logo upload হয়নি: '+err.message,'error');}
      const groupId='grp_'+db.ref('groups').push().key, now=firebase.database.ServerValue.TIMESTAMP;
      const groupData={id:groupId,name,description:$('group-description-input')?.value.trim()||'',photoURL,createdBy:uid(),ownerUid:uid(),createdAt:now,lastMessage:(AuthManager.currentProfile?.name||'আপনি')+' গ্রুপটি তৈরি করেছেন',lastTime:now,members,onlyAdminsCanSend:!!$('group-only-admin-create')?.checked,blockedMembers:{}};
      try{
        await db.ref('groups/'+groupId).set(groupData);
        const updates={};Object.keys(members).forEach(id=>updates['userChats/'+id+'/'+groupId]={type:'group',title:name,lastMessage:groupData.lastMessage,lastTime:now,unread:0});
        await db.ref().update(updates);
        window.CircleXPendingGroupLogo=null;$('group-modal')?.classList.add('hidden');$('app-view')?.classList.add('chat-open');
        ChatManager.openGroupChat(groupId,groupData);showToast('Group তৈরি হয়েছে','success');
      }catch(err){showToast('Group তৈরি হয়নি: '+err.message,'error');}
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindReliableLogos();
    bindAppLogo();
    installSavedMessages();
    ensureComposerMenu();
    ensureMediaEditor();
    overrideCreateGroup();
    const oldSend=ChatManager.sendMessage.bind(ChatManager);
    if(!ChatManager._cxMediaEditWrapped) {
      ChatManager._cxMediaEditWrapped=true;
      ChatManager.sendMessage=async function(...args) {
        try { await applyMediaEdits(); } catch(err) { showToast(err.message,'error'); return; }
        return oldSend(...args);
      };
    }
    const observer=new MutationObserver(()=>ensureMediaEditor());
    const preview=$('media-preview-bar');if(preview)observer.observe(preview,{childList:true,subtree:true});
    auth?.onAuthStateChanged?.(u=>{if(u){setTimeout(()=>{applyComposerDesign();installSavedMessages();},200);}});
  });
})();