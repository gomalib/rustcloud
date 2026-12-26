const listeners = new Set();

export const state = {
  currentScreen: "home",
  _prevScreen: "home",
  currentArtistId: null,
  searchQuery: "",
  searchHistory: JSON.parse(localStorage.getItem("sc_history") || "null") || [],
  account: {
    loggedIn: false, name: "Guest", avatar: "https://picsum.photos/seed/guest/200",
    followers: 0, following: 0, likes: [], playlists: [], history: [],
  },
  player: {
    track: null, isPlaying: false, progress: 0,
    visualizerMode: "wave", isFullscreenOpen: false,
  },
  background: {
    type: "gradient", photoUrl: null, dim: 0.35, blur: 0, zoom: 1, offsetX: 50, offsetY: 50,
  },
};

const savedBg = localStorage.getItem("sc_background");
if (savedBg) { try { state.background = { ...state.background, ...JSON.parse(savedBg) }; } catch (e) {} }

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function notify(topic = "all") { listeners.forEach((fn) => fn(state, topic)); }

export function setState(patch) {
  if (patch.currentScreen === "customizer" && state.currentScreen !== "customizer") {
    state._prevScreen = state.currentScreen;
  }
  Object.assign(state, patch);
  notify("screen");
}

export function updatePlayer(patch) {
  const isOnlyProgress = Object.keys(patch).length === 1 && "progress" in patch;
  Object.assign(state.player, patch);
  notify(isOnlyProgress ? "progress" : "player");
}

export function updateBackground(patch) {
  Object.assign(state.background, patch);
  localStorage.setItem("sc_background", JSON.stringify(state.background));
  notify("background");
}

export function addHistory(query) {
  const q = query.trim();
  if (!q) return;
  state.searchHistory = [q, ...state.searchHistory.filter((h) => h !== q)].slice(0, 12);
  localStorage.setItem("sc_history", JSON.stringify(state.searchHistory));
  notify("history");
}

export function removeHistory(query) {
  state.searchHistory = state.searchHistory.filter((h) => h !== query);
  localStorage.setItem("sc_history", JSON.stringify(state.searchHistory));
  notify("history");
}

export function clearHistory() {
  state.searchHistory = [];
  localStorage.setItem("sc_history", "[]");
  notify("history");
}
