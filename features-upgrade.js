/* CircleX upgrade layer. Keeps user preferences local and adds safe UI enhancements.
   Real-time calling/E2EE require the separately configured LiveKit and key-management flows. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const uid = () => auth?.currentUser?.uid || '';
  const pref = (key, fallback=false) => {
    try { const v=localStorage.getItem('cx_'+key); return v===null?fallback:v==='true'; } catch { return fallback; }
  };
  const setPref = (key,value) => { try { localStorage.setItem('cx_'+key,String(value)); } catch {} };
  const muted = chatId => pref('mute_all',false) || pref('mute_'+chatId,false);
  let audioContext = null, lastSeenMessage = null, lastDeleted = null, lastDeleteTimer = null;

  function sound(freq=740, duration=.16) {
    if (muted(ChatManager?.currentChat?.chatId) || pref('mute_notifications',false)) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state==='suspended') audioContext.resume();
      const osc=audioContext.createOscillator(), gain=audioContext.createGain();
      osc.type='sine'; osc.frequency.value=freq; gain.gain.setValueAtTime(.0001,audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.12,audioContext.currentTime+.02);
      gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+duration);
      osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime+duration);
    } catch {}
  }
  function notify(title, body, tag) {
    if (muted(ChatManager?.currentChat?.chatId) || pref('mute_notifications',false)) return;
    if (!pref('mute_notifications',false)) {
      const tone = localStorage.getItem('cx_notification_ringtone') || 'itachi';
      if (tone !== 'silent') {
        const src = tone === 'naruto' ? 'Naruto%20Main%20Theme%20%5BKtDPqNo7fio%5D.mp3' : 'Itachi%20Mangekyou%20Sharingan%20Sound%20Effect%20%5BgXfLHWTP8fM%5D.mp3';
        try { const audio = new Audio(src); audio.volume = 0.8; audio.play().catch(()=>{}); } catch {}
      }
    }
    if ('Notification' in window && Notification.permission==='granted' && document.hidden) {
      try { new Notification(title,{body,tag,icon:'logo.png'}); } catch {}
    }
  }
  function addSettings() {
    const host=$('settings-panel-container'); if(!host || $('cx-extra-settings')) return;
    const card=document.createElement('section'); card.id='cx-extra-settings'; card.className='settings-card';
    card.innerHTML=`<h4>⚙️ Advanced Settings</h4>
      <label class="cx-setting-row"><span>সব Notification mute</span><input id="cx-mute-all" type="checkbox"></label>
      <label class="cx-setting-row"><span>Notification sound mute</span><input id="cx-mute-sound" type="checkbox"></label>
      <label class="cx-setting-row"><span>Golden premium messages</span><input id="cx-gold-messages" type="checkbox"></label>
      <label class="cx-setting-row"><span>Reduced motion</span><input id="cx-reduced-motion" type="checkbox"></label>
      <label class="cx-setting-row"><span>Language / ভাষা</span><select id="cx-language"><option value="bn">বাংলা</option><option value="en">English</option></select></label>
      <label class="cx-setting-row"><span>Theme</span><select id="cx-theme"><option value="dark">Dark</option><option value="light">Light</option><option value="gold">Golden</option><option value="ocean">Ocean</option></select></label>
      <h4>🔊 Call ringtone</h4>
      <select id="cx-call-ringtone" class="settings-action-btn"><option value="default">ডিভাইসের Default ringtone</option><option value="naruto">Naruto Main Theme</option><option value="itachi">Itachi Sharingan</option><option value="silent">Silent</option></select>
      <div class="cx-tone-actions"><button type="button" id="cx-test-call-tone" class="settings-action-btn">▶ Test</button><button type="button" id="cx-stop-call-tone" class="settings-action-btn">■ Off</button></div>
      <h4>🔔 Notification ringtone</h4>
      <select id="cx-notification-ringtone" class="settings-action-btn"><option value="default">ডিভাইসের Default sound</option><option value="itachi">Itachi Sharingan</option><option value="naruto">Naruto Main Theme</option><option value="silent">Silent</option></select>
      <div class="cx-tone-actions"><button type="button" id="cx-test-notification-tone" class="settings-action-btn">▶ Test</button><button type="button" id="cx-stop-notification-tone" class="settings-action-btn">■ Off</button></div>
      <h4>📱 App permissions</h4>
      <button type="button" id="cx-request-app-permissions" class="settings-action-btn">🔐 Contacts + Camera + Microphone + Notification</button>
      <button type="button" id="cx-overlay-permission" class="settings-action-btn">▣ Display over other apps</button>
      <button type="button" id="cx-enable-notifications" class="settings-action-btn">🔔 Enable browser notifications</button>
      <button type="button" id="cx-clear-local" class="settings-action-btn danger">🧹 Delete all messages in current chat for me</button>
      <p class="settings-sub">Notification permission browser থেকে নিতে হবে। Chat mute আলাদা করে chat header-এর menu থেকে সেট করা যাবে।</p>`;
    host.appendChild(card);
    $('cx-mute-all').checked=pref('mute_all'); $('cx-mute-sound').checked=pref('mute_notifications');
    $('cx-call-ringtone').value=localStorage.getItem('cx_call_ringtone')||'naruto';
    $('cx-notification-ringtone').value=localStorage.getItem('cx_notification_ringtone')||'itachi';
    let cxTonePreview=null;
    const stopTone=()=>{if(cxTonePreview){cxTonePreview.pause();cxTonePreview.currentTime=0;cxTonePreview=null;}};
    const toneSource=tone=>tone==='naruto'?'Naruto%20Main%20Theme%20%5BKtDPqNo7fio%5D.mp3':'Itachi%20Mangekyou%20Sharingan%20Sound%20Effect%20%5BgXfLHWTP8fM%5D.mp3';
    const playTone=tone=>{stopTone();if(tone==='silent')return;try{cxTonePreview=new Audio(tone==='default'?'':toneSource(tone));if(tone==='default')return;cxTonePreview.loop=true;cxTonePreview.volume=.85;cxTonePreview.play().catch(()=>showToast('Test sound চালু করা যায়নি','error'));}catch(e){showToast('Test sound চালু করা যায়নি','error');}};
    const saveTones=()=>{localStorage.setItem('cx_call_ringtone',$('cx-call-ringtone').value);localStorage.setItem('cx_notification_ringtone',$('cx-notification-ringtone').value);if(window.CircleXNative?.setRingtonePreferences)window.CircleXNative.setRingtonePreferences($('cx-call-ringtone').value,$('cx-notification-ringtone').value);};
    $('cx-call-ringtone').onchange=saveTones; $('cx-notification-ringtone').onchange=saveTones;
    saveTones();
    $('cx-test-call-tone').onclick=()=>playTone($('cx-call-ringtone').value);
    $('cx-test-notification-tone').onclick=()=>playTone($('cx-notification-ringtone').value);
    $('cx-stop-call-tone').onclick=stopTone; $('cx-stop-notification-tone').onclick=stopTone;
    $('cx-request-app-permissions').onclick=async()=>{
      if(window.CircleXNative?.requestAppPermissions){window.CircleXNative.requestAppPermissions();showToast('Android permission dialog দেখানো হচ্ছে','info');return;}
      try{if('Notification'in window)await Notification.requestPermission();const stream=await navigator.mediaDevices?.getUserMedia({audio:true,video:true});stream?.getTracks().forEach(t=>t.stop());showToast('Browser camera, microphone ও notification permission চাওয়া হয়েছে','success');}catch(e){showToast('কিছু permission দেওয়া হয়নি: '+(e.message||''),'error');}
    };
    $('cx-overlay-permission').onclick=()=>{if(window.CircleXNative?.openOverlaySettings){window.CircleXNative.openOverlaySettings();}else showToast('Display over other apps শুধু Android app-এ পাওয়া যায়','info');};
    $('cx-gold-messages').checked=pref('gold_messages',true); $('cx-reduced-motion').checked=pref('reduced_motion');
    $('cx-language').value=localStorage.getItem('cx_language')||'bn';
    $('cx-theme').value=localStorage.getItem('cx_theme')||'dark';
    $('cx-mute-all').onchange=e=>setPref('mute_all',e.target.checked);
    $('cx-mute-sound').onchange=e=>setPref('mute_notifications',e.target.checked);
    $('cx-gold-messages').onchange=e=>{setPref('gold_messages',e.target.checked); decoratePremiumMessages();};
    $('cx-reduced-motion').onchange=e=>{setPref('reduced_motion',e.target.checked);document.documentElement.classList.toggle('cx-reduced-motion',e.target.checked);};
    $('cx-language').onchange=e=>{localStorage.setItem('cx_language',e.target.value);document.documentElement.lang=e.target.value;showToast(e.target.value==='bn'?'ভাষা বাংলা নির্বাচন করা হয়েছে':'Language set to English','success');};
    $('cx-theme').onchange=e=>applyTheme(e.target.value);
    $('cx-enable-notifications').onclick=async()=>{if(!('Notification'in window))return showToast('এই browser notification support করে না','error');const p=await Notification.requestPermission();showToast(p==='granted'?'Notification চালু হয়েছে':'Notification permission পাওয়া যায়নি',p==='granted'?'success':'error');};
    $('cx-clear-local').onclick=async()=>{const chat=ChatManager?.currentChat;if(!chat||!ChatManager.currentUid)return showToast('আগে একটি chat খুলুন','error');if(!confirm('এই chat-এর সব message শুধু আপনার view থেকে মুছবেন? অন্যদের কাছে থাকবে।'))return;const ids=Object.keys(ChatManager.messagesCache||{});try{const updates={};ids.forEach(id=>updates['messages/'+chat.chatId+'/'+id+'/deletedFor/'+ChatManager.currentUid]=true);if(ids.length)await db.ref().update(updates);showToast('এই chat-এর message শুধু আপনার জন্য মুছে ফেলা হয়েছে','success');}catch(e){showToast('Delete করা যায়নি: '+e.message,'error');}};
  }
  function applyTheme(theme) {
    localStorage.setItem('cx_theme',theme);
    document.body.classList.toggle('light-mode',theme==='light');
    document.documentElement.classList.toggle('cx-gold-theme',theme==='gold');
    document.documentElement.classList.toggle('cx-ocean-theme',theme==='ocean');
  }
  function addChatMuteControl() {
    if(!ChatManager?.currentChat) return;
    $('cx-chat-mute')?.remove();
    const head=document.querySelector('.chat-header-actions'); if(!head)return;
    const b=document.createElement('button'); b.id='cx-chat-mute';b.type='button';b.className='icon-btn';
    const id=ChatManager.currentChat.chatId;
    const paint=()=>{const on=pref('mute_'+id);b.textContent=on?'🔕':'🔔';b.title=on?'Unmute chat':'Mute chat';};
    b.onclick=()=>{setPref('mute_'+id,!pref('mute_'+id));paint();showToast(pref('mute_'+id)?'এই chat mute করা হয়েছে':'এই chat unmute করা হয়েছে','info');};
    head.appendChild(b);paint();
  }
  function decoratePremiumMessages() {
    const rows=document.querySelectorAll('#messages-container .message-row');
    rows.forEach(row=>{
      const name=row.querySelector('.message-sender')?.textContent;
      const text=row.querySelector('.message-text')?.textContent;
      const mine=row.classList.contains('mine');
      const peer=mine?AuthManager?.currentProfile:(ChatManager?.currentChat?.type==='direct'?ChatListManager?.usersMap?.[ChatManager.currentChat.peerUid]:Object.values(ChatListManager?.usersMap||{}).find(u=>u?.name===name));
      const premium=!!(peer?.isPremium||peer?.tier==='premium');
      row.classList.toggle('cx-premium-message',pref('gold_messages',true)&&premium&&!text?.startsWith('এই মেসেজটি মুছে'));
    });
  }
  function showProfileCard() {
    const chat=ChatManager?.currentChat; if(!chat || chat.type!=='direct')return false;
    const p=ChatListManager?.usersMap?.[chat.peerUid]||{};
    const modal=$('chat-info-modal'),body=$('chat-info-body');if(!modal||!body)return false;
    const premium=!!(p.isPremium||p.tier==='premium');
    body.innerHTML=`<div class="cx-profile-card">
      ${p.bannerURL&&premium?`<img class="cx-profile-banner" src="${escapeHTML(p.bannerURL)}" alt="Profile banner">`:''}
      <div class="cx-profile-head">${p.photoURL?`<img src="${escapeHTML(p.photoURL)}" alt="" class="cx-profile-avatar">`:`<div class="cx-profile-avatar cx-fallback">${escapeHTML(getInitials(p.name||'User'))}</div>`}
      <div><h3>${escapeHTML(p.name||'Member')} ${premium?'<span class="tier-badge premium">✦ Premium</span>':''}</h3><p>${escapeHTML(p.email||'')}</p></div></div>
      <p class="cx-profile-bio">${escapeHTML(p.bio||'CircleX Squad Member')}</p></div>`;
    $('chat-info-title').textContent='Profile';modal.classList.remove('hidden');return true;
  }
  function addGroupAddByEmail() {
    const chat=ChatManager?.currentChat;if(!chat||chat.type!=='group')return;
    const body=$('chat-info-body');if(!body||$('cx-add-member-panel'))return;
    const grp=ChatListManager?.groupsMap?.[chat.chatId]||chat.rawGroup||{};
    const admin=['owner','admin'].includes(grp.members?.[uid()])||grp.createdBy===uid();
    if(!admin)return;
    const panel=document.createElement('div');panel.id='cx-add-member-panel';panel.className='group-edit-panel';
    panel.innerHTML='<h4>➕ Add member by email</h4><input id="cx-member-email" type="email" placeholder="member@example.com"><button type="button" id="cx-add-member-btn" class="btn-primary">Add member</button><label class="premium-permission-row"><input type="checkbox" id="cx-admin-review"> Admin approval required for invite links</label><button type="button" id="cx-copy-group-link" class="settings-action-btn">🔗 Copy group invite link</button><div id="cx-group-join-requests"><h4>Pending join requests</h4><p class="settings-sub">Loading…</p></div>';
    body.prepend(panel);
    $('cx-admin-review').checked=!!grp.requireAdminApproval;
    $('cx-admin-review').onchange=async e=>{await db.ref('groups/'+chat.chatId+'/requireAdminApproval').set(e.target.checked);};
    $('cx-add-member-btn').onclick=async()=>{
      const email=$('cx-member-email').value.trim().toLowerCase();if(!email)return showToast('Email লিখুন','error');
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return showToast('সঠিক email লিখুন','error');
      const found=Object.entries(ChatListManager.usersMap||{}).find(([,u])=>(u?.email||'').toLowerCase()===email);
      if(!found)return showToast('এই email-এর CircleX account পাওয়া যায়নি','error');
      const [memberUid,memberProfile]=found;if(memberUid===uid())return showToast('নিজেকে group-এ add করা যাবে না','error');if(grp.members?.[memberUid])return showToast('তিনি ইতিমধ্যে member','info');
      try{const groupSnap=await db.ref('groups/'+chat.chatId).once('value');const currentGroup=groupSnap.val()||grp;if(!currentGroup.members||!currentGroup.members[uid()])throw new Error('আপনি এই group-এর member নন');if(!['admin','owner'].includes(currentGroup.members[uid()])&&currentGroup.createdBy!==uid())throw new Error('শুধু group admin member add করতে পারবেন');const updates={};updates['groups/'+chat.chatId+'/members/'+memberUid]='member';updates['userChats/'+memberUid+'/'+chat.chatId]={type:'group',title:currentGroup.name||'Group',lastMessage:'আপনাকে group-এ add করা হয়েছে',lastTime:Date.now(),unread:0};updates['userChats/'+uid()+'/'+chat.chatId+'/lastTime']=Date.now();await db.ref().update(updates);showToast((memberProfile.name||email)+' group-এ add হয়েছে','success');$('cx-member-email').value='';}catch(e){showToast('Member add করা যায়নি: '+e.message,'error');}
    };
    const requestHost=$('cx-group-join-requests');
    const renderRequests=async()=>{
      if(!requestHost)return;
      try{
        const snap=await db.ref('groupJoinRequests/'+chat.chatId).once('value');
        const requests=Object.entries(snap.val()||{}).filter(([,r])=>r&&r.status==='pending');
        requestHost.innerHTML='<h4>Pending join requests</h4>';
        if(!requests.length){requestHost.insertAdjacentHTML('beforeend','<p class="settings-sub">কোনো pending request নেই</p>');return;}
        requests.forEach(([requestUid,request])=>{
          const row=document.createElement('div');row.className='cx-join-request';
          const who=document.createElement('span');who.textContent=request.email||requestUid;
          const accept=document.createElement('button');accept.type='button';accept.textContent='Accept';
          const reject=document.createElement('button');reject.type='button';reject.textContent='Block';
          accept.onclick=async()=>{try{const fresh=await db.ref('groups/'+chat.chatId).once('value');const g=fresh.val()||{};if(!['admin','owner'].includes(g.members?.[uid()])&&g.createdBy!==uid())throw new Error('Admin permission required');const updates={};updates['groups/'+chat.chatId+'/members/'+requestUid]='member';updates['userChats/'+requestUid+'/'+chat.chatId]={type:'group',title:g.name||'Group',lastMessage:'আপনার join request accepted হয়েছে',lastTime:Date.now(),unread:0};updates['groupJoinRequests/'+chat.chatId+'/'+requestUid+'/status']='accepted';await db.ref().update(updates);showToast('Join request accepted','success');renderRequests();}catch(e){showToast('Accept করা যায়নি: '+e.message,'error');}};
          reject.onclick=async()=>{try{await db.ref('groupJoinRequests/'+chat.chatId+'/'+requestUid).update({status:'blocked',reviewedAt:Date.now(),reviewedBy:uid()});showToast('Request block করা হয়েছে','info');renderRequests();}catch(e){showToast('Block করা যায়নি: '+e.message,'error');}};
          row.append(who,accept,reject);requestHost.appendChild(row);
        });
      }catch(e){requestHost.innerHTML='<p class="settings-sub">Join requests পড়া যায়নি: '+escapeHTML(e.message)+'</p>';}
    };
    renderRequests();
    $('cx-copy-group-link').onclick=async()=>{
      try{let code=grp.inviteCode;if(!code){code=db.ref('groupInvites').push().key;await db.ref('groups/'+chat.chatId+'/inviteCode').set(code);}
        const link=location.origin+location.pathname+'?joinGroup='+encodeURIComponent(code);
        await navigator.clipboard.writeText(link);showToast('Invite link copy হয়েছে','success');
      }catch(e){showToast('Invite link তৈরি করা যায়নি: '+e.message,'error');}
    };
  }
  function initInviteLinkHandler() { /* Group invites are handled by circlex-group-invites.js. */ }
  function initMessageNotifications() {
    if(!ChatManager||ChatManager._cxNotifyWrapped)return;ChatManager._cxNotifyWrapped=true;
    const original=ChatManager.subscribeMessages.bind(ChatManager);
    ChatManager.subscribeMessages=function(chatId){
      const result=original(chatId);
      const ref=this.messagesRef;
      ref?.on('child_added',snap=>{
        const m=snap.val();if(!m||m.senderId===uid()||!m.timestamp)return;
        if(lastSeenMessage===null){lastSeenMessage=m.timestamp;return;}
        if(m.timestamp>lastSeenMessage){const peer=ChatListManager?.usersMap?.[m.senderId]||{};notify(peer.name||'New message',m.text||'আপনাকে একটি attachment পাঠিয়েছে',chatId);}
        lastSeenMessage=Math.max(lastSeenMessage,m.timestamp);
      });
      return result;
    };
  }
  function initUndoDelete() {
    if(!ChatManager||ChatManager._cxUndoWrapped)return;ChatManager._cxUndoWrapped=true;
    const original=ChatManager.deleteForMe.bind(ChatManager);
    ChatManager.deleteForMe=async function(msgId){
      const msg=this.messagesCache?.[msgId];if(!msg)return;
      const chatId=this.currentChat?.chatId, userId=this.currentUid;
      await original(msgId);lastDeleted={msgId,chatId,userId,expires:Date.now()+15*60*1000};
      let bar=$('cx-undo-delete');if(!bar){bar=document.createElement('div');bar.id='cx-undo-delete';bar.className='cx-undo-delete';document.body.appendChild(bar);}
      bar.innerHTML='<span>Message deleted for you</span><button type="button">Undo</button>';
      bar.querySelector('button').onclick=async()=>{
        if(!lastDeleted||Date.now()>lastDeleted.expires)return showToast('Undo সময় শেষ','error');
        await db.ref('messages/'+lastDeleted.chatId+'/'+lastDeleted.msgId+'/deletedFor/'+lastDeleted.userId).remove();
        bar.remove();lastDeleted=null;showToast('Message restore হয়েছে','success');
      };
      clearTimeout(lastDeleteTimer);lastDeleteTimer=setTimeout(()=>{bar.remove();lastDeleted=null;},15*60*1000);
    };
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&lastDeleted&&Date.now()<lastDeleted.expires){e.preventDefault();$('cx-undo-delete')?.querySelector('button')?.click();}});
  }
  function init() {
    addSettings();
    applyTheme(localStorage.getItem('cx_theme')||'dark');
    document.documentElement.classList.toggle('cx-reduced-motion',pref('reduced_motion'));
    initMessageNotifications();initUndoDelete();
    if(ChatManager&&!ChatManager._cxInfoWrapped){
      ChatManager._cxInfoWrapped=true;const old=ChatManager.openChatInfoModal.bind(ChatManager);
      ChatManager.openChatInfoModal=function(){if(this.currentChat?.type==='direct'&&showProfileCard())return;old();addGroupAddByEmail();};
    }
    const oldOpen=ChatManager.openGroupChat.bind(ChatManager);
    ChatManager.openGroupChat=function(...args){const r=oldOpen(...args);setTimeout(()=>{addChatMuteControl();},0);return r;};
    const oldDirect=ChatManager.openDirectChat.bind(ChatManager);
    ChatManager.openDirectChat=function(...args){const r=oldDirect(...args);setTimeout(()=>{addChatMuteControl();},0);return r;};
    const target=$('messages-container');if(target)new MutationObserver(()=>decoratePremiumMessages()).observe(target,{childList:true,subtree:true});
    if(auth?.currentUser)initInviteLinkHandler();
    auth?.onAuthStateChanged?.(u=>{if(u)initInviteLinkHandler();});
  }
  document.addEventListener('DOMContentLoaded',init);
})();
