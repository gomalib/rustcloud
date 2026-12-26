import { state } from "../state.js";
import { fetchArtist } from "../data.js";
import { playTrack } from "./player.js";
import { navigate } from "../router.js";

const TABS = [
  ["tracks", "Треки"],
  ["reposts", "Репосты"],
  ["likes", "Лайки"],
  ["albums", "Альбомы"],
  ["playlists", "Плейлисты"],
  ["followers", "Подписчики"],
  ["followings", "Подписки"],
];

export async function renderArtist(container) {
  container.innerHTML = `<div class="fade-in" style="padding:20px;color:var(--text-muted);">Загрузка профиля...</div>`;
  const artist = await fetchArtist(state.currentArtistId);
  if (!artist) { container.innerHTML = `<div class="fade-in">Исполнитель не найден</div>`; return; }

  container.innerHTML = `
    <div class="fade-in">
      <div class="artist-banner"><img src="${artist.banner}" alt="" /></div>
      <div class="artist-head">
        <img class="artist-avatar" src="${artist.avatar}" alt="" />
        <div>
          <div class="artist-name">${artist.name}</div>
          <div class="artist-followers">${artist.followers.toLocaleString()} подписчиков</div>
        </div>
      </div>
      <div class="artist-actions"><button class="btn-primary follow-btn" id="follow-btn">Подписаться</button></div>
      <div class="tabs glass-soft" id="artist-tabs" style="overflow-x:auto;justify-content:flex-start;">
        ${TABS.map(([k, lbl], i) => `<button class="tab ${i === 0 ? "active" : ""}" data-tab="${k}" style="flex:0 0 auto;padding:10px 14px;white-space:nowrap;">${lbl}</button>`).join("")}
      </div>
      <div id="artist-tab-box"></div>
    </div>`;

  const fBtn = container.querySelector("#follow-btn");
  fBtn.addEventListener("click", () => {
    artist.following = !artist.following;
    fBtn.classList.toggle("following", artist.following);
    fBtn.textContent = artist.following ? "Вы подписаны" : "Подписаться";
  });

  const box = container.querySelector("#artist-tab-box");
  const cache = { tracks: artist.tracks || [] };

  async function loadTab(tab) {
    box.innerHTML = `<div style="color:var(--text-dim);padding:14px 4px;">Загрузка...</div>`;
    let items = cache[tab];
    if (!items) {
      const res = await fetch(`/api/artist/${encodeURIComponent(artist.id)}/${tab}`);
      items = res.ok ? (await res.json()).items || [] : [];
      cache[tab] = items;
    }
    if (!items.length) {
      box.innerHTML = `<div style="color:var(--text-dim);padding:14px 4px;">Пусто</div>`;
      return;
    }
    box.innerHTML = "";
    items.forEach((it) => {
      const el = document.createElement("div");
      el.className = "track-row glass-soft";
      if (tab === "followers" || tab === "followings") {
        el.innerHTML = `<img class="track-cover" style="border-radius:50%" src="${it.avatar}" alt="" /><div class="track-info"><div class="track-title">${it.name}</div><div class="track-artist">${it.followers.toLocaleString()} подписчиков</div></div>`;
        el.addEventListener("click", () => navigate("artist", { artistId: it.id }));
      } else if (tab === "albums" || tab === "playlists") {
        el.innerHTML = `<img class="track-cover" src="${it.cover}" alt="" /><div class="track-info"><div class="track-title">${it.title}</div><div class="track-artist">${it.count || 0} треков</div></div>`;
      } else {
        el.innerHTML = `<img class="track-cover" src="${it.cover}" alt="" /><div class="track-info"><div class="track-title">${it.title}</div><div class="track-artist link">${it.artist}</div></div><button class="track-play"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg></button>`;
        el.querySelector(".track-artist").addEventListener("click", (e) => { e.stopPropagation(); navigate("artist", { artistId: it.artistId }); });
        el.addEventListener("click", () => playTrack(it, items));
      }
      box.appendChild(el);
    });
  }

  container.querySelectorAll("#artist-tabs .tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll("#artist-tabs .tab").forEach((b) => b.classList.toggle("active", b === btn));
      loadTab(btn.dataset.tab);
    });
  });

  loadTab("tracks");
}
