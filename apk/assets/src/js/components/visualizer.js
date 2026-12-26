export const MODES = ["wave", "bars", "circular"];
export const MODE_LABELS = { wave: "Волны", bars: "Спектр", circular: "Круг" };

export class Visualizer {
  constructor(canvas, mode = "wave") {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.mode = mode;
    this.running = false;
    this.isPlaying = false;
    this.analyser = null;
    this.freqData = null;
    this._raf = null;
    this._t = 0;

    this._resize = this._resize.bind(this);
    this._loop = this._loop.bind(this);
    window.addEventListener("resize", this._resize);
    this._resize();
  }

  setAnalyser(analyser) {
    this.analyser = analyser;
    this.freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
  }

  _resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setMode(mode) { if (MODES.includes(mode)) this.mode = mode; }
  cycleMode() {
    this.setMode(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
    return this.mode;
  }
  setPlaying(p) { this.isPlaying = p; }
  start() { if (!this.running) { this.running = true; this._resize(); this._loop(); } }
  stop() { this.running = false; if (this._raf) cancelAnimationFrame(this._raf); }

  _getAmp(i, count) {
    if (this.analyser && this.freqData && this.isPlaying) {
      const idx = Math.floor((i / count) * (this.freqData.length * 0.7));
      return Math.max(0.06, this.freqData[idx] / 255);
    }
    const p = this.isPlaying ? 0.6 : 0.12;
    return (0.5 + 0.5 * Math.sin(this._t * 1.5 + i * 0.35)) * p;
  }

  _loop() {
    if (!this.running) return;
    this._t += 0.016;
    if (this.analyser && this.freqData && this.isPlaying) {
      this.analyser.getByteFrequencyData(this.freqData);
    }
    const ctx = this.ctx;
    const { width: w, height: h } = this.canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, w, h);

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#c9b6ff");
    grad.addColorStop(0.5, "#8b5cf6");
    grad.addColorStop(1, "#e8dcff");
    ctx.strokeStyle = grad;
    ctx.fillStyle = grad;

    if (this.mode === "wave") this._drawWave(ctx, w, h);
    else if (this.mode === "bars") this._drawBars(ctx, w, h);
    else this._drawCircular(ctx, w, h);

    this._raf = requestAnimationFrame(this._loop);
  }

  _drawWave(ctx, w, h) {
    const mid = h / 2, amp = h * 0.28, steps = 72;
    ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let layer = 0; layer < 2; layer++) {
      ctx.globalAlpha = layer === 0 ? 1 : 0.35;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * w;
        const a = this._getAmp(i, steps);
        const y = mid + Math.sin(this._t * 2.2 + i * 0.3 + layer * 1.2) * a * amp * (layer === 0 ? 1 : 0.7);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  _drawBars(ctx, w, h) {
    const count = 40, gap = 4, bw = (w - gap * (count - 1)) / count, baseY = h * 0.88;
    for (let i = 0; i < count; i++) {
      const bh = Math.max(4, this._getAmp(i, count) * h * 0.65);
      const x = i * (bw + gap), r = Math.min(bw / 2, 6, bh / 2);
      ctx.beginPath();
      ctx.roundRect(x, baseY - bh, bw, bh, r);
      ctx.fill();
    }
  }

  _drawCircular(ctx, w, h) {
    const cx = w / 2, cy = h / 2, baseR = Math.min(w, h) * 0.28, count = 64;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const len = 6 + this._getAmp(i, count) * baseR * 0.95;
      ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * baseR, cy + Math.sin(ang) * baseR);
      ctx.lineTo(cx + Math.cos(ang) * (baseR + len), cy + Math.sin(ang) * (baseR + len));
      ctx.stroke();
    }
  }
}
