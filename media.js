// js/media.js — Gallery/File Picker, Live Camera (Flash + Effects) & Voice Note Recorder

const MediaManager = {
  selectedFile: null,
  _bound: false,

  init() {
    if (this._bound) return;
    this._bound = true;

    const fileInput = document.getElementById("media-file-input");
    const attachBtn = document.getElementById("attach-toggle-btn");
    const attachPopup = document.getElementById("attach-popup");
    const pickCameraBtn = document.getElementById("pick-camera-btn");
    const pickGalleryBtn = document.getElementById("pick-gallery-btn");
    const cancelMediaBtn = document.getElementById("cancel-media-btn");

    attachBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      attachPopup?.classList.toggle("hidden");
    });

    document.addEventListener("click", (e) => {
      if (!attachPopup || attachPopup.classList.contains("hidden")) return;
      if (!attachPopup.contains(e.target) && e.target !== attachBtn) {
        attachPopup.classList.add("hidden");
      }
    });

    pickCameraBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      attachPopup?.classList.add("hidden");
      LiveCameraManager.open();
    });

    pickGalleryBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      attachPopup?.classList.add("hidden");
      fileInput?.click();
    });

    fileInput?.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      this.setSelectedFile(file);
    });

    cancelMediaBtn?.addEventListener("click", () => {
      this.clearSelection();
    });

    document.getElementById("replace-media-btn")?.addEventListener("click", () => {
      fileInput?.click();
    });
    document.getElementById("rename-media-btn")?.addEventListener("click", () => {
      this.renameSelectedFile();
    });
  },

  setSelectedFile(file) {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      showToast("ফাইলটি ২০ MB-এর বেশি। ছোট ফাইল নির্বাচন করুন।", "error");
      return false;
    }
    this.selectedFile = file;
    const editTools = document.getElementById("cx-media-edit-tools");
    if (editTools) {
      editTools.dataset.rotation = "0";
      editTools.dataset.filter = "none";
    }
    const previewImage = document.getElementById("media-preview-img");
    if (previewImage) {
      previewImage.style.transform = "";
      previewImage.style.filter = "";
    }
    this.showPreview(file);
    return true;
  },

  showPreview(file) {
    const bar = document.getElementById("media-preview-bar");
    const img = document.getElementById("media-preview-img");
    const nameEl = document.getElementById("media-preview-name");
    if (!bar || !file) return;

    if (nameEl) nameEl.textContent = file.name || "attachment";
    const fileIcon = document.getElementById("media-preview-file-icon");
    const isImage = file.type?.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(file.name || "");
    fileIcon?.classList.toggle("hidden", isImage);
    if (img) {
      if (this._previewObjectUrl) URL.revokeObjectURL(this._previewObjectUrl);
      const looksLikeImage = file.type?.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(file.name || "");
      if (looksLikeImage) {
        this._previewObjectUrl = URL.createObjectURL(file);
        img.src = this._previewObjectUrl;
        img.alt = file.name || "Image preview";
        img.classList.remove("hidden");
      } else {
        img.removeAttribute("src");
        img.classList.add("hidden");
      }
    }
    bar.classList.remove("hidden");
  },

  renameSelectedFile() {
    const file = this.selectedFile;
    if (!file) return;
    const currentName = file.name || "attachment";
    const nextName = window.prompt("নতুন ফাইলের নাম লিখুন", currentName);
    if (nextName === null) return;
    const cleanName = nextName.trim().replace(/[\\\\/:*?"<>|]/g, "_").slice(0, 180);
    if (!cleanName) {
      showToast("ফাইলের নাম খালি রাখা যাবে না", "error");
      return;
    }
    try {
      this.setSelectedFile(new File([file], cleanName, {
        type: file.type || "application/octet-stream",
        lastModified: file.lastModified || Date.now()
      }));
      showToast("ফাইলের নাম পরিবর্তন হয়েছে", "success");
    } catch (err) {
      showToast("ফাইলের নাম পরিবর্তন করা যায়নি: " + (err.message || "সমস্যা"), "error");
    }
  },

  clearSelection() {
    this.selectedFile = null;
    const fileInput = document.getElementById("media-file-input");
    const bar = document.getElementById("media-preview-bar");
    const img = document.getElementById("media-preview-img");
    const nameEl = document.getElementById("media-preview-name");

    if (fileInput) fileInput.value = "";
    if (this._previewObjectUrl) {
      URL.revokeObjectURL(this._previewObjectUrl);
      this._previewObjectUrl = null;
    }
    if (img) {
      img.removeAttribute("src");
      img.style.transform = "";
      img.style.filter = "";
      img.classList.add("hidden");
    }
    if (nameEl) nameEl.textContent = "attachment";
    document.getElementById("media-preview-file-icon")?.classList.remove("hidden");
    const editTools = document.getElementById("cx-media-edit-tools");
    if (editTools) {
      editTools.dataset.rotation = "0";
      editTools.dataset.filter = "none";
    }
    bar?.classList.add("hidden");
  },

  fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  },

  async prepareAttachmentPayload(file) {
    if (!file) return null;

    if (file.size > 20 * 1024 * 1024) {
      throw new Error("ফাইলটি ২০ MB-এর বেশি। ছোট ফাইল নির্বাচন করুন।");
    }
    if (typeof storage === "undefined" || !storage) {
      throw new Error("Firebase Storage চালু নেই। Firebase Console থেকে Storage enable করুন।");
    }

    const currentUser = typeof auth !== "undefined" ? auth.currentUser : null;
    if (!currentUser?.uid) throw new Error("ফাইল পাঠানোর আগে আবার লগইন করুন।");

    const safeName = (file.name || "attachment").replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueName = `${currentUser.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}_${safeName}`;
    const contentType = file.type || "application/octet-stream";

    try {
      const ref = storage.ref(`circlex_media/${uniqueName}`);
      const snapshot = await ref.put(file, {
        contentType,
        customMetadata: { uploadedBy: currentUser.uid, originalName: safeName }
      });
      const url = await snapshot.ref.getDownloadURL();
      const mediaType = contentType.startsWith("image/")
        ? "image"
        : contentType.startsWith("audio/")
        ? "audio"
        : "file";
      return {
        mediaUrl: url,
        mediaType,
        fileName: file.name || safeName,
        contentType,
        fileSize: file.size
      };
    } catch (err) {
      const code = err?.code || "";
      const detail = code === "storage/unauthorized"
        ? "Firebase Storage Rules upload অনুমতি দিচ্ছে না। storage.rules Publish হয়েছে কি না দেখুন।"
        : code === "storage/quota-exceeded"
        ? "Firebase Storage quota শেষ হয়ে গেছে।"
        : code === "storage/canceled"
        ? "Upload বাতিল হয়েছে।"
        : code === "storage/retry-limit-exceeded"
        ? "নেটওয়ার্ক সমস্যার কারণে upload শেষ হয়নি। আবার চেষ্টা করুন।"
        : (err?.message || "অজানা Storage সমস্যা");
      throw new Error("ফাইল upload হয়নি: " + detail);
    }
  }
};

// Direct Live Camera with Flash & Color Effects
const LiveCameraManager = {
  stream: null,
  facingMode: "environment",
  flashEnabled: false,
  selectedFilter: "none",
  _bound: false,

  async open() {
    const modal = document.getElementById("live-camera-modal");
    const video = document.getElementById("camera-video");
    const canvas = document.getElementById("camera-canvas");
    if (!modal || !video) return;

    canvas?.classList.add("hidden");
    video.classList.remove("hidden");
    modal.classList.remove("hidden");
    this.bindControlsOnce();
    await this.startStream();
  },

  async startStream() {
    this.stopStream();
    const video = document.getElementById("camera-video");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("এই ব্রাউজারে সরাসরি ক্যামেরা সাপোর্ট নেই", "error");
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: this.facingMode },
        audio: false
      });
      if (video) {
        video.srcObject = this.stream;
        video.style.filter = this.selectedFilter;
      }
      await this.applyTorchIfPossible();
    } catch (err) {
      showToast("ক্যামেরা পারমিশন দাও বা HTTPS/Localhost ব্যবহার করো", "error");
    }
  },

  async applyTorchIfPossible() {
    if (!this.stream) return;
    const track = this.stream.getVideoTracks()[0];
    if (track && typeof track.getCapabilities === "function") {
      const caps = track.getCapabilities();
      if (caps.torch) {
        await track.applyConstraints({ advanced: [{ torch: this.flashEnabled }] }).catch(() => {});
      }
    }
  },

  triggerScreenFlash() {
    const overlay = document.getElementById("screen-flash-overlay");
    if (!overlay) return;
    overlay.classList.remove("hidden");
    requestAnimationFrame(() => overlay.classList.add("active"));
    setTimeout(() => {
      overlay.classList.remove("active");
      setTimeout(() => overlay.classList.add("hidden"), 150);
    }, 180);
  },

  capturePhoto() {
    const video = document.getElementById("camera-video");
    const canvas = document.getElementById("camera-canvas");
    if (!video || !canvas || !video.videoWidth) return;

    if (this.flashEnabled) {
      this.triggerScreenFlash();
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.filter = this.selectedFilter;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `circlex_cam_${Date.now()}.jpg`, { type: "image/jpeg" });
      MediaManager.selectedFile = file;
      MediaManager.showPreview(file);
      this.close();
      showToast("ছবি তোলা হয়েছে—এবার ➤ চেপে পাঠাও!", "success");
    }, "image/jpeg", 0.85);
  },

  stopStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  },

  close() {
    this.stopStream();
    document.getElementById("live-camera-modal")?.classList.add("hidden");
  },

  bindControlsOnce() {
    if (this._bound) return;
    this._bound = true;

    document.getElementById("close-live-camera-btn")?.addEventListener("click", () => this.close());

    document.getElementById("camera-switch-btn")?.addEventListener("click", async () => {
      this.facingMode = this.facingMode === "environment" ? "user" : "environment";
      await this.startStream();
    });

    document.getElementById("camera-flash-btn")?.addEventListener("click", async (e) => {
      this.flashEnabled = !this.flashEnabled;
      e.currentTarget.classList.toggle("active", this.flashEnabled);
      await this.applyTorchIfPossible();
      showToast(this.flashEnabled ? "ফ্ল্যাশ ON" : "ফ্ল্যাশ OFF", "info");
    });

    document.getElementById("camera-capture-btn")?.addEventListener("click", () => this.capturePhoto());

    document.querySelectorAll(".cam-effect-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".cam-effect-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.selectedFilter = btn.getAttribute("data-filter") || "none";
        const video = document.getElementById("camera-video");
        if (video) video.style.filter = this.selectedFilter;
      });
    });
  }
};

// Voice Note Recorder (MediaRecorder -> Audio Message)
const VoiceRecorderManager = {
  recorder: null,
  chunks: [],
  timerInterval: null,
  seconds: 0,
  _bound: false,

  init() {
    if (this._bound) return;
    this._bound = true;

    document.getElementById("voice-record-btn")?.addEventListener("click", () => this.start());
    document.getElementById("cancel-voice-btn")?.addEventListener("click", () => this.cancel());
    document.getElementById("send-voice-btn")?.addEventListener("click", () => this.finishAndSend());
  },

  async start() {
    if (!ChatManager?.currentChat) {
      showToast("আগে একটি চ্যাট ওপেন করো!", "error");
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      showToast("এই ডিভাইসে ভয়েস রেকর্ডিং সাপোর্ট নেই", "error");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.chunks = [];
      this.recorder = new MediaRecorder(stream);
      this.recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.start();

      this.seconds = 0;
      this.updateTimerLabel();
      document.getElementById("voice-recording-bar")?.classList.remove("hidden");

      this.timerInterval = setInterval(() => {
        this.seconds += 1;
        this.updateTimerLabel();
      }, 1000);
    } catch (err) {
      showToast("মাইক্রোফোন পারমিশন দাও!", "error");
    }
  },

  updateTimerLabel() {
    const mins = String(Math.floor(this.seconds / 60)).padStart(2, "0");
    const secs = String(this.seconds % 60).padStart(2, "0");
    const el = document.getElementById("voice-timer-text");
    if (el) el.textContent = `রেকর্ডিং চলছে... ${mins}:${secs}`;
  },

  stopTracks() {
    clearInterval(this.timerInterval);
    this.timerInterval = null;
    if (this.recorder && this.recorder.stream) {
      this.recorder.stream.getTracks().forEach((t) => t.stop());
    }
    document.getElementById("voice-recording-bar")?.classList.add("hidden");
  },

  cancel() {
    if (this.recorder && this.recorder.state !== "inactive") {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.chunks = [];
    this.stopTracks();
  },

  finishAndSend() {
    if (!this.recorder || this.recorder.state === "inactive") return;
    this.recorder.onstop = async () => {
      const mimeType = this.recorder?.mimeType || "audio/webm";
      const blob = new Blob(this.chunks, { type: mimeType });
      this.chunks = [];
      this.stopTracks();

      if (blob.size < 200) {
        showToast("রেকর্ডিং খুব ছোট ছিল", "info");
        return;
      }

      const reader = new FileReader();
      reader.onloadend = async () => {
        const audioDataUrl = reader.result;
        if (typeof ChatManager !== "undefined" && typeof ChatManager.sendVoiceMessage === "function") {
          await ChatManager.sendVoiceMessage(audioDataUrl, `voice_${Date.now()}.webm`);
        }
      };
      reader.readAsDataURL(blob);
    };
    this.recorder.stop();
  }
};

document.addEventListener("DOMContentLoaded", () => {
  MediaManager.init();
  VoiceRecorderManager.init();
});
