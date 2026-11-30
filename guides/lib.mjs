// Guías de dispositivo de NovaMart: figuras isométricas hechas con el kit de la skill "anatomy"
// (MIT, https://github.com/wheresryan22/anatomy; copia en ./kit). Cada figura es una página
// suelta en web/public/guides/<slug>.html que la web de soporte incrusta en una tarjeta.
//
// Contrato con la página que la incrusta:
//   - recibe  postMessage({ type: "guide:step", step: n })   (n empieza en 1)
//   - envía   postMessage({ type: "guide:step", step: n, total, title })  cada vez que cambia
//   - envía   postMessage({ type: "guide:size", height })  para que el iframe se ajuste al contenido
//   - ?step=n en la URL abre en ese paso
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "./kit/iso-kit.mjs";
import { GUIDES_ES, UI_ES } from "./es.mjs";

export { k };
export const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "web", "public", "guides");
const kitScript = () => readFileSync(join(HERE, "kit", "iso-kit.mjs"), "utf8").replace(/^export /gm, "");

const GUIDE_CSS = `
@import url("https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap");
html{color-scheme:light}
html[data-guide-embedded]{overflow:hidden}
.iso[data-theme="light"]{--anatomy-page:#ffffff;--anatomy-card:#fafafa;--anatomy-paper:#fafafa}
body{font-family:"Roboto",system-ui,-apple-system,"Segoe UI",sans-serif}
.iso-page{width:100%;max-width:680px;margin:0 auto;padding:0}
.iso-figure{margin:0}
.iso-plate{padding:40px 12px 36px;box-shadow:none;border-radius:16px}
.iso-stage{outline:none}
.guide-steps{list-style:none;margin:14px 0 0;padding:0;display:grid;gap:6px}
.guide-step{display:grid;grid-template-columns:28px 1fr;gap:10px;align-items:start;width:100%;padding:10px 12px;border:1px solid #e6e6e6;border-radius:14px;background:#fff;color:#57575a;font:inherit;font-size:14px;line-height:1.45;text-align:left;cursor:pointer;transition:border-color .35s,color .35s,background .35s}
.guide-step:hover{border-color:#bdbdbd}
.guide-step:focus-visible{outline:2px solid #111;outline-offset:2px}
.guide-step b{display:block;font-weight:500;color:#18181a}
.guide-num{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;border:1px solid #cfcfcf;font-size:12px;font-weight:500;color:#57575a;transition:background .35s,color .35s,border-color .35s}
.guide-step[aria-current="step"]{border-color:#111;color:#18181a}
.guide-step[aria-current="step"] .guide-num{background:#111;border-color:#111;color:#fff}
.guide-step[data-done] .guide-num{background:#ededed;border-color:#ededed}
.guide-led{transition:opacity .4s}
@media (prefers-reduced-motion:reduce){.guide-step,.guide-num,.guide-led{transition:none}}
`;

// El motor de pasos es el mismo para todas las figuras. Cada figura aporta:
//   steps: [{ title, text, readout, pose: { clave: número } }]
//   draw:  código JS (texto) del cuerpo de una función (v, t, step, svg, C) que mueve las piezas.
//          Tiene a mano las funciones del kit (translateAlong, lineOnTop…).
const engine = (steps, consts, draw, ui) => `
const UI = ${JSON.stringify(ui)};
const C = ${JSON.stringify(consts)};
const STEPS = ${JSON.stringify(steps)};
const content = document.querySelector(".iso-page");
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const buttons = [...document.querySelectorAll(".guide-step")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const draw = (v, t, step) => { ${draw} };
let step = 0, touring = !still.matches, clock = 0, since = 0, frame = 0, last = 0, visible = true;
const v = { ...STEPS[0].pose };
const settled = () => Object.keys(v).every((key) => v[key] === (STEPS[step].pose[key] ?? 0));
function mark() {
  buttons.forEach((button, index) => {
    if (index === step) button.setAttribute("aria-current", "step"); else button.removeAttribute("aria-current");
    button.toggleAttribute("data-done", index < step);
  });
  const text = UI.step + " " + (step + 1) + " " + UI.of + " " + STEPS.length + " · " + STEPS[step].readout;
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuenow", String(step + 1));
  stage.setAttribute("aria-valuetext", STEPS[step].title);
}
function go(next, { byUser = false, tell = true } = {}) {
  const to = Math.min(STEPS.length - 1, Math.max(0, next));
  if (byUser) touring = false;
  since = 0;
  if (to !== step) { step = to; if (tell && parent !== window) parent.postMessage({ type: "guide:step", step: step + 1, total: STEPS.length, title: STEPS[step].title }, "*"); }
  mark();
  run();
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now; clock += dt; since += dt;
  if (touring && since > 4.2) go((step + 1) % STEPS.length, { tell: false });
  const pose = STEPS[step].pose;
  for (const key of Object.keys(v)) {
    const target = pose[key] ?? 0;
    v[key] = still.matches ? target : v[key] + (target - v[key]) * (1 - Math.exp(-dt / 0.32));
    if (Math.abs(target - v[key]) < 0.002) v[key] = target;
  }
  draw(v, clock, step);
  // Sigue animando mientras haya algo que se mueva solo (luces que parpadean, discos que giran).
  frame = visible && (touring || !settled() || STEPS[step].alive) && !(still.matches && settled()) ? requestAnimationFrame(tick) : 0;
}
function run() { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } }
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }).observe(stage);
buttons.forEach((button, index) => button.addEventListener("click", () => go(index, { byUser: true })));
stage.addEventListener("keydown", (event) => {
  let to = null;
  if (event.key === "ArrowRight" || event.key === "ArrowDown") to = step + 1;
  if (event.key === "ArrowLeft" || event.key === "ArrowUp") to = step - 1;
  if (event.key === "Home") to = 0;
  if (event.key === "End") to = STEPS.length - 1;
  if (to === null) return;
  event.preventDefault();
  go(to, { byUser: true });
});
addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "guide:step") return;
  const wanted = Number(data.step);
  if (Number.isFinite(wanted)) go(wanted - 1, { byUser: true, tell: false });
  if (parent !== window) reportSize();
});
function reportSize() {
  const height = Math.ceil(content.getBoundingClientRect().height);
  parent.postMessage({ type: "guide:size", height }, "*");
}
if (parent !== window) {
  document.documentElement.dataset.guideEmbedded = "";
  new ResizeObserver(reportSize).observe(content);
}
const first = Number(new URLSearchParams(location.search).get("step"));
if (first >= 1) { step = Math.min(STEPS.length, first) - 1; touring = false; Object.assign(v, STEPS[step].pose); }
mark();
draw(v, 0, step);
run();
`;

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const UI_EN = { hint: "Pick a step, or use the arrow keys", step: "Step", of: "of", guide: "NovaMart guide", keys: "arrow keys move between the steps" };

// Escribe la página en inglés y, si hay textos en español para esta guía, también <slug>-es.html.
export function buildGuide(guide) {
  writeGuide(guide, UI_EN, guide.slug, "en");
  const es = GUIDES_ES[guide.slug];
  if (!es) return;
  const steps = guide.steps.map((step, index) => ({ ...step, ...es.steps[index] }));
  writeGuide({ ...guide, steps, fig: "Guía", label: es.label ?? guide.label }, UI_ES, `${guide.slug}-es`, "es");
}

function writeGuide({ fig, title, label, width, height, body, steps, consts = {}, draw }, ui, slug, lang) {
  const svg = k.figureSvg({ width, height, label, body });
  const plate = k.plateHtml({
    fig,
    title,
    hint: ui.hint,
    readout: `${ui.step} 1 ${ui.of} ${steps.length} · ${steps[0].readout}`,
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="${escapeHtml(title)}: ${ui.keys}" aria-valuemin="1" aria-valuemax="${steps.length}" aria-valuenow="1">${svg}</div>`,
  });
  const list = `<ol class="guide-steps">${steps
    .map((s, i) => `<li><button type="button" class="guide-step"><span class="guide-num">${i + 1}</span><span><b>${escapeHtml(s.title)}</b>${escapeHtml(s.text)}</span></button></li>`)
    .join("")}</ol>`;
  const page = k
    .pageHtml({ title: `${title} · ${ui.guide}`, theme: "light", body: plate + list, script: kitScript() + engine(steps, consts, draw, ui) })
    .replace('<html lang="en">', `<html lang="${lang}">`)
    .replace("</style>", `${GUIDE_CSS}</style>`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${slug}.html`), page);
  console.log("wrote", join(OUT, `${slug}.html`), `${Math.round(page.length / 1024)} KB`);
}
