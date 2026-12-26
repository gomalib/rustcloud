import { renderPlugins } from "./screens/plugins.js";
import { initPlugins } from "./plugins.js";
import { renderHome } from "./screens/home.js";
import { state, subscribe, setState } from "./state.js";
import { loginSoundCloud } from "./data.js";
import { renderSearch } from "./screens/search.js";
import { renderAccount } from "./screens/account.js";
import { renderArtist } from "./screens/artist.js";
import { renderCustomizer } from "./screens/customizer.js";
import { renderMiniPlayer } from "./components/mini-player.js";
import { renderBottomNav } from "./components/bottom-nav.js";

const screenRoot = document.getElementById("screen-root");
const miniPlayerRoot = document.getElementById("mini-player-root");
const bottomNavRoot = document.getElementById("bottom-nav-root");
const customizerRoot = document.getElementById("customizer-root");

function renderAll() {
  const s = state.currentScreen;
  if (s === "customizer") {
    customizerRoot.innerHTML = "";
    const w = document.createElement("div"); customizerRoot.appendChild(w);
    renderCustomizer(w);
    renderScreen(state._prevScreen || "search");
  } else {
    customizerRoot.innerHTML = "";
    renderScreen(s);
  }
  renderMiniPlayer(miniPlayerRoot);
  renderBottomNav(bottomNavRoot);
  applyBg();
}

function renderScreen(s) {
  screenRoot.innerHTML = "";
  const c = document.createElement("div"); screenRoot.appendChild(c);
  if (s === "account") renderAccount(c);
  else if (s === "artist") renderArtist(c);
  else if (s === "search") renderSearch(c);
  else if (s === "plugins") renderPlugins(c);
  else renderHome(c);
}

function applyBg() {
  const bg = state.background;
  const layer = document.getElementById("bg-layer");
  const dim = document.getElementById("bg-dim");
  if (bg.type === "photo" && bg.photoUrl) {
    layer.classList.add("is-photo");
    layer.style.backgroundImage = `url("${bg.photoUrl}")`;
    layer.style.transform = `scale(${bg.zoom})`;
    layer.style.filter = `blur(${bg.blur}px)`;
    dim.style.opacity = bg.dim;
  } else {
    layer.classList.remove("is-photo");
    layer.style.backgroundImage = ""; layer.style.transform = ""; layer.style.filter = "";
    dim.style.opacity = bg.dim;
  }
}

subscribe((_, topic) => {
  if (topic === "progress") {
    const f = miniPlayerRoot.querySelector(".mini-progress-fill");
    if (f) f.style.width = `${Math.round(state.player.progress * 100)}%`;
    return;
  }
  if (topic === "player") { renderMiniPlayer(miniPlayerRoot); return; }
  if (topic === "background") { applyBg(); return; }
  if (topic === "screen" || topic === "all") renderAll();
});

// Автологин если токен уже сохранён
const savedToken = localStorage.getItem("sc_oauth");
if (savedToken) loginSoundCloud(savedToken).then((acc) => { if (acc.loggedIn) setState({ account: acc }); });

renderAll();

try { initPlugins(); } catch (e) { console.error("[RustCloud] initPlugins failed:", e); }
