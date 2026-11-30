/**
 * Deck: six interface cards lying on a base, the way the support page shows
 * what the agent sends. The card under the pointer rises off the base; its
 * neighbours rise less, staggered outwards from it. Each card carries the
 * marks of what it shows: a route for an order, clock dots for times, a
 * stepped line for a guide. The slider is the stagger, in ms.
 */
const {
  Cam, clamp, facing, fit, proj, rings, prism, rrect, ringAt, poly, seg, open,
  tween, tset, tval, tdone, disposer, mk, put, solid, flatDot, place, pointer, register, reflect,
} = HL;

const N = 6, W = 30, D = 44, GAP = 9, T = 2.4, LIFT = 34;
const NAMES = ["order", "product", "slots", "return", "guide", "case"];
// rest heights: a gentle wave, not a flat row (rule 05)
const REST = [1, 3, 7, 4, 2, 1];
const X0 = -8, X1 = N * W + (N - 1) * GAP + 8, Y0 = -8, Y1 = D + 8;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let stag = value;
  const C = Cam(45, 0.5, 1.4);
  fit(C, [[X0, Y0, 0], [X1, Y1, -6], [X1, Y0, 0], [X0, Y1, 0], [X1, Y0, LIFT + 14], [X0, Y0, LIFT + 14]], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  // the base the cards lie on: one low slab
  const [bOut, bIn] = rings(X0, Y0, X1, Y1, 8, 1.6);
  reflect(svg, g, P, front, bOut, -6, 12);
  put(solid(g), prism(P, front, bOut, bIn, -6, 0));
  mk("path", { d: open(ringAt(P, rrect(X0 + 5, Y0 + 5, X1 - 5, Y1 - 5, 5, 5), 0)), class: "nf lo" }, g);

  const cards = [];
  for (let i = 0; i < N; i++) {
    const x0 = i * (W + GAP), [ring, inner] = rings(x0, 0, x0 + W, D, 4, 1.4);
    const grp = mk("g", {}, g), s = solid(grp);
    const marks = mk("path", { class: "nf lo" }, grp);
    const dots = [0, 1, 2].map(() => mk("circle", { r: 1.25, class: "dot off" }, grp));
    cards.push({ x0, ring, inner, grp, s, marks, dots, z: tween(REST[i]) });
  }

  /** What each card shows, drawn on its top at height z: three marks the object would really have. */
  function face(i, z) {
    const { x0 } = cards[i], at = (u, v) => P(x0 + u, v, z + T);
    const lines = [seg(at(5, 8), at(W - 5, 8))];
    let pts;
    if (i === 0) { lines.push(seg(at(6, 26), at(W - 6, 26))); pts = [[6, 26], [W / 2, 26], [W - 6, 26]]; }
    else if (i === 1) { lines.push(open(ringAt(P, rrect(x0 + 5, 13, x0 + W - 5, 30, 3, 4), z + T))); pts = [[8, 36], [W / 2, 36], [W - 8, 36]]; }
    else if (i === 2) { pts = [[8, 22], [W / 2, 22], [W - 8, 22]]; lines.push(seg(at(5, 32), at(W - 5, 32))); }
    else if (i === 3) { lines.push(seg(at(5, 18), at(W - 9, 18)), seg(at(5, 26), at(W - 13, 26))); pts = [[W - 7, 36], [W - 7, 36], [W - 7, 36]]; }
    else if (i === 4) { lines.push(open([at(5, 34), at(12, 34), at(12, 24), at(19, 24), at(19, 14), at(W - 5, 14)])); pts = [[5, 34], [12, 24], [19, 14]]; }
    else { lines.push(seg(at(5, 16), at(W - 5, 16)), seg(at(5, 22), at(W - 10, 22))); pts = [[8, 34], [8, 34], [8, 34]]; }
    return { lines: lines.join(""), pts: pts.map(([u, v]) => at(u, v)) };
  }

  let last = [];
  function draw(i, z) {
    if (last[i] === z) return;
    last[i] = z;
    const cd = cards[i];
    put(cd.s, prism(P, front, cd.ring, cd.inner, z, z + T));
    const f = face(i, z);
    cd.marks.setAttribute("d", f.lines);
    cd.dots.forEach((el, k) => place(el, f.pts[k]));
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    cards.forEach((cd, i) => { draw(i, tval(cd.z, now)); if (!tdone(cd.z, now)) moving = true; });
    return moving;
  });
  bag.add(B.unregister);

  // hit: the card whose REST centre is nearest the pointer's screen x (rule 01, a single row)
  const centres = cards.map((cd, i) => P(cd.x0 + W / 2, D / 2, REST[i])[0]);
  const hit = ([x, y]) => {
    if (y < 40 || y > 290) return -1;
    let best = -1, bd = 1e9;
    centres.forEach((cx, i) => { const d = Math.abs(cx - x); if (d < bd) { bd = d; best = i; } });
    return bd < 34 ? best : -1;
  };

  let act = -2;
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : Math.max(act, 0);
    act = a;
    cards.forEach((cd, i) => {
      const d = Math.abs(i - from);
      const to = a < 0 ? REST[i] : i === a ? LIFT : clamp(REST[i] + (LIFT - REST[i]) * (d === 1 ? 0.35 : 0), 0, LIFT);
      tset(cd.z, to, now, d * stag);
      const on = a < 0 ? i === 2 : i === a; // at rest the times card carries the bright edge
      cd.s.sil.classList.toggle("hi", on);
      cd.dots.forEach((el) => { el.classList.toggle("off", !on); el.classList.toggle("m", false); });
    });
    read.textContent = a < 0 ? "rest" : NAMES[a];
    B.wake();
  }
  setActive(-1);

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());
  return { set: (v) => { stag = v; }, destroy: bag.dispose };
}

hairline({
  name: "deck",
  means: "Six interface cards on a base: the one the agent sends rises, and its neighbours follow it up in turn.",
  rules: [1, 2, 5, 8],
  range: [0, 40, 90],
  tour: [[120, 150], [210, 130], [300, 110], null],
  mount,
});
