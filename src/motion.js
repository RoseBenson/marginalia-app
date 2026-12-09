// Motion that adds delight without getting in the way. Everything here is decoration (hidden from screen readers), is skipped for
// people who ask their device for reduced motion, and the ambient falling leaves can be switched off at any time.
const KEY = "marginalia.motion";
export const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export function leavesOn() {
  try { const v = localStorage.getItem(KEY); if (v) return v === "on"; } catch { /* storage blocked: fall through to the default */ }
  return !reduced();
}
export function setLeaves(on) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* ignore */ }
  document.documentElement.dataset.leaves = on ? "on" : "off";
}
export function initLeaves() {
  const box = document.getElementById("leaves");
  if (box) for (let i = 0; i < 16; i++) {
    const s = document.createElement("span");
    s.className = "leaf l" + (i % 5);
    s.style.cssText = `--x:${(i * 61) % 100}vw;--d:${-(i * 2.3).toFixed(1)}s;--t:${14 + (i % 6) * 2.5}s;--s:${(0.7 + (i % 4) * 0.25).toFixed(2)};--w:${20 + (i % 5) * 9}px`;
    box.append(s);
  }
  document.documentElement.dataset.leaves = leavesOn() ? "on" : "off";
}
// a short shower of leaves from the middle of an element, for celebrations
export function burst(el) {
  if (!el || reduced()) return;
  const r = el.getBoundingClientRect();
  const cx = Math.min(Math.max(r.left + r.width / 2, 40), window.innerWidth - 40), cy = Math.min(Math.max(r.top + Math.min(r.height, 220) / 2, 60), window.innerHeight - 60);
  for (let i = 0; i < 22; i++) {
    const a = (Math.PI * 2 * i) / 22 + (i % 3) * 0.2, dist = 90 + ((i * 37) % 120);
    const s = document.createElement("span");
    s.className = "burst l" + (i % 5);
    s.setAttribute("aria-hidden", "true");
    s.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.round(Math.cos(a) * dist)}px;--dy:${Math.round(Math.sin(a) * dist - 40)}px;--rot:${(i * 47) % 360}deg`;
    document.body.append(s);
    setTimeout(() => s.remove(), 1400);
  }
}
// numbers that count up to their value
export function countUp(el) {
  const target = Number(el.dataset.count); const fmt = (n) => n.toLocaleString("en-GB");
  if (!Number.isFinite(target) || reduced() || target < 2) { el.textContent = fmt(target); return; }
  const start = performance.now(), dur = 900;
  const tick = (t) => { const p = Math.min(1, (t - start) / dur); el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
