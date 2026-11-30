import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Maximize2, Minimize2, Play, X } from "lucide-react";
import { LANG, T } from "./i18n";

// Debajo de la portada: cifras en vivo del servidor de NovaMart y el vídeo de la demo,
// que se queda flotando en una esquina al bajar por la página, como un reproductor.

type Stats = { orders: number; customers: number; returning: number; cases: number; changes: number; calls: number };
const VIDEO = "/media/novamart-demo.mp4";
const POSTER = "/media/novamart-demo.jpg";

export function LiveData() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/stats").then((r) => (r.ok ? r.json() : null)).then((s) => alive && setStats(s)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const n = (value?: number) => (value === undefined ? "—" : new Intl.NumberFormat(LANG === "es" ? "es-ES" : "en-US").format(value));
  const items: [string, number | undefined][] = [
    [T("Orders"), stats?.orders], [T("Customers"), stats?.customers], [T("Repeat customers"), stats?.returning],
    [T("Conversations"), stats?.calls], [T("Address changes"), stats?.changes], [T("Cases for a person"), stats?.cases],
  ];
  return (
    <section className="live-data" aria-labelledby="live-data-title">
      <div className="section-head">
        <h2 id="live-data-title">{T("Live data")}</h2>
        <span className="live-dot" aria-hidden />
        <span className="section-note">{T("What Riley reads and writes, straight from the server")}</span>
      </div>
      <dl className="stat-grid">
        {items.map(([label, value]) => (
          <div key={label} className="stat"><dt>{label}</dt><dd>{n(value)}</dd></div>
        ))}
      </dl>
      <div className="data-links">
        <a href="/data" target="_blank" rel="noreferrer">{T("Orders and customers")} <ArrowUpRight size={15} aria-hidden /></a>
        <a href="/crm" target="_blank" rel="noreferrer">{T("Support cases")} <ArrowUpRight size={15} aria-hidden /></a>
        <a href="/dev" target="_blank" rel="noreferrer">{T("Developer docs")} <ArrowUpRight size={15} aria-hidden /></a>
      </div>
    </section>
  );
}

/** Aviso pequeño en un costado al entrar: la demo está abajo y se puede ver ya. Se puede quitar. */
export function DemoNudge() {
  const [shown, setShown] = useState(false);
  const [gone, setGone] = useState(() => { try { return sessionStorage.getItem("demo-nudge") === "off"; } catch { return false; } });
  useEffect(() => {
    if (gone) return;
    const timer = window.setTimeout(() => setShown(true), 1400);
    return () => window.clearTimeout(timer);
  }, [gone]);
  const hide = () => { setGone(true); try { sessionStorage.setItem("demo-nudge", "off"); } catch { /* sin almacenamiento */ } };
  if (gone || !shown) return null;
  return (
    <aside className="nudge" role="status" aria-label={T("Watch the demo")}>
      <button type="button" className="nudge-main" onClick={() => { hide(); window.dispatchEvent(new Event("novamart:play-demo")); }}>
        <span className="nudge-thumb"><img src={POSTER} alt="" /><span><Play size={16} aria-hidden fill="currentColor" /></span></span>
        <span className="nudge-text">
          <strong>{T("Watch the demo")}</strong>
          <small>{T("15 min · how Riley works, start to finish")}</small>
        </span>
      </button>
      <button type="button" className="nudge-close" aria-label={T("Hide")} onClick={hide}><X size={15} aria-hidden /></button>
    </aside>
  );
}

export function DemoVideo() {
  const slot = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [floating, setFloating] = useState(false);
  const [closed, setClosed] = useState(false);
  const [big, setBig] = useState(false);
  const [started, setStarted] = useState(false);

  // Mientras se reproduce, si el hueco del vídeo sale de la pantalla, el reproductor pasa a flotar en una esquina.
  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    // Flota cuando del hueco se ve menos de la mitad, tanto si has bajado como si has vuelto arriba.
    const io = new IntersectionObserver(([entry]) => setFloating(entry.intersectionRatio < 0.5), { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const play = () => { setStarted(true); video.current?.play().catch(() => {}); };
  // El aviso de la portada pide verla ya: se reproduce flotando, sin mover la página.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    const onAsk = () => { setClosed(false); setAsked(true); play(); };
    window.addEventListener("novamart:play-demo", onAsk);
    return () => window.removeEventListener("novamart:play-demo", onAsk);
  }, []);
  const isFloating = (floating || asked) && started && !closed;

  return (
    <section className="demo" aria-labelledby="demo-title">
      <div className="section-head">
        <h2 id="demo-title">{T("Watch the demo")}</h2>
        <span className="section-note">{T("Fifteen minutes: the support app, the live data and the agent's workflow")}</span>
      </div>
      <div ref={slot} className="demo-slot">
        <div className={`player ${isFloating ? "player-floating" : ""} ${isFloating && big ? "player-big" : ""}`}>
          <video ref={video} src={VIDEO} poster={POSTER} controls={started} playsInline preload="metadata" onPlay={() => setStarted(true)} />
          {!started ? (
            <button type="button" className="player-start" onClick={play} aria-label={T("Play the demo")}>
              <span><Play size={26} aria-hidden fill="currentColor" /></span>
            </button>
          ) : null}
          {isFloating ? (
            <div className="player-tools">
              <button type="button" aria-label={big ? T("Make smaller") : T("Make bigger")} onClick={() => setBig((b) => !b)}>
                {big ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
              </button>
              <button type="button" aria-label={T("Close the player")} onClick={() => { setClosed(true); video.current?.pause(); }}>
                <X size={16} aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
