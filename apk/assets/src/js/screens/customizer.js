import { state, updateBackground } from "../state.js";
import { navigate } from "../router.js";

export function renderCustomizer(container) {
  const bg = state.background;
  container.innerHTML = `
    <div class="customizer-overlay" id="customizer-overlay">
      <div class="customizer-sheet glass">
        <div class="sheet-handle"></div>
        <div class="customizer-title">Настройка фона</div>
        <div class="bg-preview" id="bg-preview">
          ${bg.type === "photo" ? `<img id="preview-img" src="${bg.photoUrl}" alt="" />` : ""}
          <div class="preview-dim" id="preview-dim"></div>
          <div class="preview-hint">Предпросмотр</div>
        </div>
        <div style="display:flex;gap:10px;margin-bottom:16px;">
          <label class="btn-ghost" style="flex:1;cursor:pointer;">Выбрать фото<input type="file" id="file-input" accept="image/*" hidden /></label>
          <button class="btn-ghost" id="reset-bg" style="flex:1;">Сбросить градиент</button>
        </div>
        <div class="slider-row"><label>Затемнение</label><input type="range" id="sl-dim" min="0" max="100" value="${Math.round(bg.dim*100)}" /><span class="val" id="val-dim">${Math.round(bg.dim*100)}%</span></div>
        <div class="slider-row"><label>Блюр</label><input type="range" id="sl-blur" min="0" max="24" value="${bg.blur}" /><span class="val" id="val-blur">${bg.blur}px</span></div>
        <div class="slider-row"><label>Масштаб</label><input type="range" id="sl-zoom" min="100" max="200" value="${Math.round(bg.zoom*100)}" /><span class="val" id="val-zoom">${Math.round(bg.zoom*100)}%</span></div>
        <div class="customizer-actions">
          <button class="btn-ghost" id="customizer-cancel">Закрыть</button>
          <button class="btn-primary" id="customizer-apply">Применить</button>
        </div>
      </div>
    </div>`;

  const close = () => { container.innerHTML = ""; navigate(state._prevScreen || "search"); };
  container.querySelector("#customizer-overlay").addEventListener("click", (e) => { if (e.target.id === "customizer-overlay") close(); });
  container.querySelector("#customizer-cancel").addEventListener("click", close);
  container.querySelector("#customizer-apply").addEventListener("click", close);

  container.querySelector("#file-input").addEventListener("change", (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { updateBackground({ type: "photo", photoUrl: r.result }); renderCustomizer(container); };
    r.readAsDataURL(f);
  });
  container.querySelector("#reset-bg").addEventListener("click", () => {
    updateBackground({ type: "gradient", photoUrl: null, dim: 0.35, blur: 0, zoom: 1 });
    renderCustomizer(container);
  });

  const upd = () => {
    const img = container.querySelector("#preview-img");
    const dim = container.querySelector("#preview-dim");
    if (img) { img.style.filter = `blur(${state.background.blur}px)`; img.style.transform = `scale(${state.background.zoom})`; }
    if (dim) dim.style.opacity = state.background.dim;
  };
  container.querySelector("#sl-dim").addEventListener("input", (e) => { container.querySelector("#val-dim").textContent = `${e.target.value}%`; updateBackground({ dim: e.target.value / 100 }); upd(); });
  container.querySelector("#sl-blur").addEventListener("input", (e) => { container.querySelector("#val-blur").textContent = `${e.target.value}px`; updateBackground({ blur: Number(e.target.value) }); upd(); });
  container.querySelector("#sl-zoom").addEventListener("input", (e) => { container.querySelector("#val-zoom").textContent = `${e.target.value}%`; updateBackground({ zoom: e.target.value / 100 }); upd(); });
  upd();
}
