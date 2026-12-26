import { state, setState } from "../state.js";
import { loginSoundCloud, logoutSoundCloud } from "../data.js";
import { playTrack } from "./player.js";
import { navigate } from "../router.js";

export function renderAccount(container) {
  const acc = state.account;
  if (!acc.loggedIn) {
    container.innerHTML = `
      <div class="fade-in">
        <h1 class="screen-title">Аккаунт</h1>
        <div class="glass" style="padding:28px 22px;text-align:center;">
          <div style="width:70px;height:70px;margin:0 auto 16px;border-radius:50%;background:rgba(183,156,245,0.25);display:grid;place-items:center;">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--lavender)" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.5-6 8-6s8 2 8 6"/></svg>
          </div>
          <div style="font-size:17px;font-weight:700;margin-bottom:6px;">Войдите в SoundCloud</div>
          <div style="font-size:13px;color:var(--text-muted);margin-bottom:20px;">Лайки и плейлисты синхронизируются с вашим аккаунтом</div>
          <button class="btn-primary" id="login-btn" style="width:100%;">Войти через SoundCloud</button>
        </div>
      </div>`;
    container.querySelector("#login-btn").addEventListener("click", async () => {
      setState({ account: await loginSoundCloud() });
    });
    return;
  }

  let activeTab = "likes";
  container.innerHTML = `
    <div class="fade-in">
      <h1 class="screen-title">Аккаунт</h1>
      <div class="account-hero glass">
        <img class="avatar-lg" src="${acc.avatar}" alt="" />
        <div style="flex:1;">
          <div class="account-name">${acc.name}</div>
          <div class="account-stats">
            <div class="stat"><span class="stat-num">${acc.followers}</span><span class="stat-lbl">Подписчики</span></div>
            <div class="stat"><span class="stat-num">${acc.following}</span><span class="stat-lbl">Подписки</span></div>
          </div>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;margin-top:10px;">
        <button class="btn-ghost" id="logout-btn" style="font-size:12px;padding:9px 16px;">Выйти</button>
      </div>
      <div class="tabs glass-soft">
        <button class="tab active" data-tab="likes">Лайки</button>
        <button class="tab" data-tab="playlists">Плейлисты</button>
        <button class="tab" data-tab="history">История</button>
      </div>
      <div id="account-tab-content"></div>
    </div>`;

  function drawTab() {
    const box = container.querySelector("#account-tab-content");
    const items = activeTab === "likes" ? acc.likes : activeTab === "playlists" ? acc.playlists : acc.history;
    if (!items?.length) { box.innerHTML = `<div style="color:var(--text-dim);padding:16px 4px;">Пока пусто</div>`; return; }
    box.innerHTML = "";
    items.forEach((it) => {
      const el = document.createElement("div");
      el.className = "track-row glass-soft";
      if (activeTab === "playlists") {
        el.innerHTML = `<img class="track-cover" src="${it.cover}" alt="" /><div class="track-info"><div class="track-title">${it.title}</div><div class="track-artist">Плейлист</div></div>`;
      } else {
        el.innerHTML = `<img class="track-cover" src="${it.cover}" alt="" /><div class="track-info"><div class="track-title">${it.title}</div><div class="track-artist link">${it.artist}</div></div><button class="track-play"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg></button>`;
        el.querySelector(".track-artist").addEventListener("click", (e) => { e.stopPropagation(); navigate("artist", { artistId: it.artistId }); });
        el.addEventListener("click", () => playTrack(it, items));
      }
      box.appendChild(el);
    });
  }
  drawTab();
  container.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
    activeTab = t.dataset.tab;
    container.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
    drawTab();
  }));
  container.querySelector("#logout-btn").addEventListener("click", async () => setState({ account: await logoutSoundCloud() }));
}
