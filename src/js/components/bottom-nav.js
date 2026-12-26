import { navigate } from "../router.js";
import { state } from "../state.js";

const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`,
  account: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.5-6 8-6s8 2 8 6"/></svg>`,
  palette: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2" fill="currentColor"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor"/><circle cx="16" cy="10" r="1.2" fill="currentColor"/><path d="M12 21a3 3 0 0 1 0-6c1.6 0 2.5-1 2.5-2.2"/></svg>`,
};

export function renderBottomNav(container) {
  const s = state.currentScreen;
  container.innerHTML = `
    <nav class="bottom-nav glass">
      <button class="nav-item ${s === "home" ? "active" : ""}" data-nav="home">${ICONS.home}<span>Главная</span></button>
      <button class="nav-item ${s === "search" ? "active" : ""}" data-nav="search">${ICONS.search}<span>Поиск</span></button>
      <button class="nav-item ${s === "account" || s === "artist" ? "active" : ""}" data-nav="account">${ICONS.account}<span>Аккаунт</span></button>
      <button class="nav-item ${s === "customizer" ? "active" : ""}" data-nav="customizer">${ICONS.palette}<span>Фон</span></button>
        <button class="nav-item ${s === "plugins" ? "active" : ""}" data-nav="plugins"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg><span>Плагины</span></button>
  </nav>`;
  container.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.nav));
  });
}
