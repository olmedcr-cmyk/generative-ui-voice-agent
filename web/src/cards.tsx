import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  BookOpen, CalendarClock, Check, Coffee, Home, PhoneCall, Truck, Fan, Headphones, Headset, MapPin, Package, RotateCcw, ShieldCheck, Speaker, Tablet, Utensils, Wind, X,
  type LucideIcon,
} from "lucide-react";
import { CATALOG } from "./catalog";
import type { ChartProps } from "./card-chart";
import { LANG, LOCALE, T } from "./i18n";

// Las tarjetas salen de datos que envía el agente por herramientas de cliente.
// Regla de Wallis: el componente recibe datos, no instrucciones. Cada entrada se valida
// antes de pintarse, y lo que no pasa la validación no aparece.

export type Card =
  | { kind: "order"; id: string; orderId: string; status: string; items: string; eta: string }
  | { kind: "address_confirm"; id: string; address: string }
  | { kind: "address_updated"; id: string; orderId: string; address: string }
  | { kind: "product"; id: string; name: string }
  | { kind: "return_check"; id: string; item: string; qualifies: boolean; reason: string }
  | { kind: "verified"; id: string; name: string }
  | { kind: "human"; id: string }
  | { kind: "guide"; id: string; device: GuideDevice; step: number }
  | { kind: "slots"; id: string; slots: string[] }
  | { kind: "booked"; id: string; start: string }
  | { kind: "handoff"; id: string }
  | { kind: "call_booking"; id: string }
  | { kind: "case"; id: string; caseId: string; choice: "callback" | "booked_call" };

// Calendario del equipo de soporte para reservar una llamada de quince minutos (Cal.com de Cristóbal).
const CAL_LINK = "cristobal-olmedo-tofyhe/15min";

// Las citas se enseñan en hora del Reino Unido, que es en la que Riley las ofrece.
const ZONE = "Europe/London";
const instant = (value: unknown): string | null => {
  const raw = text(value, 40);
  if (!raw) return null;
  const time = Date.parse(raw);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};
function slotParts(iso: string) {
  const date = new Date(iso);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LANG === "es" ? "es-ES" : "en-GB", { timeZone: ZONE, ...options }).format(date);
  const [hour, minute] = part({ hour: "2-digit", minute: "2-digit", hour12: false }).split(":").map(Number);
  const clock = part({ hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)/i, (_, m: string) => ` ${m.toLowerCase()}`);
  return { hour, minute, clock, weekday: part({ weekday: "long" }), day: part({ day: "numeric", month: "short" }) };
}

/** Reloj de agujas pequeño que marca la hora del hueco. */
function Clock({ hour, minute }: { hour: number; minute: number }) {
  const minuteTurn = minute * 6;
  const hourTurn = (hour % 12) * 30 + minute * 0.5;
  return (
    <svg className="clock" viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="18.5" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} className="clock-tick" x1="20" y1="3.5" x2="20" y2={i % 3 === 0 ? 7 : 5.5} transform={`rotate(${i * 30} 20 20)`} />
      ))}
      <line className="clock-hand clock-hour" x1="20" y1="21.5" x2="20" y2="11" style={{ ["--turn" as string]: `${hourTurn}deg` }} />
      <line className="clock-hand clock-minute" x1="20" y1="22" x2="20" y2="6.5" style={{ ["--turn" as string]: `${minuteTurn}deg` }} />
      <circle className="clock-pin" cx="20" cy="20" r="1.4" />
    </svg>
  );
}

// Guías de puesta en marcha: figuras isométricas hechas con la skill "anatomy", una página por
// dispositivo en /guides. El agente solo dice qué dispositivo y qué paso; el contenido es nuestro.
export const GUIDES = {
  headphones: { slug: "headphones", title: "Nova Headphones X1", steps: 4 },
  hard_drive: { slug: "hard-drive", title: "Nova Drive 2TB", steps: 4 },
  charger: { slug: "charger", title: "Nova Charge 65", steps: 4 },
} as const;
export type GuideDevice = keyof typeof GUIDES;

const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max ? value.trim() : null;

const ORDER_ID = /^\d{1,10}$/;

const CardChart = lazy(() => import("./card-chart").catch(() => ({ default: ChartValues })));
function ChartValues({ rows, formatValue }: ChartProps) {
  return (
    <dl className="card-facts">
      {rows.map(({ name, value }) => (
        <div key={name}><dt>{name}</dt><dd>{formatValue(value)}</dd></div>
      ))}
    </dl>
  );
}
const usd = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const units = new Intl.NumberFormat(LOCALE);

function orderItemCounts(summary: string) {
  const counts = new Map<string, number>();
  for (const item of summary.split(", ")) {
    const match = /^(\d+) × (.+)$/.exec(item);
    if (!match) return [];
    const quantity = Number(match[1]);
    const count = (counts.get(match[2]) ?? 0) + quantity;
    if (quantity < 1 || !Number.isSafeInteger(count)) return [];
    counts.set(match[2], count);
  }
  return Array.from(counts, ([name, value]) => ({ name, value }));
}

function ChartDetails({ title, rows, metric, format }: {
  title: string;
  rows: { name: string; value: number }[];
  metric: string;
  format: Intl.NumberFormat;
}) {
  const [open, setOpen] = useState(false);
  if (rows.length < 2) return null;

  return (
    <details className="card-chart" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{title}</summary>
      {open ? (
        <Suspense fallback={<p className="card-note" role="status">{T("Loading chart…")}</p>}>
          <CardChart rows={rows} metric={metric} formatValue={format.format} />
        </Suspense>
      ) : null}
    </details>
  );
}

/** Convierte los parámetros de una herramienta de cliente en una tarjeta, o en null si no son válidos. */
export function cardFromTool(tool: string, params: Record<string, unknown>, id: string): Card | null {
  if (tool === "show_order_card") {
    const orderId = text(params.order_id, 10);
    const status = text(params.status, 24);
    const items = text(params.items, 200);
    const eta = text(params.expected_delivery_date, 10);
    if (!orderId || !ORDER_ID.test(orderId) || !status || !items || !eta) return null;
    return { kind: "order", id, orderId, status, items, eta };
  }
  if (tool === "show_address_to_confirm") {
    const address = text(params.new_address, 200);
    return address ? { kind: "address_confirm", id, address } : null;
  }
  if (tool === "show_address_updated") {
    const orderId = text(params.order_id, 10);
    const address = text(params.new_address, 200);
    if (!orderId || !ORDER_ID.test(orderId) || !address) return null;
    return { kind: "address_updated", id, orderId, address };
  }
  if (tool === "show_product") {
    const name = text(params.product_name, 60);
    return name && CATALOG[name] ? { kind: "product", id, name } : null;
  }
  if (tool === "show_return_check") {
    const item = text(params.item, 80);
    const reason = text(params.reason, 200);
    if (!item || !reason || (params.qualifies !== "yes" && params.qualifies !== "no")) return null;
    return { kind: "return_check", id, item, qualifies: params.qualifies === "yes", reason };
  }
  if (tool === "show_identity_verified") {
    const name = text(params.customer_name, 60);
    return name ? { kind: "verified", id, name: name.split(" ")[0] } : null;
  }
  if (tool === "show_human_handoff") return { kind: "human", id };
  if (tool === "show_time_slots") {
    const list = Array.isArray(params.slots) ? params.slots : typeof params.slots === "string" ? params.slots.split(/[,\s]+/) : [];
    const slots = [...new Set(list.map(instant).filter((s): s is string => s !== null))].sort().slice(0, 4);
    return slots.length > 0 ? { kind: "slots", id, slots } : null;
  }
  if (tool === "show_appointment_booked") {
    const start = instant(params.start);
    return start ? { kind: "booked", id, start } : null;
  }
  if (tool === "show_handoff_options") return { kind: "handoff", id };
  if (tool === "show_call_booking") return { kind: "call_booking", id };
  if (tool === "show_support_case") {
    const caseId = text(params.case_id, 12);
    if (!caseId || !/^CS-\d{4,6}$/.test(caseId)) return null;
    return { kind: "case", id, caseId, choice: params.contact_choice === "booked_call" ? "booked_call" : "callback" };
  }
  if (tool === "show_device_guide") {
    const device = text(params.device, 20);
    if (!device || !(device in GUIDES)) return null;
    const guide = GUIDES[device as GuideDevice];
    const wanted = Number(params.step);
    const step = Number.isInteger(wanted) && wanted >= 1 && wanted <= guide.steps ? wanted : 1;
    return { kind: "guide", id, device: device as GuideDevice, step };
  }
  return null;
}

const STATUS_LABEL: Record<string, string> = { shipped: T("Shipped"), processing: T("Processing"), delivered: T("Delivered") };

function formatDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(LOCALE, { weekday: "long", month: "long", day: "numeric" });
}

export type SupportOutcome = { key: string; title: string; detail: string };

export function supportOutcome(card: Card): SupportOutcome | undefined {
  switch (card.kind) {
    case "order":
      return { key: `order-${card.orderId}`, title: `${T("Order")} ${card.orderId}`, detail: STATUS_LABEL[card.status] ?? card.status };
    case "address_updated":
      return { key: `address-${card.orderId}`, title: T("Address updated"), detail: `${T("Order")} ${card.orderId}` };
    case "booked": {
      const slot = slotParts(card.start);
      return { key: `booking-${card.start}`, title: T("Repair appointment booked"), detail: `${slot.weekday}, ${slot.day} · ${slot.clock} (${T("UK time")})` };
    }
    case "case":
      return { key: `case-${card.caseId}`, title: T("Support case registered"), detail: card.caseId };
  }
}

const PRODUCT_ICON: Record<string, LucideIcon> = {
  "Nova Headphones X1": Headphones, "Nova Buds Go": Headphones,
  "Nova Smart Speaker Mini": Speaker, "Nova Smart Speaker Max": Speaker, "Nova Tab 10": Tablet,
  "Nova Brew Pro": Coffee, "Nova Air Fryer 5": Utensils, "Nova Clean Bot S2": Fan,
  "Nova Pure Air 300": Wind, "Nova Blend 900": Utensils,
};

/** Botón que solo confirma si se mantiene pulsado: evita aceptar por un toque accidental. */
function HoldButton({ label, doneLabel, onConfirm }: { label: string; doneLabel: string; onConfirm: () => void }) {
  const HOLD_MS = 1200;
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef(0);

  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  const begin = () => {
    if (done || holding) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      setDone(true);
      onConfirm();
    }, HOLD_MS);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <button
      type="button"
      className={`hold ${holding ? "hold-on" : ""} ${done ? "hold-done" : ""}`}
      style={{ "--hold-ms": `${HOLD_MS}ms` } as React.CSSProperties}
      disabled={done}
      aria-label={done ? doneLabel : `${label}. ${T("Press and hold to confirm.")}`}
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) begin();
      }}
      onKeyUp={stop}
      onBlur={stop}
    >
      <span className="hold-fill" aria-hidden />
      <span className="hold-check" aria-hidden><Check size={16} /></span>
      <span className="hold-label">{done ? doneLabel : holding ? T("Keep holding…") : label}</span>
    </button>
  );
}

type MapState = { status: "loading" } | { status: "found"; url: string; place: string } | { status: "missing" };

/**
 * Mapa de la dirección nueva, para comprobarla de un vistazo.
 * Usa OpenStreetMap: la dirección dictada se envía a su buscador (Nominatim) para situarla.
 */
function AddressMap({ address }: { address: string }) {
  const [state, setState] = useState<MapState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    // Las direcciones con piso o apartamento no suelen resolverse: se busca sin esa parte.
    const query = address.replace(/,?\s*(apartment|apt\.?|unit|suite|ste\.?|#)\s*[\w-]+/gi, "");
    fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    })
      .then((response) => (response.ok ? response.json() : []))
      .then((results: Array<{ lat: string; lon: string; display_name: string }>) => {
        const hit = results[0];
        if (!hit) return setState({ status: "missing" });
        const lat = Number(hit.lat);
        const lon = Number(hit.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return setState({ status: "missing" });
        const pad = 0.004;
        const bbox = [lon - pad, lat - pad, lon + pad, lat + pad].map((n) => n.toFixed(5)).join(",");
        setState({
          status: "found",
          url: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(5)},${lon.toFixed(5)}`,
          place: hit.display_name,
        });
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name !== "AbortError") setState({ status: "missing" });
      });
    return () => controller.abort();
  }, [address]);

  if (state.status === "loading") return <div className="map map-empty" role="status">{T("Finding this address on the map…")}</div>;
  if (state.status === "missing") {
    return (
      <div className="map map-empty" role="status">
        <X size={16} aria-hidden /> {T("We couldn't place this address on the map. Check it carefully before you confirm.")}
      </div>
    );
  }
  return (
    <figure className="map">
      <iframe title={T("Map of the new address")} src={state.url} loading="lazy" referrerPolicy="no-referrer" />
      <figcaption>Map match: {state.place}</figcaption>
    </figure>
  );
}

type Props = {
  card: Card;
  /** Envía un mensaje de la persona al agente. */
  onReply?: (message: string) => void;
  /** La tarjeta de confirmación deja de admitir respuesta cuando ya se ha contestado. */
  settled?: boolean;
  /** Cierra la tarjeta. Cerrarla le dice al agente que la persona ya ha terminado con eso. */
  onClose?: () => void;
};

function Close({ onClose, what }: { onClose?: () => void; what: string }) {
  if (!onClose) return null;
  return (
    <button type="button" className="card-close" aria-label={`${T("Close")} ${what}`} onClick={onClose}>
      <X size={16} aria-hidden />
    </button>
  );
}

// El recorrido del pedido: almacén, camino y casa. La animación depende del estado:
// en preparación la caja espera en el almacén, enviado el camión va por la carretera,
// entregado el camión ha llegado y la casa queda marcada.
const STAGE: Record<string, number> = { processing: 0, shipped: 1, delivered: 2 };
function OrderTrack({ status }: { status: string }) {
  const stage = STAGE[status.toLowerCase()];
  if (stage === undefined) return null;
  const at = [0, 52, 96][stage];
  return (
    <div className="track" data-stage={["processing", "shipped", "delivered"][stage]} style={{ ["--at" as string]: `${at}%` }} aria-hidden>
      <div className="track-road"><span className="track-done" /></div>
      {/* En preparación la caja está en el almacén: es ella la que marca el inicio, sin punto debajo. */}
      {stage === 0 ? null : <span className="track-stop track-stop-start" data-on><Package size={14} /></span>}
      <span className="track-stop track-stop-end" data-on={stage === 2 || undefined}>{stage === 2 ? <Check size={14} /> : <Home size={14} />}</span>
      <span className="track-truck">
        <span className="track-truck-body">{stage === 0 ? <Package size={18} /> : <Truck size={20} />}</span>
      </span>
      <div className="track-labels"><span>{T("Packed")}</span><span>{T("On its way")}</span><span>{T("Delivered")}</span></div>
    </div>
  );
}

/** La figura vive en su propia página; la tarjeta le dice el paso y se ajusta a su altura. */
function GuideCard({ card, onClose }: { card: Extract<Card, { kind: "guide" }>; onClose?: () => void }) {
  const guide = GUIDES[card.device];
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(760);
  const [step, setStep] = useState(card.step);
  // El paso inicial va en la URL y no cambia después, para que el iframe no se recargue.
  const [src] = useState(() => `/guides/${guide.slug}${LANG === "es" ? "-es" : ""}.html?step=${card.step}`);

  useEffect(() => {
    setStep(card.step);
    frame.current?.contentWindow?.postMessage({ type: "guide:step", step: card.step }, "*");
  }, [card.step]);

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; height?: number; step?: number } | null;
      if (data?.type === "guide:size" && typeof data.height === "number" && Number.isFinite(data.height) && data.height > 0) setHeight(data.height);
      if (data?.type === "guide:step" && typeof data.step === "number") setStep(data.step);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);

  return (
    <article className="card card-wide card-guide" aria-label={`${guide.title}: ${T("getting started guide")}`}>
      <header className="card-head">
        <span className="card-icon"><BookOpen size={18} aria-hidden /></span>
        <span className="card-kicker">{T("Getting started")} · {guide.title}</span>
        <span className="pill">{T("Step")} {step} {T("of")} {guide.steps}</span>
        <Close onClose={onClose} what={T("guide")} />
      </header>
      <iframe
        ref={frame}
        className="guide-frame"
        title={`${guide.title}: ${T("getting started guide")}`}
        src={src}
        style={{ height }}
        onLoad={() => frame.current?.contentWindow?.postMessage({ type: "guide:step", step: card.step }, "*")}
      />
    </article>
  );
}

/** Dos maneras de hablar con una persona. Pulsar una es lo mismo que decirla. */
function HandoffCard({ onReply, onClose }: { onReply?: (message: string) => void; onClose?: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const option = (key: string, Icon: LucideIcon, title: string, note: string, message: string) => (
    <button
      type="button"
      className="slot option"
      data-picked={picked === key || undefined}
      aria-pressed={picked === key}
      disabled={!onReply || (picked !== null && picked !== key)}
      onClick={() => { if (picked) return; setPicked(key); onReply?.(message); }}
    >
      <span className="option-icon"><Icon size={20} aria-hidden /></span>
      <span className="slot-text">
        <span className="option-title">{title}</span>
        <span className="slot-day">{note}</span>
      </span>
      {picked === key ? <Check className="slot-check" size={18} aria-hidden /> : null}
    </button>
  );
  return (
    <article className="card card-wide" aria-label={T("Ways to talk to a person")}>
      <header className="card-head">
        <span className="card-icon"><Headset size={18} aria-hidden /></span>
        <span className="card-kicker">{T("Talk to a person")}</span>
        <Close onClose={onClose} what={T("options")} />
      </header>
      <div className="slots">
        {option("book", CalendarClock, T("Book a call"), T("Fifteen minutes, at a time you choose"), T("I'd like to book a call."))}
        {option("callback", PhoneCall, T("Call me back"), T("In about five minutes"), T("Please call me back."))}
      </div>
      <p className="card-note">{picked ? T("Sent to Riley.") : T("Pick one, or just say it.")}</p>
    </article>
  );
}

type CalApi = ((...args: unknown[]) => void) & { loaded?: boolean; ns?: Record<string, (...args: unknown[]) => void>; q?: unknown[] };

/** Calendario de Cal.com incrustado. Cuando la reserva se completa, se lo dice a Riley. */
function CallBookingCard({ onReply, onClose }: { onReply?: (message: string) => void; onClose?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const reply = useRef(onReply);
  reply.current = onReply;
  useEffect(() => {
    // Cargador oficial del embed de Cal.com, tal cual lo da su panel.
    const w = window as unknown as { Cal?: CalApi };
    (function (C: { Cal?: CalApi; document: Document }, A: string, L: string) {
      const p = (a: { q: unknown[] }, ar: unknown) => { a.q.push(ar); };
      const d = C.document;
      C.Cal = C.Cal || (function (...ar: unknown[]) {
        const cal = C.Cal!;
        if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement("script")).src = A; cal.loaded = true; }
        if (ar[0] === L) {
          const api = ((...args: unknown[]) => { p(api as unknown as { q: unknown[] }, args); }) as CalApi;
          const namespace = ar[1];
          api.q = api.q || [];
          if (typeof namespace === "string") { cal.ns![namespace] = cal.ns![namespace] || api; p(cal.ns![namespace] as unknown as { q: unknown[] }, ar); p(cal as unknown as { q: unknown[] }, ["initNamespace", namespace]); }
          else p(cal as unknown as { q: unknown[] }, ar);
          return;
        }
        p(cal as unknown as { q: unknown[] }, ar);
      } as CalApi);
    })(w as unknown as { Cal?: CalApi; document: Document }, "https://app.cal.com/embed/embed.js", "init");
    const Cal = w.Cal!;
    Cal("init", "support-call", { origin: "https://app.cal.com" });
    const ns = Cal.ns!["support-call"];
    ns("inline", { elementOrSelector: box.current, config: { layout: "month_view", useSlotsViewOnSmallScreen: "true" }, calLink: CAL_LINK });
    ns("ui", { hideEventTypeDetails: false, layout: "month_view" });
    ns("on", { action: "bookingSuccessful", callback: () => reply.current?.("I've booked the call in the calendar.") });
  }, []);
  return (
    <article className="card card-wide" aria-label={T("Book a call with the support team")}>
      <header className="card-head">
        <span className="card-icon"><CalendarClock size={18} aria-hidden /></span>
        <span className="card-kicker">{T("Book a call with the support team")}</span>
        <span className="pill">15 min</span>
        <Close onClose={onClose} what={T("calendar")} />
      </header>
      <div ref={box} className="cal-box" />
    </article>
  );
}

/** Huecos de cita. Pulsar uno envía esa respuesta a Riley y lo deja marcado. */
function SlotsCard({ card, onReply, onClose }: { card: Extract<Card, { kind: "slots" }>; onReply?: (message: string) => void; onClose?: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <article className="card card-wide" aria-label={T("Repair appointment times")}>
      <header className="card-head">
        <span className="card-icon"><CalendarClock size={18} aria-hidden /></span>
        <span className="card-kicker">{T("Repair appointment")}</span>
        <span className="pill">{T("UK time")}</span>
        <Close onClose={onClose} what={T("appointment times")} />
      </header>
      <div className="slots">
        {card.slots.map((iso, index) => {
          const s = slotParts(iso);
          return (
            <button
              key={iso}
              type="button"
              className="slot"
              data-picked={picked === iso || undefined}
              aria-pressed={picked === iso}
              style={{ ["--wait" as string]: `${index * 90}ms` }}
              disabled={!onReply || (picked !== null && picked !== iso)}
              onClick={() => {
                if (picked === iso) return;
                setPicked(iso);
                onReply?.(LANG === "es" ? `Me quedo con el ${s.weekday} a las ${s.clock}.` : `I'll take ${s.weekday} at ${s.clock}.`);
              }}
            >
              <Clock hour={s.hour} minute={s.minute} />
              <span className="slot-text">
                <span className="slot-time">{s.clock}</span>
                <span className="slot-day">{s.weekday}, {s.day}</span>
              </span>
              {picked === iso ? <Check className="slot-check" size={18} aria-hidden /> : null}
            </button>
          );
        })}
      </div>
      <p className="card-note">{picked ? T("Sent to Riley.") : T("Pick a time, or just say it.")}</p>
    </article>
  );
}

export function CardView({ card, onReply, settled, onClose }: Props) {
  if (card.kind === "guide") return <GuideCard card={card} onClose={onClose} />;

  if (card.kind === "handoff") return <HandoffCard onReply={onReply} onClose={onClose} />;
  if (card.kind === "call_booking") return <CallBookingCard onReply={onReply} onClose={onClose} />;
  if (card.kind === "case") {
    return (
      <article className="card card-wide" aria-label={`${T("Support case")} ${card.caseId}`}>
        <header className="card-head">
          <span className="card-icon card-icon-done"><Check size={18} aria-hidden /></span>
          <span className="card-kicker">{T("Passed to the support team")}</span>
          <span className="pill">{card.caseId}</span>
          <Close onClose={onClose} what={T("case card")} />
        </header>
        <p className="card-title">{card.choice === "callback" ? T("They'll call you back in about five minutes") : T("Pick a time for your call in the calendar")}</p>
        <p className="card-note">{T("Riley has written down what you need, so you won't have to explain it again.")}</p>
      </article>
    );
  }
  if (card.kind === "slots") return <SlotsCard card={card} onReply={onReply} onClose={onClose} />;

  if (card.kind === "booked") {
    const s = slotParts(card.start);
    return (
      <article className="card card-wide" aria-label={T("Repair appointment booked")}>
        <header className="card-head">
          <span className="card-icon card-icon-done"><Check size={18} aria-hidden /></span>
          <span className="card-kicker">{T("Repair appointment booked")}</span>
          <span className="pill">{T("UK time")}</span>
          <Close onClose={onClose} what={T("appointment card")} />
        </header>
        <div className="slots">
          <div className="slot slot-booked">
            <Clock hour={s.hour} minute={s.minute} />
            <span className="slot-text">
              <span className="slot-time">{s.clock}</span>
              <span className="slot-day">{s.weekday}, {s.day}</span>
            </span>
          </div>
        </div>
        <p className="card-note">{T("A confirmation email is on its way.")}</p>
      </article>
    );
  }

  if (card.kind === "order") {
    return (
      <article className="card" aria-label={`${T("Order")} ${card.orderId}`}>
        <header className="card-head">
          <span className="card-icon"><Package size={18} aria-hidden /></span>
          <span className="card-kicker">{T("Order")} {card.orderId}</span>
          <span className="pill">{STATUS_LABEL[card.status] ?? card.status}</span>
          <Close onClose={onClose} what={T("order card")} />
        </header>
        <p className="card-title">{card.items}</p>
        <OrderTrack status={card.status} />
        <dl className="card-facts">
          <div>
            <dt>{T("Expected delivery")}</dt>
            <dd>{formatDate(card.eta)}</dd>
          </div>
        </dl>
        <ChartDetails title={T("Items in this order")} rows={orderItemCounts(card.items)} metric={T("Units")} format={units} />
      </article>
    );
  }

  if (card.kind === "address_confirm") {
    return (
      <article className="card card-wide" aria-label={T("New address to confirm")}>
        <header className="card-head">
          <span className="card-icon"><MapPin size={18} aria-hidden /></span>
          <span className="card-kicker">{T("New address to confirm")}</span>
          <Close onClose={onClose} what={T("address card")} />
        </header>
        <p className="card-title card-address">{card.address}</p>
        <AddressMap address={card.address} />
        {onReply && !settled ? (
          <div className="card-actions">
            <HoldButton label={T("Hold to confirm this address")} doneLabel={T("Confirmed")} onConfirm={() => onReply(T("Yes, that address is correct."))} />
            <button type="button" className="control" onClick={() => onReply(T("No, that address is not right."))}>
              {T("Not right")}
            </button>
          </div>
        ) : (
          <p className="card-note">{T("Nothing has been changed yet.")}</p>
        )}
      </article>
    );
  }

  if (card.kind === "address_updated") {
    return (
      <article className="card" aria-label={T("Address updated")}>
        <header className="card-head">
          <span className="card-icon card-icon-done"><Check size={18} aria-hidden /></span>
          <span className="card-kicker">{T("Address updated")} · {T("Order")} {card.orderId}</span>
          <Close onClose={onClose} what={T("address card")} />
        </header>
        <p className="card-title card-address">{card.address}</p>
        <p className="card-note">{T("Confirmed by NovaMart's order system.")}</p>
      </article>
    );
  }

  if (card.kind === "return_check") {
    return (
      <article className="card" aria-label={T("Return check")}>
        <header className="card-head">
          <span className="card-icon"><RotateCcw size={18} aria-hidden /></span>
          <span className="card-kicker">{T("Return check")}</span>
          <span className={`pill ${card.qualifies ? "pill-yes" : "pill-no"}`}>{card.qualifies ? T("Qualifies") : T("Doesn't qualify")}</span>
          <Close onClose={onClose} what={T("return card")} />
        </header>
        <p className="card-title">{card.item}</p>
        <p className="card-body">{card.reason}</p>
        {card.qualifies ? (
          <>
            <p className="card-note card-note-gap">
              {T("Returns start from the Returns page of your NovaMart account. Nothing has been opened yet.")}
            </p>
            {onReply ? (
              <div className="card-actions">
                <HoldButton label={T("Hold to accept")} doneLabel={T("Accepted")} onConfirm={() => onReply(T("I accept. How do I start the return?"))} />
              </div>
            ) : null}
          </>
        ) : (
          <p className="card-note">{T("If the item is faulty, it may be covered by the one-year warranty.")}</p>
        )}
      </article>
    );
  }

  if (card.kind === "verified") {
    return (
      <div className="badge" role="status" aria-label={T("Identity verified")}>
        <span className="badge-icon"><ShieldCheck size={18} aria-hidden /></span>
        <span><strong>{T("Identity verified")}</strong> · {card.name}</span>
      </div>
    );
  }

  if (card.kind === "human") {
    return (
      <div className="badge badge-human" role="status" aria-label={T("Handing over to support")}>
        <span className="badge-icon badge-pulse"><Headset size={18} aria-hidden /></span>
        <span>
          <strong>{T("Over to our support team")}</strong>
          <small>{T("A person takes it from here · Mon–Fri, 9 to 6 Eastern · Help page of your account")}</small>
        </span>
      </div>
    );
  }

  const product = CATALOG[card.name];
  const Icon = PRODUCT_ICON[product.name] ?? Package;
  const categoryPrices = Object.values(CATALOG)
    .filter((entry) => entry.category === product.category)
    .sort((a, b) => a.price - b.price)
    .map(({ name, price }) => ({ name, value: price }));
  return (
    <article className="card product" aria-label={product.name}>
      <div className="product-visual" aria-hidden>
        <Icon size={64} strokeWidth={1.1} />
        <span className="product-tag">{T(product.category)}</span>
      </div>
      <div className="product-info">
        <div className="product-close"><Close onClose={onClose} what={T("product card")} /></div>
        <p className="card-title">{product.name}</p>
        <p className="product-price">${product.price}<span>.00</span></p>
        <p className="card-body">{T(product.summary)}</p>
        <dl className="card-facts">
          <div>
            <dt>{T("Best for")}</dt>
            <dd>{T(product.bestFor)}</dd>
          </div>
          <div>
            <dt>{T("Shipping")}</dt>
            <dd>{product.price >= 50 ? T("Free standard") : T("$5.99 standard")}</dd>
          </div>
        </dl>
      </div>
      <ChartDetails title={T("Compare prices in this category")} rows={categoryPrices} metric={T("Price (USD)")} format={usd} />
    </article>
  );
}
