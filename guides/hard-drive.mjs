// Guide figure: "Nova Drive 2TB" portable hard drive, getting started.
// node guides/hard-drive.mjs  ->  web/public/guides/hard-drive.html
import { k, buildGuide } from "./lib.mjs";

const WIDTH = 600;
const HEIGHT = 380;

// ── World plan (units ≈ 0.8 mm; x, y on the desk, z up; the viewer sits at +x, +y) ──
const DRIVE = { x: -70, y: -45, w: 140, d: 90, r: 8 };
const FOOT = 0;
const RIM = 16; // top of the open tray
const WALL = 4;
const FLOOR = 6;
const INNER = k.insetPlan(DRIVE, WALL);

const HOST = { x: 18, y: -94, w: 28, d: 32, r: 4 };
const HOST_H = 7.4;

// Platter
const PC = [-22, 0];
const PR = 39;
const PZ = 10.7; // top face of the platter

// Actuator
const PV = [44, -20];
const ARM_L = 56; // pivot to head
const ARM_Z = 11.2;
const ARM_H = 1;
const ARM = [[-14, -7], [-14, 7], [2, 7], [54, 1.8], [54, -1.8], [2, -7]];
const HEAD = [[53, -2.3], [53, 2.3], [59, 2.3], [59, -2.3]];
const SLOT = [[10, 3.4], [10, -3.4], [34, 0]];
const reach = Math.hypot(PC[0] - PV[0], PC[1] - PV[1]);
const toward = Math.atan2(PC[1] - PV[1], PC[0] - PV[0]);
const angleFor = (radius) => toward - Math.acos((reach * reach + ARM_L * ARM_L - radius * radius) / (2 * reach * ARM_L));
const TH0 = angleFor(44); // parked on the ramp, clear of the disc
const TH1 = (angleFor(35) + angleFor(17)) / 2; // middle of the recorded band
const SWEEP = ((angleFor(17) - angleFor(35)) / 2) * 0.85;
const PARK = [PV[0] + Math.cos(TH0) * ARM_L, PV[1] + Math.sin(TH0) * ARM_L];
const RAMP = { x: PARK[0] - 3.2, y: PARK[1] - 4.2, w: 9.5, d: 10.5, r: 1 };

// USB-C: port on the +x short side of the drive, and on the laptop's right side
const PORT_D = { x: DRIVE.x + DRIVE.w, y: 21, z: 8.5 };
const PORT_H = { x: HOST.x + HOST.w, y: HOST.y + HOST.d / 2, z: 3.7 };
const OUT = 10; // how far a plug sits out when unplugged
const SHELL = 10;
const RELIEF = 4;
const BEND = { x: 108, r: 9 };
const CABLE_R = 1.5;

const P = k.fitProjection(
  [
    ...k.boxCorners(HOST, 0, HOST_H),
    ...k.boxCorners(DRIVE, 0, RIM),
    [BEND.x + CABLE_R, PORT_H.y, 0],
    [BEND.x + CABLE_R, PORT_D.y, 0],
  ],
  WIDTH,
  HEIGHT,
  { pad: 24 },
);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const halo = (plan, z, blur) => `<path class="iso-halo" d="${k.haloOf(plan, z, 0.6, P)}"${blur ? ` style="filter:blur(${blur}px)"` : ""}/>`;

// A stadium (slot) outline on a vertical face: plane "x" (x fixed, runs along y) or "y" (y fixed, runs along x).
function slotOn(plane, fixed, centre, z, half, r) {
  const points = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const along = centre + Math.sign(Math.cos(a) || 1) * (half - r) + Math.cos(a) * r;
    const up = z + Math.sin(a) * r;
    points.push(at(plane === "x" ? [fixed, along, up] : [along, fixed, up]));
  }
  return k.pathOf(points, true);
}

// A solid whose paths the page rewrites every frame (the arm turns about z, so it cannot be a transform).
const liveSolid = (name, { lit = false, tone = "hi" } = {}) =>
  `<g class="iso-solid"${lit ? ' data-lit=""' : ""} data-part="${name}"><path class="iso-fill"/>${[0, 1, 2, 3].map((n) => `<path class="iso-shade" data-shade="${n}"/>`).join("")}<path class="iso-top"/><path class="iso-line iso-crease" data-tone="faint"/><path class="iso-line iso-edge" data-tone="${tone}"/></g>`;

// The computer end: only a small block with the USB-C port the cable goes into.
function host() {
  const out = [halo(k.insetPlan(HOST, 1), 0, 6)];
  out.push(S(k.slabOf(HOST, 0, HOST_H, P, 5, 0.8), { tone: "mid", inner: L(k.sideSeam(HOST, 1.6, P, 5), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(HOST, 4), HOST_H, P, 4), { tone: "faint" }));
  const d = slotOn("x", PORT_H.x, PORT_H.y, PORT_H.z, 4, 1.25);
  out.push(`<path class="iso-shade" data-shade="0" d="${d}"/>`, L(d, { tone: "mid" }));
  return out.join("");
}

function driveBody() {
  const out = [halo(k.insetPlan(DRIVE, 1), 0, 6)];
  out.push(S(k.slabOf(DRIVE, FOOT, RIM - FOOT, P, 8, 0.8), { tone: "hi", crease: "lo", inner: L(k.sideSeam(DRIVE, 4.6, P, 8), { tone: "lo" }) }));
  // gasket groove and the four screw bosses on the rim
  const bosses = k.corners(DRIVE, 3.6);
  out.push(L(bosses.map(([x, y]) => k.ring(x, y, 1.3, RIM, P, 12)).join(""), { tone: "mid" }));
  out.push(D(bosses.map(([x, y]) => at([x, y, RIM])), { size: 0.4, tone: "lo" }));
  // USB-C port on the short side
  const port = slotOn("x", PORT_D.x, PORT_D.y, PORT_D.z, 4.2, 1.3);
  out.push(`<path class="iso-shade" data-shade="0" d="${port}"/>`, L(port, { tone: "hi" }));
  // status light on the front edge
  const lens = slotOn("y", DRIVE.y + DRIVE.d, 50, 8.5, 4.4, 1.1);
  out.push(`<path data-part="glow" d="${lens}" style="fill:var(--anatomy-green);stroke:var(--anatomy-green);stroke-width:5;stroke-linejoin:round;filter:blur(3px);opacity:0"/>`);
  out.push(`<path class="iso-fill" d="${lens}"/>`, `<path data-part="led" d="${lens}" style="fill:var(--anatomy-green);stroke:none;opacity:0"/>`, L(lens, { tone: "mid" }));
  return out.join("");
}

function mechanism() {
  const open = k.planOutline(INNER, RIM, P);
  const out = [];
  // inside walls (the two that face the viewer) and the floor, seen through the opening
  out.push(`<path class="iso-shade" data-shade="1" d="${open}"/>`);
  const back = [[INNER.x, INNER.y, RIM], [INNER.x + INNER.w, INNER.y, RIM], [INNER.x + INNER.w, INNER.y, FLOOR], [INNER.x, INNER.y, FLOOR]];
  out.push(`<path class="iso-shade" data-shade="3" d="${k.pathOf(back.map(at), true)}"/>`);
  out.push(`<path class="iso-top" d="${k.planOutline(INNER, FLOOR, P)}"/>`);
  out.push(L(k.planOutline(INNER, FLOOR, P), { tone: "lo" }));
  out.push(D(k.corners(INNER, 5).map(([x, y]) => at([x, y, FLOOR])), { size: 0.45 }));

  // spindle motor, platter, hub and clamp
  out.push(S(k.cylinder(PC[0], PC[1], 13, FLOOR, 3.4, P, 32), { tone: "mid" }));
  out.push(S(k.cylinder(PC[0], PC[1], PR, PZ - 1.2, 1.2, P, 88), { tone: "hi", crease: "lo" }));
  out.push(L(k.ring(PC[0], PC[1], 34.5, PZ, P, 72), { tone: "faint" }));
  out.push(L(k.ring(PC[0], PC[1], 15, PZ, P, 40), { tone: "lo" }));
  out.push(`<path data-part="marks" class="iso-line" data-tone="mid"/>`);
  out.push(S(k.cylinder(PC[0], PC[1], 10, PZ, 1.9, P, 40, 0.5), { tone: "hi", crease: "lo" }));
  out.push(L(k.ring(PC[0], PC[1], 7.4, PZ + 1.9, P, 32), { tone: "lo" }));
  out.push(L(k.ring(PC[0], PC[1], 2, PZ + 1.9, P, 14), { tone: "mid" }));
  out.push(D([0, 1, 2, 3, 4, 5].map((i) => at([PC[0] + Math.cos(i * 1.047 + 0.3) * 4.9, PC[1] + Math.sin(i * 1.047 + 0.3) * 4.9, PZ + 1.9])), { size: 0.42 }));

  // voice-coil magnet: lower yoke
  const yoke = { x: 50, y: -40, w: 15, d: 26, r: 3 };
  out.push(S(k.slabOf(yoke, FLOOR, 4.4, P, 4), { tone: "mid" }));
  // pivot bearing, flex bracket, parking ramp
  out.push(S(k.cylinder(PV[0], PV[1], 5, FLOOR, ARM_Z - FLOOR, P, 24), { tone: "mid" }));
  out.push(S(k.slabOf({ x: 50, y: -12, w: 5, d: 4, r: 0.8 }, FLOOR, 3, P, 2), { tone: "mid" }));
  out.push(S(k.slabOf(RAMP, FLOOR, PZ - FLOOR, P, 3, 0.4), { tone: "mid" }));
  out.push(L(k.lineOnTop([RAMP.x, RAMP.y + 3.5], [RAMP.x + RAMP.w, RAMP.y + 3.5], PZ, P) + k.lineOnTop([RAMP.x, RAMP.y + 7], [RAMP.x + RAMP.w, RAMP.y + 7], PZ, P), { tone: "faint" }));

  // controller board by the port: bridge chip, memory, regulator, flex connector, USB-C receptacle
  const board = { x: 34, y: 4, w: 32, d: 35, r: 1.5 };
  out.push(S(k.slabOf(board, FLOOR, 1, P, 3), { tone: "mid", crease: "none" }));
  out.push(D(k.corners(board, 2.4).map(([x, y]) => at([x, y, FLOOR + 1])), { size: 0.4 }));
  const chips = [
    { x: 38, y: 10, w: 11, d: 11, r: 0.6, h: 1.5 },
    { x: 52, y: 8.5, w: 5, d: 5, r: 0.5, h: 1.2 },
    { x: 46, y: 5, w: 9, d: 3, r: 0.5, h: 1.8 },
    { x: 57, y: 16.5, w: 9, d: 9, r: 0.8, h: 3.6 },
    { x: 38, y: 26, w: 8, d: 10, r: 0.6, h: 1.5 },
    { x: 50, y: 30, w: 4, d: 6, r: 0.5, h: 1.2 },
  ].sort((a, b) => a.x + a.y - b.x - b.y);
  for (const chip of chips) out.push(S(k.slabOf(chip, FLOOR + 1, chip.h, P, 2, chip.w > 8 ? 0.4 : 0), { tone: chip.h > 3 ? "hi" : "mid" }));
  out.push(D([at([43.5, 15.5, FLOOR + 2.5]), at([42, 31, FLOOR + 2.5])], { size: 0.5, tone: "lo" }));
  // flex cable from the arm's bracket to the board
  out.push(k.wireSvg(at([52.5, -10, FLOOR + 3]), at([50.5, 6.5, FLOOR + 2.8]), { via: [at([52.5, 0, FLOOR + 1.4])], tone: "mid", size: 0.9 }));

  // the actuator: arm, lightening slot and head are rewritten by the page as the arm turns
  out.push(liveSolid("arm", { lit: true }));
  out.push(`<path data-part="slot" class="iso-line" data-tone="lit"/>`);
  out.push(liveSolid("head", { lit: true }));
  out.push(S(k.cylinder(PV[0], PV[1], 4.4, ARM_Z + ARM_H, 1.4, P, 24, 0.4), { tone: "hi", crease: "lo" }));
  out.push(L(k.ring(PV[0], PV[1], 2, ARM_Z + ARM_H + 1.4, P, 12), { tone: "mid" }));
  out.push(D([at([PV[0], PV[1], ARM_Z + ARM_H + 1.4])], { size: 0.5, tone: "hi" }));

  // magnet: two spacers and the top plate the coil swings under
  for (const [x, y] of byDepth([[53, -37.5], [62.5, -16.5]])) out.push(S(k.cylinder(x, y, 1.6, FLOOR + 4.4, 2.6, P, 10), { tone: "mid", crease: "none" }));
  out.push(S(k.slabOf(yoke, FLOOR + 7, 1.6, P, 4, 0.4), { tone: "mid" }));
  out.push(D([at([53, -37.5, FLOOR + 8.6]), at([62.5, -16.5, FLOOR + 8.6])], { size: 0.45 }));

  return [
    `<clipPath id="hd-open"><path d="${open}"/></clipPath>`,
    `<g clip-path="url(#hd-open)">${out.join("")}</g>`,
    L(open, { tone: "hi" }),
  ].join("");
}

// A USB-C plug built in its seated position, pointing into a +x face at (x, y, z).
function plug(port, name) {
  const tongue = { x: port.x - 8, y: port.y - 3, w: 8, d: 6, r: 0.6 };
  const guard = { x: port.x, y: port.y - 3.5, w: OUT + 12, d: 7, r: 0 };
  const shell = { x: port.x, y: port.y - 5.5, w: SHELL, d: 11, r: 1.6 };
  const relief = { x: port.x + SHELL, y: port.y - 3.3, w: RELIEF, d: 6.6, r: 1.2 };
  return [
    // the metal tongue is hidden by the port once it is inside, so it is clipped to the space in front of the face
    `<clipPath id="hd-${name}"><path d="${k.slabOf(guard, port.z - 1, 2, P, 1).fill}"/></clipPath>`,
    `<g clip-path="url(#hd-${name})"><g data-part="tongue-${name}">${S(k.slabOf(tongue, port.z - 0.7, 1.4, P, 2), { tone: "hi" })}</g></g>`,
    `<g data-part="plug-${name}">`,
    S(k.slabOf(shell, port.z - 2.8, 5.6, P, 3, 0.5), { tone: "hi", crease: "lo" }),
    L(k.planOutline(k.insetPlan(shell, 2.4), port.z + 2.8, P, 3), { tone: "faint" }),
    S(k.slabOf(relief, port.z - 2, 4, P, 3), { tone: "mid" }),
    `</g>`,
  ].join("");
}

const scale = k.cameraOf(P).k;
const cableWidth = CABLE_R * 2 * scale;
const cable = [
  `<path data-part="cable-edge" style="fill:none;stroke:var(--anatomy-hi);stroke-width:${(cableWidth + 1.3).toFixed(2)};vector-effect:none;stroke-linejoin:round;stroke-linecap:butt"/>`,
  `<path data-part="cable-body" style="fill:none;stroke:var(--anatomy-shade-1);stroke-width:${cableWidth.toFixed(2)};vector-effect:none;stroke-linejoin:round;stroke-linecap:butt"/>`,
  `<path data-part="cable-shine" style="fill:none;stroke:var(--anatomy-top);stroke-width:${(cableWidth * 0.34).toFixed(2)};vector-effect:none;stroke-linejoin:round;stroke-linecap:butt"/>`,
].join("");

const steps = [
  {
    title: "Connect the cable to the drive",
    text: "Push the USB-C cable into the port on the short side of the drive until it clicks.",
    readout: "cable to drive",
    pose: { plugDrive: 1, plugHost: 0, spin: 0, arm: 0, led: 0 },
  },
  {
    title: "Plug it into your computer",
    text: "Plug the other end into a USB-C port on your computer. The drive takes its power from the computer, so there is no power button.",
    readout: "powered",
    pose: { plugDrive: 1, plugHost: 1, spin: 1, arm: 0, led: 1 },
    alive: true,
  },
  {
    title: "Wait for the steady light",
    text: "A steady light means the drive is ready and it appears as Nova Drive on your computer. A blinking light means it is reading or writing.",
    readout: "ready",
    pose: { plugDrive: 1, plugHost: 1, spin: 1, arm: 1, led: 1 },
    alive: true,
  },
  {
    title: "Eject before you unplug",
    text: "Choose Eject on your computer first. The head parks, the disc stops and the light goes off. Then pull the cable out.",
    readout: "safe to unplug",
    pose: { plugDrive: 0, plugHost: 0, spin: 0, arm: 0, led: 0 },
  },
];

const consts = {
  P,
  PC,
  PR,
  PZ,
  PV,
  ARM,
  HEAD,
  SLOT,
  ARM_Z,
  ARM_H,
  HEAD_Z: PZ + 0.1,
  HEAD_H: 1.7,
  TH0,
  TH1,
  SWEEP,
  OUT,
  BEND,
  CABLE_Z: CABLE_R,
  D: [PORT_D.x + SHELL + RELIEF, PORT_D.y, PORT_D.z],
  H: [PORT_H.x + SHELL + RELIEF, PORT_H.y, PORT_H.z],
};

const draw = `
  const part = (name) => (C.parts ??= {})[name] ??= svg.querySelector('[data-part="' + name + '"]');
  const ease = (from, to, x) => { const u = Math.min(1, Math.max(0, (x - from) / (to - from))); return u * u * (3 - 2 * u); };
  const dt = Math.min(Math.max(t - (C.then ?? t), 0), 0.05);
  C.then = t;

  // Plugs. On "eject" the cable waits until the disc has all but stopped.
  const wait = step === 3 ? 1 - ease(0.02, 0.3, v.spin) : 1;
  const outD = (1 - v.plugDrive) * wait * C.OUT;
  const outH = (1 - v.plugHost) * wait * C.OUT;
  const moveD = translateAlong(C.P, [outD, 0, 0]);
  const moveH = translateAlong(C.P, [outH, 0, 0]);
  part("plug-d").setAttribute("transform", moveD);
  part("tongue-d").setAttribute("transform", moveD);
  part("plug-h").setAttribute("transform", moveH);
  part("tongue-h").setAttribute("transform", moveH);

  // The cable is one run: out of the drive's plug, round on the mat, back to the computer's plug.
  const route = [];
  const from = [C.D[0] + outD, C.D[1], C.D[2]], to = [C.H[0] + outH, C.H[1], C.H[2]];
  const cx = C.BEND.x - C.BEND.r, r = C.BEND.r, low = C.CABLE_Z;
  for (let i = 0; i <= 10; i++) { const u = i / 10; route.push([from[0] + (cx - from[0]) * u, from[1], from[2] + (low - from[2]) * ease(0, 1, u)]); }
  for (let i = 1; i <= 8; i++) { const a = Math.PI / 2 * (1 - i / 8); route.push([cx + Math.cos(a) * r, from[1] - r + Math.sin(a) * r, low]); }
  for (let i = 1; i <= 8; i++) { const a = -Math.PI / 2 * (i / 8); route.push([cx + Math.cos(a) * r, to[1] + r + Math.sin(a) * r, low]); }
  for (let i = 1; i <= 8; i++) { const u = i / 8; route.push([cx + (to[0] - cx) * u, to[1], low + (to[2] - low) * ease(0, 1, u)]); }
  const run = pathOf(route.map((point) => iso(point, C.P)));
  part("cable-edge").setAttribute("d", run);
  part("cable-body").setAttribute("d", run);
  part("cable-shine").setAttribute("d", run);

  // Power: nothing happens until the plug is home in the computer.
  const power = ease(0.7, 1, v.plugHost);
  C.turn = ((C.turn ?? 0.5) + v.spin * power * dt * 2.4) % (Math.PI * 2);
  const [px, py] = C.PC;
  let marks = "";
  for (let i = 0; i < 3; i++) {
    const a = C.turn + i * 2.0944, c = Math.cos(a), s = Math.sin(a);
    marks += lineOnTop([px + c * C.PR, py + s * C.PR], [px + c * 34.5, py + s * 34.5], C.PZ, C.P);
  }
  marks += lineOnTop([px + Math.cos(C.turn + 1) * 9, py + Math.sin(C.turn + 1) * 9], [px + Math.cos(C.turn + 1) * 15, py + Math.sin(C.turn + 1) * 15], C.PZ, C.P);
  part("marks").setAttribute("d", marks);

  // The arm leaves the ramp only at speed, then sweeps slowly across the recorded band.
  const angle = C.TH0 + (C.TH1 - C.TH0) * v.arm + v.arm * v.arm * Math.sin(t * 0.9) * C.SWEEP;
  const c = Math.cos(angle), s = Math.sin(angle);
  const place = ([u, w]) => [C.PV[0] + c * u - s * w, C.PV[1] + s * u + c * w];
  const write = (group, paths) => {
    const nodes = group.children;
    nodes[0].setAttribute("d", paths.fill);
    for (let i = 0; i < 4; i++) nodes[1 + i].setAttribute("d", paths.shades[i] || "");
    nodes[5].setAttribute("d", paths.top);
    nodes[6].setAttribute("d", paths.crease || "");
    nodes[7].setAttribute("d", paths.outline);
  };
  write(part("arm"), extrude(C.ARM.map(place), C.ARM_Z, C.ARM_H, C.P));
  write(part("head"), extrude(C.HEAD.map(place), C.HEAD_Z, C.HEAD_H, C.P));
  part("slot").setAttribute("d", onTop(C.SLOT.map(place), C.ARM_Z + C.ARM_H, C.P, true));

  // Status light: steady when ready, blinking while the head is on its way out.
  const seeking = step === 2 && v.arm > 0.03 && v.arm < 0.96;
  const light = v.led * power * (seeking ? 0.55 + 0.45 * Math.sin(t * 13) : 1);
  part("led").style.opacity = light.toFixed(3);
  part("glow").style.opacity = (light * 0.45).toFixed(3);
`;

buildGuide({
  slug: "hard-drive",
  fig: "Guide",
  title: "Nova Drive 2TB",
  label:
    "A Nova Drive 2TB portable hard drive with its lid off, so the disc, the actuator arm with its head, the parking ramp, the magnet and the small controller board show. A USB-C cable runs from the port on the drive's short side round to the USB-C port of a computer, drawn as a small block. Four steps: the cable goes into the drive, then into the computer; the light comes on, the disc spins up and the arm swings out over it; on eject the arm parks, the disc stops, the light goes off and the cable comes out.",
  caption:
    "The Nova Drive with its lid off. It has no power button: the computer powers it through the USB-C cable. The disc spins up first, and only then does the arm carry the head out over it, so wait for the steady light before you use it, and eject before you unplug so the head is back on its ramp.",
  keys: [
    { mark: "lit", label: "Arm and head: parked on the ramp until the disc is up to speed" },
    { mark: "green", label: "Status light" },
  ],
  width: WIDTH,
  height: HEIGHT,
  body: [host(), plug(PORT_H, "h"), driveBody(), mechanism(), plug(PORT_D, "d"), cable],
  steps,
  consts,
  draw,
});
