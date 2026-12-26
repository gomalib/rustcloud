import { state } from "../state.js";
import { togglePlay, openPlayer } from "../screens/player.js";

export function renderMiniPlayer(container) {
  const p = state.player;
  if (!p.track) { container.innerHTML = ""; return; }
  const progress = Math.round(p.progress * 100);
  container.innerHTML = `
    <div class="mini-player glass" id="mini-player">
      <img class="mini-cover" src="${p.track.cover}" alt="" />
      <div class="mini-info" id="mini-open">
        <div class="mini-title">${p.track.title}</div>
        <div class="mini-artist">${p.track.artist}</div>
      </div>
      <button class="mini-btn" id="mini-play">
        ${p.isPlaying
          ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>`
          : `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>`}
      </button>
      <div class="mini-progress"><div class="mini-progress-fill" style="width:${progress}%"></div></div>
    </div>`;
  container.querySelector("#mini-play").addEventListener("click", (e) => { e.stopPropagation(); togglePlay(); });
  container.querySelector("#mini-open").addEventListener("click", () => openPlayer());
}
