import { state } from "./state.js";

const BUILTIN = [
  {
    id: "builtin_browser",
    name: "Встроенный браузер (TG / Web)",
    desc: "Плавающая кнопка для открытия Telegram Web или любого сайта поверх музыки",
    enabled: false,
    code: `
      const btn = document.createElement("button");
      btn.id = "rc-browser-fab";
      btn.textContent = "🌐";
      btn.style.cssText = "position:fixed;right:16px;bottom:160px;z-index:999;width:48px;height:48px;border-radius:50%;border:1px solid rgba(255,255,255,0.25);background:rgba(139,92,246,0.85);color:#fff;font-size:20px;box-shadow:0 4px 16px rgba(0,0,0,0.4);";
      btn.onclick = () => {
        const url = prompt("Куда зайти?", "https://web.telegram.org");
        if (!url) return;
        if (window.AndroidBridge && window.AndroidBridge.openBrowser) window.AndroidBridge.openBrowser(url);
        else window.open(url, "_blank");
      };
      document.body.appendChild(btn);
      return () => btn.remove();
    `
  },
  {
    id: "builtin_dancer",
    name: "Танцующий виджет",
    desc: "Анимированный персонаж поверх экрана (можно таскать пальцем, двойной тап — сменить GIF)",
    enabled: false,
    code: `
      const img = document.createElement("img");
      img.id = "rc-dancer-widget";
      img.src = localStorage.getItem("rc_dancer_gif") || "https://media.tenor.com/2roX3uxz_68AAAAi/anime-dance.gif";
      img.style.cssText = "position:fixed;left:16px;bottom:160px;z-index:998;width:96px;height:96px;object-fit:contain;touch-action:none;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.5));";
      let ox = 0, oy = 0, drag = false;
      img.ontouchstart = (e) => { drag = true; const t = e.touches[0]; ox = t.clientX - img.offsetLeft; oy = t.clientY - img.offsetTop; };
      img.ontouchmove = (e) => { if (!drag) return; const t = e.touches[0]; img.style.left = (t.clientX - ox) + "px"; img.style.top = (t.clientY - oy) + "px"; img.style.bottom = "auto"; };
      img.ontouchend = () => { drag = false; };
      img.ondblclick = () => {
        const u = prompt("Вставь ссылку на GIF:", img.src);
        if (u) { img.src = u; localStorage.setItem("rc_dancer_gif", u); }
      };
      document.body.appendChild(img);
      return () => img.remove();
    `
  }
];

const cleanups = new Map();

export function getPlugins() {
  const saved = JSON.parse(localStorage.getItem("rc_plugins") || "null");
  if (!saved) {
    localStorage.setItem("rc_plugins", JSON.stringify(BUILTIN));
    return BUILTIN;
  }
  return saved;
}

export function savePlugins(list) {
  localStorage.setItem("rc_plugins", JSON.stringify(list));
}

export function togglePlugin(id) {
  const list = getPlugins();
  const p = list.find((x) => x.id === id);
  if (!p) return;
  p.enabled = !p.enabled;
  savePlugins(list);
  applyPlugin(p);
}

export function addCustomPlugin(name, code) {
  const list = getPlugins();
  const p = { id: "custom_" + Date.now(), name, desc: "Пользовательский JS-плагин", enabled: true, code };
  list.push(p);
  savePlugins(list);
  applyPlugin(p);
}

export function removePlugin(id) {
  stopPlugin(id);
  savePlugins(getPlugins().filter((x) => x.id !== id));
}

function stopPlugin(id) {
  const fn = cleanups.get(id);
  if (typeof fn === "function") { try { fn(); } catch {} }
  cleanups.delete(id);
}

function applyPlugin(p) {
  stopPlugin(p.id);
  if (!p.enabled) return;
  try {
    const fn = new Function("RustCloud", p.code);
    const cleanup = fn(window.RustCloud);
    if (typeof cleanup === "function") cleanups.set(p.id, cleanup);
  } catch (e) {
    console.error("Plugin error:", p.name, e);
  }
}

export function initPlugins() {
  window.RustCloud = {
    getState: () => state,
    openBrowser: (url) => window.AndroidBridge?.openBrowser?.(url),
  };
  getPlugins().forEach((p) => { if (p.enabled) applyPlugin(p); });
}
