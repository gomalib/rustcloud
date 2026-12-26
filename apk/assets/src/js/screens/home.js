import { playTrack } from "./player.js";
import { navigate } from "../router.js";
import { searchAll } from "../data.js";

export async function renderHome(container) {
  const recent = JSON.parse(localStorage.getItem("sc_recent") || "[]");
  container.innerHTML = `
    <div class="fade-in">
      <h1 class="screen-title">Главная</h1>
      <div class="section-label">Недавно слушали</div>
      <div id="home-recent"></div>
      <div class="section-label">Рекомендации</div>
      <div id="home-feed"><div style="color:var(--text-dim);padding:8px 4px;">Загрузка...</div></div>
    </div>`;

  const recBox = container.querySelector("#home-recent");
  if (!recent.length) {
    recBox.innerHTML = `<div style="color:var(--text-dim);padding:8px 4px;">Включи любой трек в поиске — он появится здесь</div>`;
  } else {
    renderList(recBox, recent);
  }

  const feedBox = container.querySelector("#home-feed");
  const { tracks } = await searchAll("electronic bass");
  feedBox.innerHTML = "";
  if (tracks?.length) renderList(feedBox, tracks.slice(0, 10));
  else feedBox.innerHTML = `<div style="color:var(--text-dim);padding:8px 4px;">Нет подключения к SoundCloud</div>`;
}

function renderList(box, list) {
  list.forEach((t) => {
    const el = document.createElement("div");
    el.className = "track-row glass-soft";
    el.innerHTML = `
      <img class="track-cover" src="${t.cover}" alt="" />
      <div class="track-info">
        <div class="track-title">${t.title}</div>
        <div class="track-artist link">${t.artist}</div>
      </div>
      <button class="track-play"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg></button>`;
    el.querySelector(".track-artist").addEventListener("click", (e) => {
      e.stopPropagation(); navigate("artist", { artistId: t.artistId });
    });
    el.addEventListener("click", () => playTrack(t, list));
    box.appendChild(el);
  });
}
