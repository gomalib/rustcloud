import { state, addHistory, removeHistory, clearHistory } from "../state.js";
import { searchAll } from "../data.js";
import { playTrack } from "./player.js";
import { navigate } from "../router.js";

let rootEl, resultsEl, historyEl, inputEl, timer;

export function renderSearch(container) {
  rootEl = container;
  rootEl.innerHTML = `
    <div class="fade-in">
      <h1 class="screen-title">Поиск</h1>
      <div class="search-bar glass">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="search-input" type="text" placeholder="Треки, исполнители..." autocomplete="off" />
        <button class="search-clear" id="search-clear" hidden>✕</button>
      </div>
      <div id="search-history"></div>
      <div id="search-results"></div>
    </div>`;

  inputEl = rootEl.querySelector("#search-input");
  historyEl = rootEl.querySelector("#search-history");
  resultsEl = rootEl.querySelector("#search-results");

  inputEl.value = state.searchQuery || "";
  inputEl.addEventListener("input", onInput);
  rootEl.querySelector("#search-clear").addEventListener("click", () => {
    inputEl.value = ""; state.searchQuery = ""; onInput(); inputEl.focus();
  });

  renderHistory();
  if (state.searchQuery) {
    rootEl.querySelector("#search-clear").hidden = false;
    historyEl.hidden = true;
    doSearch(state.searchQuery);
  }
}

function onInput() {
  const q = inputEl.value.trim();
  state.searchQuery = q;
  rootEl.querySelector("#search-clear").hidden = !q;
  clearTimeout(timer);
  if (!q) { resultsEl.innerHTML = ""; historyEl.hidden = false; renderHistory(); return; }
  historyEl.hidden = true;
  timer = setTimeout(() => doSearch(q), 350);
}

async function doSearch(query) {
  resultsEl.innerHTML = `<div class="section-label">Ищем "${esc(query)}"...</div>`;
  const { tracks, artists } = await searchAll(query);
  resultsEl.innerHTML = "";

  if (artists?.length) {
    const lblA = document.createElement("div"); lblA.className = "section-label"; lblA.textContent = "Исполнители"; resultsEl.appendChild(lblA);
    artists.forEach((a) => {
      const el = document.createElement("div");
      el.className = "track-row";
      el.innerHTML = `
        <img class="track-cover" style="border-radius:50%" src="${a.avatar}" alt="" />
        <div class="track-info">
          <div class="track-title">${esc(a.name)}</div>
          <div class="track-artist">${a.followers.toLocaleString()} подписчиков</div>
        </div>`;
      el.addEventListener("click", () => { addHistory(query); navigate("artist", { artistId: a.id }); });
      resultsEl.appendChild(el);
    });
  }

  if (tracks?.length) {
    const lblT = document.createElement("div"); lblT.className = "section-label"; lblT.textContent = "Треки"; resultsEl.appendChild(lblT);
    tracks.forEach((t) => {
      const el = document.createElement("div");
      el.className = "track-row glass-soft";
      el.innerHTML = `
        <img class="track-cover" src="${t.cover}" alt="" />
        <div class="track-info">
          <div class="track-title">${esc(t.title)}</div>
          <div class="track-artist link">${esc(t.artist)}</div>
        </div>
        <button class="track-play"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg></button>`;
      el.querySelector(".track-artist").addEventListener("click", (e) => {
        e.stopPropagation(); addHistory(query); navigate("artist", { artistId: t.artistId });
      });
      el.addEventListener("click", () => { addHistory(query); playTrack(t, tracks); });
      resultsEl.appendChild(el);
    });
  } else if (!artists?.length) {
    resultsEl.innerHTML = `<div style="color:var(--text-dim);padding:12px;">Ничего не найдено</div>`;
  }
}

function renderHistory() {
  if (!state.searchHistory.length) {
    historyEl.innerHTML = `<div style="color:var(--text-dim);padding:8px 4px;">История поиска пуста</div>`;
    return;
  }
  historyEl.innerHTML = `
    <div class="history-head">
      <div class="section-label" style="margin:0">История поиска</div>
      <button class="history-clear" id="clear-all">Очистить всё</button>
    </div>`;
  state.searchHistory.forEach((q) => {
    const el = document.createElement("div");
    el.className = "history-item glass-soft";
    el.innerHTML = `
      <span class="hist-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span>
      <span class="hist-text">${esc(q)}</span>
      <button class="hist-del">✕</button>`;
    el.addEventListener("click", () => { inputEl.value = q; onInput(); });
    el.querySelector(".hist-del").addEventListener("click", (e) => { e.stopPropagation(); removeHistory(q); renderHistory(); });
    historyEl.appendChild(el);
  });
  historyEl.querySelector("#clear-all").addEventListener("click", () => { clearHistory(); renderHistory(); });
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
