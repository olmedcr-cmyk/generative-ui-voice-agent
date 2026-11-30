// Guía de puesta en marcha de los Nova Headphones X1: los auriculares solos (sin mesa ni soporte),
// con el cable USB-C, el botón de encendido, la luz de estado, el interruptor de
// cancelación de ruido y un teléfono para emparejar. node guides/headphones.mjs
import { buildGuide, k } from "./lib.mjs";
import * as G from "./kit/lathe.mjs";
import { tubePieces, tubeSvg } from "./kit/tube.mjs";

const WIDTH = 600;
const HEIGHT = 380;

const PLATE = { x: -78, y: -60, w: 176, d: 140, r: 8 };
const PLATE_H = 8;
const FOOT_H = 4;

const CUP_Z = 60; // centro de las copas
const CUP_R = 24;
const LEFT = -46; // cara exterior de la copa izquierda
const RIGHT = 46; // cara exterior de la copa derecha
const SHELL = 12;
const PAD = 7;
const BAND_Z = CUP_Z + CUP_R + 3; // donde la diadema llega a las copas
const BAND_RX = 40;
const BAND_RISE = 36;
const POST_TOP = 112;

const PHONE = { x: 26, y: 20, w: 36, d: 54, r: 4.5 };
const PHONE_Z = 0;
const PHONE_H = 3;

const PORT = [RIGHT, 9, 45]; // USB-C en la cara exterior
const BUTTON = [RIGHT, -8, 50];
const LED = [RIGHT, -8, 60];
const SWITCH = [RIGHT, 9, 64];
const PLUG_OUT = 16; // recorrido del conector al desenchufar

const P = k.fitProjection(
  [[LEFT, -CUP_R, CUP_Z - CUP_R], [LEFT, 0, CUP_Z + CUP_R], [0, 0, BAND_Z + BAND_RISE + 6], [RIGHT + PLUG_OUT + 20, 0, 40], [RIGHT + 18, -52, 0], [PHONE.x, PHONE.y + PHONE.d, 0], [PHONE.x + PHONE.w, PHONE.y + PHONE.d, 0], [LEFT, CUP_R, CUP_Z - CUP_R]],
  WIDTH,
  HEIGHT,
  { pad: 34, azimuth: 40 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
// Una luz: punto de color con un halo suave. El color es el tema del paso, por eso se permite.
const lamp = ([x, y], tone, r) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r * 2.4}" fill="var(--anatomy-${tone})" opacity=".18"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="var(--anatomy-${tone})"/>`;
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
// Un polígono en la cara exterior de la copa derecha (plano x = RIGHT), en coordenadas (y, z).
const onFace = (points, closed = true) => k.pathOf(points.map(([y, z]) => at([RIGHT, y, z])), closed);
const pill = (cy, cz, w, h, steps = 6) => {
  const r = Math.min(w, h) / 2;
  const out = [];
  const arc = (ox, oz, from) => { for (let i = 0; i <= steps; i++) { const a = from + (i / steps) * Math.PI; out.push([ox + Math.cos(a) * r, oz + Math.sin(a) * r]); } };
  if (w >= h) { arc(cy + w / 2 - r, cz, -Math.PI / 2); arc(cy - w / 2 + r, cz, Math.PI / 2); }
  else { arc(cy, cz + h / 2 - r, 0); arc(cy, cz - h / 2 + r, Math.PI); }
  return out;
};

// Minimalista: sin mesa ni soporte. Solo una sombra suave donde se apoyan las cosas.
function floor() {
  const under = { x: LEFT, y: -CUP_R + 4, w: RIGHT - LEFT, d: 2 * CUP_R - 8, r: 18 };
  return `<path class="iso-halo" d="${k.haloOf(under, 0, 0.1, P)}" style="filter:blur(8px);opacity:.28"/>`;
}

function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 18))) {
    out.push(S(k.cylinder(x, y, 6, -PLATE_H - FOOT_H, 1.4, P, 24), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 4.6, -PLATE_H - FOOT_H + 1.4, FOOT_H - 1.4, P, 24), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2, 0, P, 14)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  // Placa de características, con tres renglones que hacen de texto impreso.
  const label = { x: -70, y: 40, w: 40, d: 18, r: 1.5 };
  out.push(S(k.slabOf(label, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  out.push(L([45, 49, 53].map((y, i) => k.lineOnTop([label.x + 4, y], [label.x + label.w - (i === 2 ? 16 : 4), y], 0.6, P)).join(""), { tone: "lo", free: true }));
  out.push(D([at([label.x + 2, label.y + 2, 0.6]), at([label.x + label.w - 2, label.y + label.d - 2, 0.6])], { size: 0.4 }));
  return out.join("");
}

// Estuche de viaje plegable, detrás del soporte.
function travelCase() {
  const plan = { x: -66, y: -50, w: 50, d: 34, r: 9 };
  const out = [];
  out.push(S(k.slabOf(plan, 0, 9, P, 8, 1), { tone: "mid", inner: L(k.sideSeam(plan, 5, P, 8), { tone: "lo" }) }));
  out.push(L(k.planOutline(k.insetPlan(plan, 4), 9, P, 8), { tone: "faint" }));
  out.push(S(k.slabOf({ x: plan.x + plan.w - 1, y: plan.y + 12, w: 3, d: 5, r: 1 }, 3.6, 2.6, P, 2), { tone: "lo", crease: "none" }));
  out.push(S(k.slabOf({ x: plan.x + 18, y: plan.y + plan.d - 1, w: 12, d: 2.4, r: 1 }, 6.4, 2, P, 2), { tone: "mid", crease: "none" }));
  return out.join("");
}

function leftCup() {
  const F = G.frameOf([LEFT, 0, CUP_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const out = [];
  out.push(S(G.disc(0, SHELL, CUP_R, F, P), { tone: "hi", inner: L(G.arcOf(F, 3, CUP_R, P), { tone: "faint" }) }));
  out.push(S(G.ringBand(SHELL, SHELL + PAD, 12.5, CUP_R - 1, F, P), { tone: "mid" }));
  // Dentro de la almohadilla: la rejilla del altavoz.
  out.push(L(G.circleOf(F, SHELL + PAD, 12.5, P), { tone: "mid" }));
  out.push(L(G.circleOf(F, SHELL + 1, 9.5, P) + G.circleOf(F, SHELL + 1, 6, P) + G.circleOf(F, SHELL + 1, 2.5, P), { tone: "faint" }));
  out.push(D(G.dotsOf(F, SHELL + 1, 7.8, 10, P, { all: true }), { size: 0.4, tone: "lo" }));
  out.push(D(G.dotsOf(F, SHELL + 1, 4.2, 6, P, { all: true, phase: 0.5 }), { size: 0.4, tone: "lo" }));
  return out.join("");
}

function hinge(x) {
  const out = [];
  out.push(S(k.slabOf({ x: x - 4, y: -4.5, w: 8, d: 9, r: 1.5 }, CUP_Z + CUP_R - 1.5, 6.5, P, 3, 0.4), { tone: "mid" }));
  out.push(D([at([x, 0, CUP_Z + CUP_R + 5])], { size: 0.45 }));
  return out.join("");
}

function stand() {
  const out = [];
  out.push(S(k.cylinder(0, 0, 13, 0, 2.4, P, 48, 0.6), { tone: "mid" }));
  out.push(L(k.ring(0, 0, 10, 2.4, P, 40), { tone: "faint" }));
  out.push(S(k.cylinder(0, 0, 4.6, 2.4, 3, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(0, 0, 3, 5.4, POST_TOP - 5.4, P, 24), { tone: "mid", crease: "none" }));
  out.push(L([34, 78].map((z) => k.sideArc(0, 0, 3, z, P, 14)).join(""), { tone: "faint" }));
  out.push(S(k.cylinder(0, 0, 4.2, POST_TOP, 2, P, 24), { tone: "mid" }));
  // Cuna donde descansa la diadema.
  const cradle = { x: -13, y: -6, w: 26, d: 12, r: 3 };
  out.push(S(k.slabOf(cradle, POST_TOP + 2, 3.4, P, 5, 0.5), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(cradle, 2.2), POST_TOP + 5.4, P, 4), { tone: "faint" }));
  return out.join("");
}

function rightCup() {
  const F = G.frameOf([RIGHT - SHELL - PAD, 0, CUP_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const out = [];
  out.push(S(G.ringBand(0, PAD, 12.5, CUP_R - 1, F, P), { tone: "mid" }));
  out.push(S(G.disc(PAD, PAD + SHELL, CUP_R, F, P, { bevel: 0.8 }), { tone: "hi", inner: L(G.arcOf(F, PAD + SHELL - 3, CUP_R, P), { tone: "faint" }) }));
  // Cara exterior: aro decorativo, micrófonos, ranura del interruptor y puerto USB-C.
  out.push(L(k.sideRing([RIGHT, 0, CUP_Z], CUP_R - 4, "x", P, 56), { tone: "faint" }));
  out.push(L(k.sideRing([RIGHT, 0, CUP_Z], 3.2, "x", P, 20), { tone: "lo" }));
  out.push(D([at([RIGHT, -3, CUP_Z + 15]), at([RIGHT, 0, CUP_Z + 15.6]), at([RIGHT, 3, CUP_Z + 15])], { size: 0.4, tone: "lo" }));
  out.push(L(onFace(pill(SWITCH[1], SWITCH[2] + 2.5, 3.4, 9)), { tone: "mid" }));
  out.push(L(onFace(pill(PORT[1], PORT[2], 6.4, 2.6)), { tone: "hi" }));
  out.push(L(onFace(pill(LED[1], LED[2], 3, 3)), { tone: "lo" }));
  return out.join("");
}

function button() {
  const F = G.frameOf(BUTTON, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  return S(G.disc(0, 1.6, 3.2, F, P), { tone: "hi", lit: true }) + L(G.circleOf(F, 1.6, 1.5, P), { tone: "lit" });
}

function nub() {
  const F = G.frameOf(SWITCH, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  return S(G.disc(0, 1.4, 1.5, F, P), { tone: "hi" });
}

function band() {
  const points = [];
  for (let i = 0; i <= 48; i++) {
    const a = Math.PI - (i / 48) * Math.PI;
    points.push([Math.cos(a) * BAND_RX, 0, BAND_Z + 2 + Math.sin(a) * BAND_RISE]);
  }
  // Más gruesa arriba, donde va el acolchado.
  const radius = (t) => 2.3 + 1.7 * Math.max(0, 1 - Math.abs(t - 0.5) / 0.2) ** 0.5;
  const pieces = tubePieces(points, radius, P, { maxLength: 14 });
  pieces.sort((a, b) => k.depthOf(a.mid, P) - k.depthOf(b.mid, P));
  return pieces.map((piece) => tubeSvg(piece, { tone: "hi" })).join("");
}

// El cable se construye enchufado y se desplaza entero a lo largo de x.
function cable() {
  const out = [];
  const [px, py, pz] = PORT;
  const route = G.fillet(
    [[px + 11, py, pz], [px + 17, py, pz], [px + 17, py, 2.2], [px + 17, -34, 2.2], [px + 4, -46, 2.2]],
    5,
    7,
    { P, tube: 1.1 },
  );
  const pieces = tubePieces(route, 1.1, P, { maxLength: 16 });
  // Conector lejano (USB-A), tumbado sobre la base.
  out.push(S(k.slabOf({ x: px - 8, y: -51, w: 12, d: 6, r: 1 }, 0, 4, P, 3, 0.3), { tone: "mid" }));
  out.push(S(k.slabOf({ x: px - 16, y: -50, w: 8, d: 4, r: 0.6 }, 0.8, 2.4, P, 2), { tone: "lo" }));
  pieces.sort((a, b) => k.depthOf(a.mid, P) - k.depthOf(b.mid, P));
  out.push(pieces.map((piece) => tubeSvg(piece, { tone: "mid" })).join(""));
  // Conector USB-C: punta metálica y carcasa.
  const F = G.frameOf([px, py, pz], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  out.push(S(G.prismOf(F, pill(0, 0, 5.2, 1.8).map(([y, z]) => [y, z]), 0.2, 4, P), { tone: "lo" }));
  out.push(S(G.prismOf(F, pill(0, 0, 8, 4).map(([y, z]) => [y, z]), 4, 12, P), { tone: "mid" }));
  return out.join("");
}

function phone() {
  const out = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(PHONE, 2), PHONE_Z, 0.1, P)}" style="filter:blur(3px)"/>`];
  out.push(S(k.slabOf(PHONE, PHONE_Z, PHONE_H, P, 5, 0.5), { tone: "hi" }));
  const screen = k.insetPlan(PHONE, 2.4);
  out.push(L(k.planOutline(screen, PHONE_H, P, 4), { tone: "lo" }));
  out.push(D([at([PHONE.x + PHONE.w / 2, PHONE.y + 4.4, PHONE_H])], { size: 0.5, tone: "lo" }));
  // Lista de dispositivos: renglones que hacen de texto.
  const rows = [15, 22, 29, 36].map((dy) => PHONE.y + dy);
  out.push(L(rows.filter((_, i) => i !== 1).map((y, i) => k.lineOnTop([PHONE.x + 7, y], [PHONE.x + PHONE.w - (i === 1 ? 12 : 7), y], PHONE_H, P)).join(""), { tone: "lo", free: true }));
  out.push(`<g data-part="row" opacity="0">${L(k.lineOnTop([PHONE.x + 7, rows[1]], [PHONE.x + PHONE.w - 7, rows[1]], PHONE_H, P), { tone: "lit", free: true })}${lamp(at([PHONE.x + 5, rows[1], PHONE_H]), "blue", 0.9)}</g>`);
  out.push(`<g data-part="row-idle">${L(k.lineOnTop([PHONE.x + 7, rows[1]], [PHONE.x + PHONE.w - 7, rows[1]], PHONE_H, P), { tone: "lo", free: true })}</g>`);
  out.push(L(k.lineOnTop([PHONE.x + 2.4, PHONE.y + 9], [PHONE.x + PHONE.w - 2.4, PHONE.y + 9], PHONE_H, P), { tone: "faint" }));
  out.push(L(k.planOutline({ x: PHONE.x + 12, y: PHONE.y + 44, w: 12, d: 4, r: 2 }, PHONE_H, P, 4), { tone: "lo" }));
  // Botones laterales.
  out.push(S(k.slabOf({ x: PHONE.x + PHONE.w - 0.4, y: PHONE.y + 10, w: 1, d: 7, r: 0.4 }, 0.9, 1.2, P, 2), { tone: "mid", crease: "none" }));
  return out.join("");
}

const led = at([LED[0] + 0.1, LED[1], LED[2]]);
const ledDot = (name, tone) => `<g data-part="led-${name}" opacity="0">${lamp(led, tone, 1.5)}</g>`;
const link = k.wireSvg(led, at([PHONE.x + 5, PHONE.y + 20, PHONE_H]), { via: [at([RIGHT + 12, 22, 34])], tone: "blue", dotted: true, flow: true, ends: "none", size: 1 });

const body = [
  floor(),
  leftCup(),
  hinge(LEFT + SHELL / 2),
  rightCup(),
  hinge(RIGHT - SHELL / 2),
  band(),
  `<g data-part="button">${button()}</g>`,
  `<g data-part="nub">${nub()}</g>`,
  ledDot("red", "red"),
  ledDot("on", "green"),
  ledDot("blue", "blue"),
  `<g data-part="cable" transform="${k.translateAlong(P, [PLUG_OUT, 0, 0])}">${cable()}</g>`,
  phone(),
  `<g data-part="link" opacity="0">${link}</g>`,
];

const steps = [
  {
    title: "Charge them first",
    text: "Plug the USB-C cable into the right ear cup. The light is red while they charge and turns green when they are full. A full charge gives about thirty hours.",
    readout: "charging",
    pose: { plug: 1, press: 0, red: 1, on: 0, blue: 0, pair: 0, anc: 0 },
    alive: true,
  },
  {
    title: "Switch them on",
    text: "Unplug the cable. Press and hold the round button on the right ear cup for two seconds, until the light turns green.",
    readout: "on",
    pose: { plug: 0, press: 1, red: 0, on: 1, blue: 0, pair: 0, anc: 0 },
    alive: true,
  },
  {
    title: "Pair with your phone",
    text: "Keep holding the same button for five seconds, until the light blinks blue. Then open Bluetooth on your phone and choose Nova Headphones X1.",
    readout: "pairing",
    pose: { plug: 0, press: 1, red: 0, on: 0, blue: 1, pair: 1, anc: 0 },
    alive: true,
  },
  {
    title: "Turn on noise cancelling",
    text: "Slide the switch above the charging port up. Slide it down again to hear what is around you.",
    readout: "noise cancelling on",
    pose: { plug: 0, press: 0, red: 0, on: 1, blue: 0, pair: 1, anc: 1 },
  },
];

const draw = `
  C.cable ??= svg.querySelector('[data-part="cable"]');
  C.button ??= svg.querySelector('[data-part="button"]');
  C.nub ??= svg.querySelector('[data-part="nub"]');
  C.red ??= svg.querySelector('[data-part="led-red"]');
  C.on ??= svg.querySelector('[data-part="led-on"]');
  C.blue ??= svg.querySelector('[data-part="led-blue"]');
  C.row ??= svg.querySelector('[data-part="row"]');
  C.rowIdle ??= svg.querySelector('[data-part="row-idle"]');
  C.link ??= svg.querySelector('[data-part="link"]');
  C.cable.setAttribute("transform", translateAlong(C.P, [(1 - v.plug) * C.PLUG_OUT, 0, 0]));
  // El botón se hunde mientras se mantiene pulsado y vuelve a salir despacio.
  const held = v.press * (0.55 + 0.45 * Math.sin(t * 1.6));
  C.button.setAttribute("transform", translateAlong(C.P, [-1.1 * Math.max(0, held), 0, 0]));
  C.nub.setAttribute("transform", translateAlong(C.P, [0, 0, 5 * v.anc]));
  const breathe = 0.65 + 0.35 * Math.sin(t * 2.2);
  const blink = 0.5 + 0.5 * Math.sin(t * 6);
  C.red.setAttribute("opacity", (v.red * breathe * Math.min(1, v.plug * 1.4)).toFixed(3));
  C.on.setAttribute("opacity", v.on.toFixed(3));
  C.blue.setAttribute("opacity", (v.blue * blink).toFixed(3));
  C.row.setAttribute("opacity", v.pair.toFixed(3));
  C.rowIdle.setAttribute("opacity", (1 - v.pair).toFixed(3));
  C.link.setAttribute("opacity", (v.blue * 0.9).toFixed(3));
`;

buildGuide({
  slug: "headphones",
  fig: "Guide",
  title: "Nova Headphones X1",
  label:
    "Nova Headphones X1. The right ear cup carries the round power button, the status light above it, the noise cancelling switch and the USB-C charging port; a charging cable lies beside it and a phone shows a Bluetooth list. The four steps charge the headphones, switch them on, pair them with the phone and turn on noise cancelling.",
  caption:
    "Everything you touch is on the right ear cup: one button for power and pairing, one switch for noise cancelling and one USB-C port. The light tells you the state: red while charging, green when on, blinking blue while it looks for your phone.",
  keys: [
    { mark: "lit", label: "Power button: two seconds to switch on, five to pair" },
    { mark: "blue", label: "Pairing: the light blinks until your phone connects" },
  ],
  width: WIDTH,
  height: HEIGHT,
  body,
  steps,
  consts: { P, PLUG_OUT },
  draw,
});
