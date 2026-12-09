// Small DOM helpers. Text only, never HTML, so nothing a member types can run as code.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  const late = {};
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v; // set through the style object: the page's CSP forbids style attributes
    else if (k === "value" || k === "checked" || k === "selected") late[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  for (const [k, v] of Object.entries(late)) el[k] = v;
  return el;
}
const NS = "http://www.w3.org/2000/svg";
export function svg(tag, attrs, ...kids) { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs ?? {})) el.setAttribute(k, v); el.append(...kids.flat().map((k) => (k.nodeType ? k : document.createTextNode(String(k))))); return el; }
const ICONS = {
  "#/": "M3 9.5L10 4l7 5.5V16H3V9.5zM8 16v-4.5h4V16",
  "#/books": "M4 4.5h4.5a1.5 1.5 0 011.5 1.5v10A1.5 1.5 0 008.5 14.5H4v-10zM16 4.5h-4.5A1.5 1.5 0 0010 6v10a1.5 1.5 0 011.5-1.5H16v-10z",
  "#/vote": "M4 11h12v5H4v-5zM8 11l-2-5 6-2 2 5M8.5 13.5h3",
  "#/meetings": "M4 5.5h12V16H4V5.5zM4 9h12M7.5 3.5v3M12.5 3.5v3",
  "#/shelf": "M3.5 16.5h13M5 16V6M8 16V4M11 16V7M14 16V5.5",
  "#/club": "M7.5 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2.8 16c.4-2.6 2.3-4 4.7-4s4.3 1.4 4.7 4M13.5 8.5a2 2 0 100-4M14 12c1.7.3 2.8 1.5 3.2 4",
  leaf: "M4 16c0-7 4-11 12-12 0 8-4 12-11 12M4 16c3-3 5-5 8-7",
  help: "M7.6 7.8a2.5 2.5 0 114 2c-.9.6-1.6 1.1-1.6 2.2M10 14.6v.01M10 2.8a7.2 7.2 0 100 14.4 7.2 7.2 0 000-14.4z",
  check: "M5 10.5l3.2 3.2L15 6.5", plus: "M10 4v12M4 10h12", x: "M5.5 5.5l9 9M14.5 5.5l-9 9", star: "M10 3l2.1 4.4 4.9.6-3.6 3.3.9 4.8L10 13.7 5.7 16.1l.9-4.8L3 8l4.9-.6L10 3z", cal: "M4 5.5h12V16H4V5.5zM4 9h12M7.5 3.5v3M12.5 3.5v3", copy: "M7 7h9v9H7V7zM4 13V4h9",
};
export const icon = (key) => svg("svg", { viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" }, svg("path", { d: ICONS[key] }));
// replaceChildren, but skipping null and false so optional pieces do not show up as the word "null"
export const put = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
export const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws ?? w + "s"}`;
export const fmtDate = (iso, long = false) => { if (!iso) return ""; const d = new Date(iso + "T00:00:00"); const y = d.getFullYear() !== new Date().getFullYear(); return d.toLocaleDateString("en-GB", { weekday: long ? "long" : "short", day: "numeric", month: long ? "long" : "short", ...(y ? { year: "numeric" } : {}) }); };
export const download = (name, text, type) => { const url = URL.createObjectURL(new Blob([text], { type })); const a = h("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "club";
export const val = (root, id) => root.querySelector("#" + CSS.escape(id))?.value ?? "";

// a labelled form control with its hint and error wired up for screen readers
export function field(o, errors = {}) {
  const err = errors[o.errKey ?? o.id];
  const desc = [o.hint ? o.id + "-hint" : "", err ? o.id + "-err" : ""].filter(Boolean).join(" ") || false;
  const common = { id: o.id, name: o.id, "aria-describedby": desc, "aria-invalid": err ? "true" : false, "aria-required": o.required ? "true" : false, autocomplete: o.autocomplete ?? "off", list: o.list };
  let ctl;
  if (o.type === "textarea") ctl = h("textarea", { ...common, rows: o.rows ?? 3, value: o.value ?? "" });
  else if (o.type === "select") { ctl = h("select", common, ...o.options.map(([v, l]) => h("option", { value: v }, l))); ctl.value = o.value ?? ""; }
  else ctl = h("input", { ...common, type: o.type ?? "text", min: o.min, max: o.max, step: o.step, inputmode: o.inputmode, value: o.value ?? "" });
  return h("div", { class: "field" }, h("label", { for: o.id }, o.label, o.required ? h("span", { class: "sr" }, " (required)") : ""), o.hint && h("p", { class: "hint", id: o.id + "-hint" }, o.hint), ctl, err && h("p", { class: "err", id: o.id + "-err" }, err));
}
export const errorSummary = (errors, root) => Object.keys(errors).length > 0 ? h("div", { class: "notice bad", role: "alert", tabindex: "-1", id: "err-summary" }, h("p", {}, h("strong", {}, `Please fix ${plural(Object.keys(errors).length, "thing")}:`)),
  h("ul", {}, ...Object.entries(errors).map(([k, m]) => h("li", {}, h("a", { href: "#", onclick: (e) => { e.preventDefault(); (root ?? document).querySelector("#" + CSS.escape(k))?.focus(); } }, m))))) : null;

// the signature piece: a book standing on a shelf. Taller and wider for longer books; colour by position.
const SPINES = 8;
export function spine(book, i, extra = {}) {
  const pages = book.pages ?? 280;
  const hgt = Math.round(124 + Math.min(Math.max(pages, 120), 800) / 800 * 86), wid = Math.round(30 + Math.min(Math.max(pages, 120), 800) / 800 * 22);
  return h(extra.href ? "a" : "span", { class: `spine c${(extra.color ?? i) % SPINES}${extra.dim ? " dim" : ""}`, style: `height:${hgt}px;width:${wid}px;--i:${extra.i ?? i}`, href: extra.href, "aria-label": extra.href ? `${book.title}${book.author ? ", " + book.author : ""}${extra.label ? ", " + extra.label : ""}` : false, "aria-hidden": extra.href ? false : "true", title: `${book.title}${book.author ? " · " + book.author : ""}` },
    h("span", { class: "st" }, book.title));
}
