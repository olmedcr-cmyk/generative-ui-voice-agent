// Guide figure: "Nova Charge 65" USB-C wall charger, getting started.
// node guides/charger.mjs  ->  web/public/guides/charger.html
// World units are about 1 mm: x runs out of the wall, y along it (towards the viewer), z up.
import { buildGuide, k } from "./lib.mjs";
import * as G from "./kit/lathe.mjs";

const WIDTH = 600;
const HEIGHT = 380;

// ---- plan -----------------------------------------------------------------------------------
const WALL = { x: -12, y: -80, w: 12, d: 184, r: 0.6 };
const WALL_TOP = 142;
const DESK = { x: 0, y: -80, w: 206, d: 184, r: 3 };
const DESK_H = 8;
const SKIRT = { x: 0, y: -80, w: 2.5, d: 184, r: 0.4 };

const YC = -5; // centre line of the socket, the charger and its port
const PLATE = { y: YC, z: 75, w: 70, h: 114, t: 1.6 };
const OUTLET_T = 0.6;
const XW = PLATE.t + OUTLET_T; // the face the charger's back lands on
const OUTLETS = [PLATE.z - 19.5, PLATE.z + 19.5]; // lower, upper (centres)
const SLOT_UP = 3; // the two slots sit a little above the outlet centre
const PITCH = 6.35; // half the blade spacing (12.7)

const BODY = { x: 30, len: 48, w: 30, h: 40, r: 6 }; // charger at rest on the desk
const ZC = BODY.h / 2;
const BLADE = { len: 19, half: 3.15, thick: 0.75, back: 2.2 };
const WALL_OFFSET = [XW - BODY.x, 0, OUTLETS[1] + SLOT_UP - ZC];
const PRE_X = WALL_OFFSET[0] + 20; // lined up with the slots, blades just clear of the plate

const TAB = { x: 108, y: -70, w: 86, d: 118, r: 8 };
const TAB_H = 7;
const PORT_B = [151, TAB.y + TAB.d, 3.5]; // tablet port, on its near short edge
const BAR = { x0: 131, x1: 169, y0: -20, y1: -4, z: TAB_H + 0.3 };

const XP = XW + BODY.len; // charger port face when it is in the wall
const ZS = OUTLETS[1] + SLOT_UP;
const A_SEAT = [XP + 20, YC, ZS]; // where the cable leaves plug A when seated
const A_REST = [40, 40, 3.5]; // the same point with the plug lying on the desk
const B_SEAT = [PORT_B[0], PORT_B[1] + 20, PORT_B[2]];
const B_OUT = 14;
const CABLE_R = 1.75;
// Cable waypoints between the two plugs, from the tablet end to the charger end.
const REST = [[147, 95], [134, 98], [116, 96], [96, 97], [79, 91], [71, 77], [74, 61], [67, 47], [54, 41]].map(([x, y]) => [x, y, CABLE_R]);
const HUNG = [[149, 80, CABLE_R], [141, 86, CABLE_R], [126, 83, CABLE_R], [111, 70, CABLE_R], [99, 48, CABLE_R], [92, 26, CABLE_R], [88, 9, 6], [86.5, -2, 36], [84.5, -5, 76]];
const FOLLOW_B = [1, 0.6, 0.2, 0, 0, 0, 0, 0, 0];

const P = k.fitProjection([[0, PLATE.y - PLATE.w / 2, PLATE.z - PLATE.h / 2], [0, PLATE.y + PLATE.w / 2, PLATE.z + PLATE.h / 2], [0, PLATE.y - PLATE.w / 2, PLATE.z + PLATE.h / 2], ...k.boxCorners(TAB, 0, TAB_H), [20, 46, 0], [96, 100, 0], [147, 97, 0]], WIDTH, HEIGHT, { pad: 40, azimuth: 68 });

// ---- helpers --------------------------------------------------------------------------------
const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const V = G.viewOf(P);
const FX = G.frameOf([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]); // prisms along x: polygon in (y, z)
const FY = G.frameOf([0, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]); // prisms along y: polygon in (x, z)
const rr = (cx, cy, w, h, r, n = 4) => {
  const out = [];
  for (const [x, y, a0] of [[cx + w / 2 - r, cy + h / 2 - r, 0], [cx - w / 2 + r, cy + h / 2 - r, 90], [cx - w / 2 + r, cy - h / 2 + r, 180], [cx + w / 2 - r, cy - h / 2 + r, 270]])
    for (let i = 0; i <= n; i++) out.push([x + r * Math.cos(((a0 + (90 * i) / n) * Math.PI) / 180), y + r * Math.sin(((a0 + (90 * i) / n) * Math.PI) / 180)]);
  return out;
};
const circle = (cx, cy, r, n = 16) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);
const onX = (x, points, closed = true) => k.pathOf(points.map(([y, z]) => at([x, y, z])), closed); // on a face x = const
const onY = (y, points, closed = true) => k.pathOf(points.map(([x, z]) => at([x, y, z])), closed); // on a face y = const
const prismX = (polygon, x0, x1) => G.prismOf(FX, polygon, x0, x1, P);
const prismY = (polygon, y0, y1) => G.prismOf(FY, polygon, y0, y1, P);
// The visible part of a ring round a prism (a seam): only the edges whose faces look at the viewer.
function seam(polygon, place, normalOf) {
  const n = polygon.length;
  const seen = polygon.map((p, i) => {
    const q = polygon[(i + 1) % n];
    return G.dot3(normalOf(q[1] - p[1], -(q[0] - p[0])), V) > 1e-6;
  });
  const start = seen.findIndex((s, i) => s && !seen[(i - 1 + n) % n]);
  if (start < 0) return "";
  const points = [polygon[start]];
  for (let i = start; seen[i % n] && points.length <= n; i++) points.push(polygon[(i + 1) % n]);
  return k.pathOf(points.map(place));
}
const seamX = (polygon, x) => seam(polygon, ([y, z]) => at([x, y, z]), (a, b) => [0, a, b]);
const seamY = (polygon, y) => seam(polygon, ([x, z]) => at([x, y, z]), (a, b) => [a, 0, b]);
const hole = (d) => `<path class="nc-hole" d="${d}"/>`;
const mark = (d, tone = "lo") => `<path class="nc-mark" data-tone="${tone}" d="${d}"/>`;
const sweep = (points) => k.pathOf(G.hullOf(points.map(at)), true);

// ---- the wall plate with a duplex socket (the only piece of wall the figure needs) --------------------------
function room() {
  const out = [`<path class="iso-halo" d="${k.haloOf({ x: -1, y: PLATE.y - PLATE.w / 2 + 4, w: 8, d: PLATE.w - 8, r: 2 }, PLATE.z - PLATE.h / 2 - 2, 0.1, P)}" style="filter:blur(5px)"/>`];
  const plate = rr(PLATE.y, PLATE.z, PLATE.w, PLATE.h, 4);
  out.push(S(prismX(plate, 0, PLATE.t), { tone: "mid", crease: "lo" }));
  out.push(L(onX(PLATE.t, rr(PLATE.y, PLATE.z, PLATE.w - 5, PLATE.h - 5, 2.5)), { tone: "faint" }));
  for (const zo of OUTLETS) {
    // Outlet face: a round-shouldered block with flat top and bottom, standing 0.6 proud of the plate.
    out.push(S(prismX(rr(PLATE.y, zo, 34, 29, 9, 6), PLATE.t, XW), { tone: "hi", crease: "lo" }));
    const zs = zo + SLOT_UP;
    out.push(hole(onX(XW, rr(PLATE.y + PITCH, zs, 1.9, 8.4, 0.5, 2)))); // neutral: the taller slot
    out.push(hole(onX(XW, rr(PLATE.y - PITCH, zs, 1.9, 7, 0.5, 2)))); // hot
    out.push(hole(onX(XW, [...circle(PLATE.y, zo - 8.6, 2.5, 14).filter(([, z]) => z <= zo - 7.6), [PLATE.y - 2.3, zo - 7.6], [PLATE.y + 2.3, zo - 7.6]].sort((a, b) => Math.atan2(a[1] - (zo - 8.9), a[0] - PLATE.y) - Math.atan2(b[1] - (zo - 8.9), b[0] - PLATE.y))))); // ground: a D
  }
  // Centre screw: a slotted head between the two outlets.
  out.push(S(prismX(circle(PLATE.y, PLATE.z, 2.3, 18), PLATE.t, PLATE.t + 0.7), { tone: "mid", crease: "none" }));
  out.push(mark(onX(PLATE.t + 0.7, [[PLATE.y - 1.5, PLATE.z - 0.9], [PLATE.y + 1.5, PLATE.z + 0.9]], false), "mid"));
  return out.join("");
}

// ---- the charger (built at rest on the desk, moved as one group) ------------------------------
const bodyPolygon = rr(YC, ZC, BODY.w, BODY.h, BODY.r, 5);
function charger() {
  const out = [];
  const x1 = BODY.x + BODY.len;
  const face = YC + BODY.w / 2;
  const seams = [BODY.x + 6.5, x1 - 3].map((x) => L(seamX(bodyPolygon, x), { tone: x === x1 - 3 ? "faint" : "lo" })).join("");
  out.push(S(prismX(bodyPolygon, BODY.x, x1), { tone: "hi", crease: "lo", inner: seams }));
  // Port face: an inset fascia line, the USB-C mouth with its tongue.
  out.push(L(onX(x1, rr(YC, ZC, BODY.w - 7, BODY.h - 7, 3.5)), { tone: "faint" }));
  out.push(L(onX(x1, rr(YC, ZC, 11.4, 5.4, 2.7)), { tone: "lo" }));
  out.push(hole(onX(x1, rr(YC, ZC, 9, 3.1, 1.55))));
  out.push(mark(onX(x1, [[YC - 3.1, ZC], [YC + 3.1, ZC]], false), "paper"));
  // Status light on the big face, by the port end.
  const led = [x1 - 8, ZC + 12.5];
  out.push(L(onY(face, circle(led[0], led[1], 2.2)), { tone: "lo" }));
  out.push(`<path class="nc-lens" d="${onY(face, circle(led[0], led[1], 1.35))}"/>`);
  out.push(`<path class="nc-led" data-part="led" opacity="0" d="${onY(face, circle(led[0], led[1], 1.35))}"/>`);
  // The one engraved label.
  out.push(k.faceTextSvg(k.sideMatrix([BODY.x + 12, face], ZC - 3, P, "left"), "65W", { size: 6.2, tone: "mid" }));
  return out.join("");
}

// ---- the tablet -------------------------------------------------------------------------------
function tablet() {
  const out = [`<path class="iso-halo" d="${k.haloOf(k.insetPlan(TAB, 2), 0, 0.1, P)}" style="filter:blur(4px)"/>`];
  const glass = k.insetPlan(TAB, 4.5);
  out.push(S(k.slabOf(TAB, 0, TAB_H, P, 6, 0.7), { tone: "mid", crease: "lo", inner: L(k.sideSeam(TAB, 1.3, P, 6), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(TAB, 1.4), TAB_H, P, 6), { tone: "faint" }));
  out.push(S(k.slabOf(glass, TAB_H, 0.3, P, 5), { tone: "lo", flat: true }));
  // Front camera at the far short edge.
  out.push(L(k.ring(PORT_B[0], TAB.y + 2.4, 1, TAB_H, P, 12), { tone: "lo" }));
  out.push(D([at([PORT_B[0], TAB.y + 2.4, TAB_H])], { size: 0.45, tone: "hi" }));
  // Battery gauge drawn on the screen: outline, cap, and the bar the page fills.
  const cell = { x: BAR.x0 - 3, y: BAR.y0 - 3, w: BAR.x1 - BAR.x0 + 6, d: BAR.y1 - BAR.y0 + 6, r: 3 };
  out.push(L(k.planOutline(cell, BAR.z, P, 5), { tone: "hi" }));
  out.push(L(k.onTop([[cell.x + cell.w, -15.5], [cell.x + cell.w + 2.6, -15.5], [cell.x + cell.w + 2.6, -8.5], [cell.x + cell.w, -8.5]], BAR.z, P), { tone: "hi" }));
  out.push(`<path class="nc-bar" data-part="bar" d=""/>`);
  // Charging bolt beside the gauge; the page fades it in once both ends are plugged.
  const bolt = [[122, -19], [116, -11], [119.5, -11], [117, -5], [123.5, -13.5], [120, -13.5]];
  out.push(`<path class="nc-bolt" data-part="bolt" opacity="0" d="${k.onTop(bolt, BAR.z, P, true)}"/>`);
  // Buttons on the long edge that faces us, port and speaker holes on the near short edge.
  const edge = TAB.x + TAB.w;
  for (const [y, d] of [[-56, 8], [-42, 7], [-33, 7]]) out.push(S(k.slabOf({ x: edge, y, w: 1.1, d, r: 0.4 }, 2.5, 2.2, P, 2), { tone: "mid", crease: "none" }));
  out.push(L(onY(PORT_B[1], rr(PORT_B[0], PORT_B[2], 11, 4.8, 2.4)), { tone: "faint" }));
  out.push(hole(onY(PORT_B[1], rr(PORT_B[0], PORT_B[2], 9, 3.1, 1.55))));
  out.push(D([-27, -23.5, -20, -16.5, 16.5, 20, 23.5, 27].map((dx) => at([PORT_B[0] + dx, PORT_B[1], PORT_B[2]])), { size: 0.5, tone: "hi" }));
  return out.join("");
}

// ---- the two USB-C plugs (built seated; the tongue is a separate, clipped group) ---------------
const tongueOf = (c0, c1) => rr(c0, c1, 8.3, 2.4, 1.2, 3);
const shellOf = (c0, c1) => rr(c0, c1, 12, 6.5, 2.6, 4);
const RELIEF = [[12.5, 15, 8.4, 5.4, 2.2], [15, 17.5, 7, 4.8, 2.1], [17.5, 20, 5.6, 4.2, 2]];
function plug(prism, seamOf, face, c0, c1) {
  const shell = shellOf(c0, c1);
  const out = [S(prism(shell, face, face + 12.5), { tone: "hi", crease: "lo", inner: L(seamOf(shell, face + 2.4), { tone: "lo" }) + L(seamOf(shell, face + 10.6), { tone: "faint" }) })];
  for (const [from, to, w, h, r] of RELIEF) out.push(S(prism(rr(c0, c1, w, h, r, 3), face + from, face + to), { tone: "hi", crease: "lo" }));
  return out.join("");
}
const tongue = (prism, face, c0, c1) => S(prism(tongueOf(c0, c1), face - 6.7, face + 0.3), { tone: "mid", crease: "lo" });
// A prism sliding into a face is hidden behind it: clip the moving part to the sweep of its own
// cross-section on our side of the face (exact for a convex prism).
const clipX = (polygon, x, reach) => sweep([...polygon.map(([y, z]) => [x, y, z]), ...polygon.map(([y, z]) => [x + reach, y, z])]);
const clipY = (polygon, y, reach) => sweep([...polygon.map(([x, z]) => [x, y, z]), ...polygon.map(([x, z]) => [x, y + reach, z])]);

const bladeY = [YC - PITCH, YC + PITCH]; // far one first
const slot = (y) => rr(y, ZS, BLADE.thick * 2 + 0.3, BLADE.half * 2 + 0.3, 0.1, 1);
const bladeMarkup = (index) =>
  `<g data-part="blade${index}" class="iso-solid"><path class="iso-fill"/><path class="iso-top"/><path class="iso-shade" data-shade="1"/><path class="iso-line iso-crease" data-tone="lo"/><path class="nc-mark" data-tone="mid"/><path class="iso-line iso-edge" data-tone="hi"/></g>`;

const CSS = `<style>
.nc-hole{fill:var(--anatomy-mid);stroke:var(--anatomy-hi);stroke-width:.5;stroke-linejoin:round}
.nc-mark{fill:none;stroke:var(--anatomy-lo);stroke-width:.6;stroke-linecap:round;stroke-linejoin:round}
.nc-mark[data-tone="mid"]{stroke:var(--anatomy-mid)}
.nc-mark[data-tone="paper"]{stroke:var(--anatomy-paper);stroke-width:.7}
.nc-lens{fill:var(--anatomy-shade-0);stroke:var(--anatomy-mid);stroke-width:.5}
.nc-led{fill:var(--anatomy-green);stroke:var(--anatomy-green);stroke-width:1.6;stroke-opacity:.28}
.nc-bar{fill:var(--anatomy-lit);stroke:none}
.nc-bolt{fill:var(--anatomy-hi);stroke:none}
.nc-cable{fill:none;stroke-linecap:round;stroke-linejoin:round}
.nc-cable[data-layer="edge"]{stroke:var(--anatomy-hi);stroke-width:4.5}
.nc-cable[data-layer="body"]{stroke:var(--anatomy-paper);stroke-width:3.3}
.nc-cable[data-layer="shade"]{stroke:var(--anatomy-shade-0);stroke-width:1.1}
</style>`;

const body = [
  CSS,
  `<defs><clipPath id="nc-slot0"><path d="${clipX(slot(bladeY[0]), XW, 70)}"/></clipPath><clipPath id="nc-slot1"><path d="${clipX(slot(bladeY[1]), XW, 70)}"/></clipPath>` +
    `<clipPath id="nc-port-a"><path d="${clipX(tongueOf(YC, ZS), XP, 60)}"/></clipPath><clipPath id="nc-port-b"><path d="${clipY(tongueOf(PORT_B[0], PORT_B[2]), PORT_B[1], 60)}"/></clipPath></defs>`,
  room(),
  `<path class="iso-halo" data-part="shadow" d="${k.haloOf({ x: BODY.x + 2, y: YC - BODY.w / 2 + 3, w: BODY.len - 4, d: BODY.w - 6, r: 4 }, 0, 0.1, P)}" style="filter:blur(4px)"/>`,
  `<g data-part="clip0">${bladeMarkup(0)}</g><g data-part="clip1">${bladeMarkup(1)}</g>`,
  `<g data-part="charger">${charger()}</g>`,
  tablet(),
  `<g clip-path="url(#nc-port-b)"><g data-part="tongueB">${tongue(prismY, PORT_B[1], PORT_B[0], PORT_B[2])}</g></g>`,
  `<g data-part="plugB">${plug(prismY, seamY, PORT_B[1], PORT_B[0], PORT_B[2])}</g>`,
  `<g data-part="clipA"><g data-part="tongueA">${tongue(prismX, XP, YC, ZS)}</g></g>`,
  `<g data-part="plugA">${plug(prismX, seamX, XP, YC, ZS)}</g>`,
  `<path class="nc-cable" data-layer="edge" data-part="cable0" d=""/><path class="nc-cable" data-layer="body" data-part="cable1" d=""/><path class="nc-cable" data-layer="shade" data-part="cable2" d=""/>`,
];

// ---- what runs in the page ---------------------------------------------------------------------
/* eslint-disable no-undef */
function live(v, t, step) {
  const P = C.P;
  const part = (name) => ((C.parts ??= {})[name] ??= svg.querySelector('[data-part="' + name + '"]'));
  const ease = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
  const set = (name, attribute, value) => { const key = name + attribute; if ((C.last ??= {})[key] !== value) { C.last[key] = value; part(name).setAttribute(attribute, value); } };
  C.calm ??= matchMedia("(prefers-reduced-motion: reduce)");
  if (C.step !== step) { C.since = C.step === undefined ? t - 0.9 : t; C.step = step; }
  const held = t - C.since;

  // Charger: rise off the desk and line up with the slots, then push in.
  const rise = ease(v.inWall / 0.6), push = ease((v.inWall - 0.6) / 0.4);
  const off = [C.preX * rise + (C.wall[0] - C.preX) * push, 0, C.wall[2] * rise];
  set("charger", "transform", translateAlong(P, off));
  const shade = (0.32 * (1 - rise)).toFixed(3);
  if (C.shade !== shade) { C.shade = shade; part("shadow").style.opacity = shade; }
  set("led", "opacity", (v.led * ease((v.inWall - 0.9) / 0.1)).toFixed(3));

  // Prongs: on step 1 they fold away, wait, then swing out. Two small blades rebuilt from the angle.
  let out = v.prongs;
  if (step === 0 && !C.calm.matches) out *= held < 0.9 ? 1 - ease(held / 0.9) : ease((held - 1.5) / 1.2);
  const bladeKey = out.toFixed(4) + "|" + off[0].toFixed(2) + "|" + off[2].toFixed(2);
  if (C.bladeKey !== bladeKey) {
    C.bladeKey = bladeKey;
    const angle = (out * Math.PI) / 2, sin = Math.sin(angle), cos = Math.cos(angle);
    const hullOf = (points) => {
      const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
      return [...half(sorted), ...half(sorted.reverse())];
    };
    C.bladeY.forEach((y, index) => {
      // (u, h) in the blade: u along its length from the pivot, h across its width.
      const place = ([u, h], side) => iso([C.pivot[0] + off[0] - sin * u - cos * h, y + side * C.blade.thick, C.pivot[1] + off[2] - cos * u + sin * h], P);
      const near = C.blade.shape.map((point) => place(point, 1));
      const hull = pathOf(hullOf([...near, ...C.blade.shape.map((point) => place(point, -1))]), true);
      const group = part("blade" + index).children;
      group[0].setAttribute("d", hull);
      group[1].setAttribute("d", hull);
      group[2].setAttribute("d", pathOf(near, true));
      group[3].setAttribute("d", pathOf(near, true));
      group[4].setAttribute("d", pathOf(C.blade.hole.map((point) => place(point, 1)), true));
      group[5].setAttribute("d", hull);
    });
  }
  // Inside the wall the blades are hidden: clip them to our side of their slots while pushing in.
  const inSlots = v.inWall > 0.6 ? "1" : "0";
  if (C.inSlots !== inSlots) { C.inSlots = inSlots; [0, 1].forEach((index) => (inSlots === "1" ? part("clip" + index).setAttribute("clip-path", "url(#nc-slot" + index + ")") : part("clip" + index).removeAttribute("clip-path"))); }

  // Plug A: off the desk to a point in front of the port, then straight in. Plug B: straight in, a beat later.
  const lift = ease(v.plugA / 0.65), seat = ease((v.plugA - 0.65) / 0.35);
  const offA = [C.aRest[0] + (16 - C.aRest[0]) * lift - 16 * seat, C.aRest[1] * (1 - lift), C.aRest[2] * (1 - lift)];
  const moveA = translateAlong(P, offA);
  set("tongueA", "transform", moveA);
  set("plugA", "transform", moveA);
  const inPort = v.plugA > 0.65 && v.inWall > 0.995 ? "1" : "0";
  if (C.inPort !== inPort) { C.inPort = inPort; if (inPort === "1") part("clipA").setAttribute("clip-path", "url(#nc-port-a)"); else part("clipA").removeAttribute("clip-path"); }
  const outB = C.bOut * (1 - ease((v.plugB - 0.45) / 0.55));
  const moveB = translateAlong(P, [0, outB, 0]);
  set("tongueB", "transform", moveB);
  set("plugB", "transform", moveB);

  // Cable: a smooth curve through waypoints that go from "lying on the desk" to "hanging from the charger".
  const cableKey = offA.map((n) => n.toFixed(2)).join() + "|" + outB.toFixed(2);
  if (C.cableKey !== cableKey) {
    C.cableKey = cableKey;
    const a = [C.aSeat[0] + offA[0], C.aSeat[1] + offA[1], C.aSeat[2] + offA[2]];
    const b = [C.bSeat[0], C.bSeat[1] + outB, C.bSeat[2]];
    const mids = C.rest.map((from, i) => { const to = C.hung[i]; const slide = (outB - C.bOut * (1 - lift)) * C.followB[i]; return [from[0] + (to[0] - from[0]) * lift, from[1] + (to[1] - from[1]) * lift + slide, from[2] + (to[2] - from[2]) * lift]; });
    const droop = 1.2 * lift;
    const through = [[b[0], b[1] - 8, b[2]], b, [b[0], b[1] + 6, b[2] - 0.8], ...mids, [a[0] + 7, a[1], a[2] - droop], a, [a[0] - 8, a[1], a[2]]];
    const points = [];
    for (let i = 1; i < through.length - 2; i++) {
      const [p0, p1, p2, p3] = [through[i - 1], through[i], through[i + 1], through[i + 2]];
      for (let s = 0; s < 8; s++) {
        const u = s / 8, u2 = u * u, u3 = u2 * u;
        points.push(iso([0, 1, 2].map((n) => 0.5 * (2 * p1[n] + (p2[n] - p0[n]) * u + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * u2 + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * u3)), P));
      }
    }
    points.push(iso(a, P));
    const d = pathOf(points);
    part("cable0").setAttribute("d", d);
    part("cable1").setAttribute("d", d);
    part("cable2").setAttribute("d", pathOf(points.map(([x, y]) => [x + 0.5, y + 0.95])));
  }

  // Battery: fast at first, slower near the top, a short hold, then gently back to start again.
  let level = C.low;
  if (C.calm.matches) level = C.low + v.charge * 0.45;
  else if (v.charge > 0) {
    const phase = (held % 12) / 12;
    const filled = phase < 0.72 ? (1 - Math.exp((-3.2 * phase) / 0.72)) / (1 - Math.exp(-3.2)) : phase < 0.86 ? 1 : 1 - ease((phase - 0.86) / 0.14);
    level = C.low + v.charge * (1 - C.low) * (step === 3 ? filled : 0);
  }
  const x1 = C.bar.x0 + (C.bar.x1 - C.bar.x0) * level;
  set("bar", "d", onTop([[C.bar.x0, C.bar.y0], [x1, C.bar.y0], [x1, C.bar.y1], [C.bar.x0, C.bar.y1]], C.bar.z, P, true));
  set("bolt", "opacity", ease((v.plugA * v.plugB - 0.9) / 0.1).toFixed(3));
}
/* eslint-enable no-undef */
const source = live.toString();
const draw = source.slice(source.indexOf("{") + 1, source.lastIndexOf("}"));

const pose = (changes) => ({ prongs: 1, inWall: 0, plugA: 0, plugB: 0, led: 0, charge: 0, ...changes });

buildGuide({
  slug: "charger",
  fig: "Guide",
  title: "Nova Charge 65",
  label:
    "A Nova Charge 65 USB-C wall charger beside a wall socket, with a USB-C cable and a tablet lying on a desk. The charger's two flat prongs swing out, the charger goes into the socket and its small power light comes on, the cable is plugged into the charger and into the tablet, and a battery gauge on the tablet's screen fills, quickly at first and more slowly near the top.",
  caption:
    "Getting started with Nova Charge 65: unfold the two prongs, push the charger into a wall socket until the power light comes on, then join it to your device with the USB-C cable. It delivers up to 65 watts and eases off by itself as the battery fills.",
  keys: [
    { mark: "lit", label: "Battery level on the device" },
    { mark: "green", label: "Power light on the charger" },
  ],
  width: WIDTH,
  height: HEIGHT,
  body,
  steps: [
    { title: "Unfold the prongs", text: "Swing the two metal prongs out from the back of the charger until they click into place.", readout: "prongs out", pose: pose({}), alive: true },
    { title: "Plug it into the wall", text: "Push the charger into a wall socket. The small light on the charger comes on when it has power.", readout: "powered", pose: pose({ inWall: 1, led: 1 }) },
    { title: "Connect your device", text: "Plug the USB-C cable into the charger, then into your device. Either end of the cable fits either port.", readout: "connected", pose: pose({ inWall: 1, led: 1, plugA: 1, plugB: 1 }) },
    {
      title: "Charging",
      text: "The device shows that it is charging. Nova Charge 65 delivers up to sixty-five watts and slows down by itself as the battery fills. To unplug, pull the charger, not the cable.",
      readout: "charging",
      pose: pose({ inWall: 1, led: 1, plugA: 1, plugB: 1, charge: 1 }),
      alive: true,
    },
  ],
  consts: {
    P,
    wall: WALL_OFFSET,
    preX: PRE_X,
    pivot: [BODY.x + BLADE.half, ZC],
    bladeY,
    blade: {
      thick: BLADE.thick,
      shape: [[-BLADE.back, -BLADE.half], [BLADE.len - 1.6, -BLADE.half], [BLADE.len, -BLADE.half + 1.4], [BLADE.len, BLADE.half - 1.4], [BLADE.len - 1.6, BLADE.half], [-BLADE.back, BLADE.half]],
      hole: circle(BLADE.len - 4.2, 0, 1.3, 12),
    },
    aSeat: A_SEAT,
    aRest: A_REST.map((value, index) => value - A_SEAT[index]),
    bSeat: B_SEAT,
    bOut: B_OUT,
    rest: REST.map(([x, y, z], index) => [x, y - B_OUT * FOLLOW_B[index], z]),
    hung: HUNG,
    followB: FOLLOW_B,
    bar: BAR,
    low: 0.2,
  },
  draw,
});
