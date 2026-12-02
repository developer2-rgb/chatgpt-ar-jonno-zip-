/* CircleX — in-chat message search (client-side, current loaded history). */
(() => {
  const $ = (id) => document.getElementById(id);
  const manager = () => (typeof ChatManager !== "undefined" ? ChatManager : null);
  let activeIndex = -1;
  let results = [];

  function ensureSearchUI() {
    const actions = document.querySelector(".chat-header-actions");
    const messages = $("messages-container");
    if (!actions || !messages || $("cx-message-search-toggle")) return;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.id = "cx-message-search-toggle";
    toggle.className = "icon-btn";
    toggle.title = "এই চ্যাটে মেসেজ খুঁজুন";
    toggle.setAttribute("aria-label", "Search messages");
    toggle.textContent = "⌕";
    actions.prepend(toggle);

    const panel = document.createElement("section");
    panel.id = "cx-message-search";
    panel.className = "cx-message-search hidden";
    panel.innerHTML = '<div class="cx-search-top"><input id="cx-message-search-input" type="search" placeholder="এই চ্যাটে মেসেজ খুঁজুন…" autocomplete="off"><span id="cx-message-search-count" aria-live="polite">0 results</span><button type="button" id="cx-message-search-close" class="icon-btn small" aria-label="Close search">✕</button></div><div id="cx-message-search-results" class="cx-message-search-results"></div>';
    messages.parentNode.insertBefore(panel, messages);

    toggle.addEventListener("click", () => {
      panel.classList.toggle("hidden");
      if (!panel.classList.contains("hidden")) $("cx-message-search-input")?.focus();
      else clearHighlights();
    });
    $("cx-message-search-close").addEventListener("click", () => {
      panel.classList.add("hidden");
      clearHighlights();
    });
    $("cx-message-search-input").addEventListener("input", runSearch);
  }

  function clearHighlights() {
    document.querySelectorAll("#messages-container .cx-search-match").forEach(el => el.classList.remove("cx-search-match"));
    activeIndex = -1;
  }

  function runSearch() {
    const query = ($("cx-message-search-input")?.value || "").trim().toLocaleLowerCase();
    const host = $("cx-message-search-results");
    const count = $("cx-message-search-count");
    if (!host || !count) return;
    clearHighlights();
    host.innerHTML = "";
    if (!query) {
      results = [];
      count.textContent = "0 results";
      return;
    }
    const cache = manager()?.messagesCache || {};
    results = Object.entries(cache)
      .map(([id, msg]) => ({ id, ...msg }))
      .filter(msg => !msg.deletedForEveryone && !msg.deletedFor?.[manager()?.currentUid])
      .filter(msg => [msg.text, msg.fileName, msg.senderName].some(v => String(v || "").toLocaleLowerCase().includes(query)))
      .sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));
    count.textContent = results.length + (results.length === 1 ? " result" : " results");
    if (!results.length) {
      host.textContent = "কোনো মেসেজ পাওয়া যায়নি";
      return;
    }
    results.forEach((msg, index) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "cx-message-search-result";
      const sender = document.createElement("strong");
      sender.textContent = msg.senderName || (msg.senderId === manager()?.currentUid ? "You" : "Member");
      const snippet = document.createElement("span");
      snippet.textContent = msg.text || msg.fileName || "Attachment";
      const time = document.createElement("time");
      time.textContent = typeof formatTime === "function" ? formatTime(msg.timestamp) : "";
      item.append(sender, snippet, time);
      item.addEventListener("click", () => jumpToMessage(msg.id, index));
      host.appendChild(item);
    });
  }

  function jumpToMessage(id, index) {
    clearHighlights();
    activeIndex = index;
    const row = [...document.querySelectorAll("#messages-container [data-message-id]")].find(el => el.dataset.messageId === String(id));
    if (!row) {
      showToast("এই মেসেজটি বর্তমানে লোড করা history-তে নেই", "info");
      return;
    }
    row.scrollIntoView({ behavior: "smooth", block: "center" });
    row.classList.add("cx-search-match");
  }

  document.addEventListener("DOMContentLoaded", () => {
    ensureSearchUI();
    if (window.ChatManager && !ChatManager._cxSearchWrapped) {
      ChatManager._cxSearchWrapped = true;
      const original = ChatManager.renderAllMessages.bind(ChatManager);
      ChatManager.renderAllMessages = function() {
        original();
        if (!$("cx-message-search")?.classList.contains("hidden")) runSearch();
      };
    }
  });
})();
