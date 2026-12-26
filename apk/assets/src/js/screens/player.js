import { state, updatePlayer, subscribe } from "../state.js";
import { Visualizer, MODE_LABELS } from "../components/visualizer.js";
import { navigate } from "../router.js";

let visualizer = null, playerEl = null;
let queue = [], queueIdx = -1;
let isRepeat = false;

const audio = new Audio();
audio.crossOrigin = "anonymous";
let audioCtx = null, analyser = null;

function initAudio() {
  if (audioCtx) { if (audioCtx.state === "suspended") audioCtx.resume(); return; }
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  const src = audioCtx.createMediaElementSource(audio);
  src.connect(analyser);
  analyser.connect(audioCtx.destination);
  if (visualizer) visualizer.setAnalyser(analyser);
}

function syncNotification(track, playing) {
  if (!track) return;
  try { window.AndroidBridge?.updateNotification?.(track.title || "RustCloud", track.artist || "", !!playing); } catch {}
}

window.onMediaAction = (cmd) => {
  if (cmd === "prev") playPrev();
  else if (cmd === "next") playNext();
  else togglePlay();
};

audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  updatePlayer({ progress: audio.currentTime / audio.duration });
});

audio.addEventListener("ended", () => {
  if (isRepeat) { audio.currentTime = 0; audio.play().catch(() => {}); }
  else playNext();
});

export function playTrack(track, list = null) {
  if (Array.isArray(list) && list.length) {
    queue = list;
    queueIdx = list.findIndex((t) => t.id === track.id);
  } else if (!queue.some((t) => t.id === track.id)) {
    queue.push(track);
    queueIdx = queue.length - 1;
  } else {
    queueIdx = queue.findIndex((t) => t.id === track.id);
  }
  initAudio();
  const rec = JSON.parse(localStorage.getItem("sc_recent") || "[]");
  localStorage.setItem("sc_recent", JSON.stringify([track, ...rec.filter(x => x.id !== track.id)].slice(0, 10)));
  audio.src = `/api/stream/${encodeURIComponent(track.id)}`;
  audio.play().catch(() => {});
  updatePlayer({ track, isPlaying: true, progress: 0 });
  syncNotification(track, true);
  openPlayer();
}

export function playNext() {
  if (!queue.length) return;
  queueIdx = (queueIdx + 1) % queue.length;
  playTrack(queue[queueIdx], queue);
}

export function playPrev() {
  if (!queue.length) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  queueIdx = (queueIdx - 1 + queue.length) % queue.length;
  playTrack(queue[queueIdx], queue);
}

export function togglePlay() {
  if (!state.player.track) return;
  initAudio();
  if (audio.paused) {
    audio.play().catch(() => {});
    updatePlayer({ isPlaying: true });
    syncNotification(state.player.track, true);
  } else {
    audio.pause();
    updatePlayer({ isPlaying: false });
    syncNotification(state.player.track, false);
  }
}

export function openPlayer() {
  updatePlayer({ isFullscreenOpen: true });
  if (!playerEl) createPlayerDOM();
  playerEl.hidden = false;
  playerEl.style.display = "flex";
  renderPlayerContent();
  if (!visualizer) {
    visualizer = new Visualizer(playerEl.querySelector("#visualizer-canvas"), state.player.visualizerMode);
    if (analyser) visualizer.setAnalyser(analyser);
  }
  visualizer.setMode(state.player.visualizerMode);
  visualizer.setPlaying(state.player.isPlaying);
  visualizer.start();
}

export function closePlayer() {
  if (visualizer) visualizer.stop();
  if (playerEl) { playerEl.hidden = true; playerEl.style.display = "none"; }
  updatePlayer({ isFullscreenOpen: false });
}

function getLikes() { return JSON.parse(localStorage.getItem("rc_likes") || "{}"); }
function getComments(id) { return JSON.parse(localStorage.getItem("rc_comments_" + id) || "[]"); }

function spawnFloatingEmoji(emoji, originEl) {
  const el = document.createElement("div");
  el.className = "rc-float-emoji";
  el.textContent = emoji;
  const r = originEl.getBoundingClientRect();
  el.style.left = (r.left + r.width / 2 + (Math.random() * 24 - 12)) + "px";
  el.style.top = (r.top - 10) + "px";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

function createPlayerDOM() {
  if (!document.getElementById("rc-sc-styles")) {
    const st = document.createElement("style");
    st.id = "rc-sc-styles";
    st.textContent = `
      @keyframes rcFloatUp { 0% { opacity:1; transform:translateY(0) scale(1); } 100% { opacity:0; transform:translateY(-220px) scale(1.7); } }
      .rc-float-emoji { position:fixed; z-index:9999; font-size:28px; pointer-events:none; animation:rcFloatUp 1.35s ease-out forwards; }
      .rc-sc-bar { display:flex; justify-content:space-between; align-items:center; width:100%; padding:10px 6px 4px; gap:8px; }
      .rc-emoji-row { display:flex; gap:6px; align-items:center; }
      .rc-emoji-btn { background:rgba(255,255,255,0.1); border:none; border-radius:20px; padding:6px 10px; font-size:16px; color:#fff; }
      .rc-act-btn { background:rgba(255,255,255,0.1); border:none; border-radius:20px; padding:7px 12px; font-size:14px; color:#fff; display:flex; align-items:center; gap:5px; }
      .rc-act-btn.active { background:rgba(255,70,110,0.35); color:#ff7a98; }
      .ctrl-btn.active { color:#c084fc !important; background:rgba(192,132,252,0.2) !important; }
      .rc-comments-modal { position:fixed; inset:0; z-index:9500; background:rgba(12,10,20,0.92); backdrop-filter:blur(16px); display:none; flex-direction:column; padding:18px; }
      .rc-comments-list { flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:10px; margin:14px 0; }
      .rc-comment-item { background:rgba(255,255,255,0.08); padding:10px 14px; border-radius:14px; }
    `;
    document.head.appendChild(st);
  }

  playerEl = document.createElement("div");
  playerEl.className = "player-screen";
  playerEl.innerHTML = `
    <div class="player-top">
      <button class="player-close" id="player-close">✕</button>
      <div style="display:flex;gap:8px;align-items:center;">
        <button class="player-mode-btn" id="player-dl-btn" title="Скачать MP3">⬇ MP3</button>
        <button class="player-mode-btn" id="player-mode-btn">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 18c3-8 6-2 9-6s4-6 7-8"/></svg>
          <span id="player-mode-label">Волны</span>
        </button>
      </div>
    </div>
    <div class="visualizer-stage" id="visualizer-stage">
      <canvas class="visualizer-canvas" id="visualizer-canvas"></canvas>
      <div class="cover-glow"></div>
      <div class="cover-wrap"><img id="player-cover" src="" alt="" /></div>
    </div>
    <div class="player-meta">
      <div class="player-title" id="player-title"></div>
      <div class="player-artist" id="player-artist"></div>
    </div>
    <div class="seek-row">
      <span class="seek-time" id="seek-current">0:00</span>
      <div class="seek-bar" id="seek-bar">
        <div class="seek-fill" id="seek-fill"></div>
        <div class="seek-knob" id="seek-knob" style="left:0%"></div>
      </div>
      <span class="seek-time" id="seek-total">0:00</span>
    </div>
    <div class="controls">
      <button class="ctrl-btn" id="ctrl-repeat" title="Повтор" style="font-size:18px;">🔁</button>
      <button class="ctrl-btn" id="ctrl-prev"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 6v12M18 6l-9 6 9 6z"/></svg></button>
      <button class="ctrl-btn ctrl-play" id="ctrl-play"></button>
      <button class="ctrl-btn" id="ctrl-next"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M17 6v12M6 6l9 6-9 6z"/></svg></button>
      <button class="ctrl-btn" id="ctrl-like" title="Лайк" style="font-size:18px;">🤍</button>
    </div>
    <div class="rc-sc-bar">
      <div class="rc-emoji-row">
        <button class="rc-emoji-btn">🔥</button>
        <button class="rc-emoji-btn">❤️</button>
        <button class="rc-emoji-btn">👏</button>
        <button class="rc-emoji-btn">🤯</button>
        <button class="rc-emoji-btn">🎵</button>
      </div>
      <button class="rc-act-btn" id="ctrl-comments">💬 <span id="comments-cnt">0</span></button>
    </div>
    <div class="rc-comments-modal" id="rc-comments-modal">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <h3 style="margin:0;">Комментарии</h3>
        <button class="player-close" id="close-comments">✕</button>
      </div>
      <div class="rc-comments-list" id="rc-comments-list"></div>
      <div style="display:flex;gap:8px;">
        <input id="rc-comment-input" placeholder="Написать комментарий..." style="flex:1;padding:12px;border-radius:14px;border:none;background:rgba(255,255,255,0.12);color:#fff;" />
        <button id="rc-comment-send" class="btn-primary" style="padding:0 16px;border-radius:14px;">➤</button>
      </div>
    </div>`;
  document.body.appendChild(playerEl);

  playerEl.querySelector("#player-close").addEventListener("click", closePlayer);
  playerEl.querySelector("#ctrl-play").addEventListener("click", togglePlay);
  playerEl.querySelector("#ctrl-prev").addEventListener("click", playPrev);
  playerEl.querySelector("#ctrl-next").addEventListener("click", playNext);

  playerEl.querySelector("#ctrl-repeat").addEventListener("click", (e) => {
    isRepeat = !isRepeat;
    e.currentTarget.classList.toggle("active", isRepeat);
  });

  playerEl.querySelector("#ctrl-like").addEventListener("click", () => {
    const t = state.player.track;
    if (!t) return;
    const likes = getLikes();
    likes[t.id] = !likes[t.id];
    localStorage.setItem("rc_likes", JSON.stringify(likes));
    updateSocialUI();
    if (likes[t.id]) spawnFloatingEmoji("❤️", playerEl.querySelector("#ctrl-like"));
  });

  playerEl.querySelectorAll(".rc-emoji-btn").forEach(btn => {
    btn.addEventListener("click", () => spawnFloatingEmoji(btn.textContent, btn));
  });

  const modal = playerEl.querySelector("#rc-comments-modal");
  playerEl.querySelector("#ctrl-comments").addEventListener("click", () => {
    renderCommentsList();
    modal.style.display = "flex";
  });
  playerEl.querySelector("#close-comments").addEventListener("click", () => { modal.style.display = "none"; });
  playerEl.querySelector("#rc-comment-send").addEventListener("click", () => {
    const t = state.player.track;
    const inp = playerEl.querySelector("#rc-comment-input");
    const text = inp.value.trim();
    if (!t || !text) return;
    const list = getComments(t.id);
    list.unshift({ text, time: fmt(audio.currentTime || 0), date: new Date().toLocaleTimeString().slice(0, 5) });
    localStorage.setItem("rc_comments_" + t.id, JSON.stringify(list));
    inp.value = "";
    renderCommentsList();
    updateSocialUI();
  });

  playerEl.querySelector("#player-dl-btn").addEventListener("click", () => {
    const t = state.player.track;
    if (!t) return;
    const a = document.createElement("a");
    a.href = `/api/download/${encodeURIComponent(t.id)}`;
    a.download = `${t.artist} - ${t.title}.mp3`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  playerEl.querySelector("#player-mode-btn").addEventListener("click", () => {
    if (!visualizer) return;
    const mode = visualizer.cycleMode();
    updatePlayer({ visualizerMode: mode });
    playerEl.querySelector("#player-mode-label").textContent = MODE_LABELS[mode];
    playerEl.querySelector("#visualizer-stage").classList.toggle("mode-circular", mode === "circular");
  });

  playerEl.querySelector("#player-artist").addEventListener("click", () => {
    const t = state.player.track;
    if (t?.artistId) { closePlayer(); navigate("artist", { artistId: t.artistId }); }
  });

  const seekBar = playerEl.querySelector("#seek-bar");
  seekBar.addEventListener("click", (e) => {
    if (!audio.duration) return;
    const r = seekBar.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    audio.currentTime = p * audio.duration;
    updatePlayer({ progress: p });
  });
}

function renderCommentsList() {
  const t = state.player.track;
  if (!t || !playerEl) return;
  const list = getComments(t.id);
  const box = playerEl.querySelector("#rc-comments-list");
  box.innerHTML = list.length
    ? list.map(c => `<div class="rc-comment-item"><div style="font-size:11px;color:#c084fc;margin-bottom:4px;">в ${c.time} • ${c.date}</div><div>${c.text.replace(/</g,"&lt;")}</div></div>`).join("")
    : `<div style="opacity:0.5;text-align:center;margin-top:40px;">Комментариев пока нет. Будь первым!</div>`;
}

function updateSocialUI() {
  const t = state.player.track;
  if (!t || !playerEl) return;
  const liked = !!getLikes()[t.id];
  playerEl.querySelector("#ctrl-like").textContent = liked ? "❤️" : "🤍";
  playerEl.querySelector("#comments-cnt").textContent = getComments(t.id).length;
}

function renderPlayerContent() {
  const p = state.player;
  if (!p.track || !playerEl) return;
  playerEl.querySelector("#player-cover").src = p.track.cover;
  playerEl.querySelector("#player-title").textContent = p.track.title;
  playerEl.querySelector("#player-artist").textContent = p.track.artist;
  playerEl.querySelector("#seek-total").textContent = fmt(p.track.duration || audio.duration || 0);
  updateSocialUI();
  updatePlayerUI();
}

function updatePlayerUI() {
  const p = state.player;
  if (!playerEl || playerEl.hidden) return;
  const pct = p.progress * 100;
  playerEl.querySelector("#seek-fill").style.width = `${pct}%`;
  playerEl.querySelector("#seek-knob").style.left = `${pct}%`;
  playerEl.querySelector("#seek-current").textContent = fmt(audio.currentTime || 0);
  if (audio.duration) playerEl.querySelector("#seek-total").textContent = fmt(audio.duration);
  playerEl.querySelector("#ctrl-play").innerHTML = p.isPlaying
    ? `<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>`
    : `<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>`;
  if (visualizer) visualizer.setPlaying(p.isPlaying);
}

function fmt(s) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`; }

subscribe((_, topic) => {
  if ((topic === "progress" || topic === "player") && playerEl && !playerEl.hidden) updatePlayerUI();
});
