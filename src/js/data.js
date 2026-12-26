export const defaultAccount = {
  loggedIn: false, name: "Guest", avatar: "https://picsum.photos/seed/guest/200",
  followers: 0, following: 0, likes: [], playlists: [], history: [],
};

export async function searchAll(query) {
  const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) return { tracks: [], artists: [] };
  return await res.json();
}

export async function fetchArtist(id) {
  const res = await fetch(`/api/artist/${encodeURIComponent(id)}`);
  if (!res.ok) return null;
  return await res.json();
}

export async function loginSoundCloud(savedToken = null) {
  let token = savedToken;
  if (!token) {
    if (window.AndroidBridge) {
      token = await new Promise((resolve) => {
        window.onScLogin = (t) => resolve(t || null);
        window.AndroidBridge.openLogin();
      });
    } else {
      token = prompt("Вставь OAuth-токен SoundCloud:");
    }
  }
  if (!token) return defaultAccount;
  const res = await fetch(`/api/me?token=${encodeURIComponent(token.trim())}`);
  if (!res.ok) {
    if (!savedToken) alert("Не удалось войти, попробуй ещё раз");
    return defaultAccount;
  }
  localStorage.setItem("sc_oauth", token.trim());
  return await res.json();
}

export async function logoutSoundCloud() {
  localStorage.removeItem("sc_oauth");
  return defaultAccount;
}
