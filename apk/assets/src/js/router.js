import { setState } from "./state.js";

export function navigate(screen, opts = {}) {
  if (screen === "artist" && opts.artistId) {
    setState({ currentScreen: "artist", currentArtistId: opts.artistId });
  } else {
    setState({ currentScreen: screen });
  }
  const root = document.getElementById("screen-root");
  if (root) root.scrollTop = 0;
}
