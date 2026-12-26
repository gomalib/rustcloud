import { getPlugins, togglePlugin, addCustomPlugin, removePlugin } from "../plugins.js";

export function renderPlugins(container) {
  const list = getPlugins();
  container.innerHTML = `
    <div class="fade-in" style="padding: 16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <h2 style="margin:0;">Плагины</h2>
        <button class="btn-primary" id="add-plugin-btn" style="padding:8px 14px;font-size:13px;">+ .js файл</button>
        <input type="file" id="plugin-file-input" accept=".js,text/javascript,text/plain" style="display:none;" />
      </div>
      <div id="plugins-list" style="display:flex;flex-direction:column;gap:10px;">
        ${list.map(p => `
          <div class="glass-soft" style="padding:14px;border-radius:16px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
            <div style="flex:1;min-width:0;">
              <div style="font-weight:600;font-size:15px;">${p.name}</div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">${p.desc}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              ${p.id.startsWith("custom_") ? `<button class="del-pl" data-id="${p.id}" style="background:rgba(255,80,80,0.2);color:#ff8a8a;border:none;border-radius:10px;padding:6px 10px;">✕</button>` : ""}
              <button class="tog-pl ${p.enabled ? "btn-primary" : ""}" data-id="${p.id}" style="padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,0.15);background:${p.enabled ? "" : "rgba(255,255,255,0.08)"};color:#fff;font-size:12px;">
                ${p.enabled ? "Вкл" : "Выкл"}
              </button>
            </div>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  container.querySelectorAll(".tog-pl").forEach(btn => {
    btn.addEventListener("click", () => {
      togglePlugin(btn.dataset.id);
      renderPlugins(container);
    });
  });

  container.querySelectorAll(".del-pl").forEach(btn => {
    btn.addEventListener("click", () => {
      removePlugin(btn.dataset.id);
      renderPlugins(container);
    });
  });

  const inp = container.querySelector("#plugin-file-input");
  container.querySelector("#add-plugin-btn").addEventListener("click", () => inp.click());
  inp.addEventListener("change", () => {
    const file = inp.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      addCustomPlugin(file.name.replace(/\.js$/i, ""), reader.result);
      renderPlugins(container);
    };
    reader.readAsText(file);
  });
}
