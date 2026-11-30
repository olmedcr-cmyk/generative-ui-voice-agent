import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConversation } from "@elevenlabs/react";
import { ThinkingOrb } from "thinking-orbs";
import { ChevronDown, Keyboard, Mic, MicOff, Phone, PhoneOff, Send } from "lucide-react";
import { CardView, cardFromTool, supportOutcome, type Card, type SupportOutcome } from "./cards";
import { Typewriter } from "./typewriter";
import { Hero } from "./hero";
import { SupportFaq, SupportRecap } from "./support-tools";
import { DemoNudge, DemoVideo, LiveData } from "./showcase";
import { AGENT_ID, LANG, T } from "./i18n";

// El agente (público, el mismo identificador que usa el widget) depende del idioma: ver i18n.ts.

type Line = { id: number; role: "agent" | "user"; text: string };
type Channel = "voice" | "text";

const ORB_STATES = {
  Listening: "listening",
  Thinking: "searching",
  Speaking: "composing",
} as const;

const CARD_TOOLS = [
  "show_order_card", "show_address_to_confirm", "show_address_updated", "show_product",
  "show_return_check", "show_identity_verified", "show_human_handoff", "show_device_guide",
  "show_time_slots", "show_appointment_booked", "show_handoff_options", "show_call_booking", "show_support_case",
] as const;

const CLOSE_MESSAGE: Partial<Record<Card["kind"], string>> = {
  order: T("I've seen the order details, thanks. I'm done with that."),
  product: T("I've seen that product, thanks. I'm done with that."),
  return_check: T("I've seen the return details, thanks. I'm done with that."),
  address_updated: T("I've seen the address change, thanks. I'm done with that."),
  guide: T("I've finished with the setup guide, thanks."),
  booked: T("I've seen the appointment, thanks. I'm done with that."),
};

// Tarjetas informativas: se van solas cuando la conversación sigue. Las que esperan una respuesta
// (huecos, opciones, dirección por confirmar, calendario) y la guía por pasos se quedan.
const PASSING = new Set<Card["kind"]>(["order", "product", "return_check", "address_updated", "booked", "case", "verified", "human"]);

// Casos más habituales, para empezar con un toque en vez de escribir o decirlo.
const STARTERS = [
  { label: T("Where's my order?"), message: T("I'd like to check on an order.") },
  { label: T("Change delivery address"), message: T("I need to change the delivery address on an order.") },
  { label: T("Return an item"), message: T("I'd like to return something.") },
  { label: T("Set up a product"), message: T("I need help setting up a product.") },
];

// Tarjetas que piden una respuesta: quitarlas no le dice nada a Riley, la conversación sigue por voz.
const SILENT_CLOSE = new Set<Card["kind"]>(["slots", "address_confirm", "handoff", "call_booking", "case"]);

// Preguntas de sí o no: debajo de la frase salen dos respuestas rápidas, que es lo mismo que decirlo.
const YES_NO_EN = /(is that (right|correct|the right one|it)|does that (work|sound right)|shall i|should i|would you like|do you want|can i take that as|is it still|have i got that right)[^?]*\?\s*$/i;

const YES_NO_ES = /(¿(es|está|era|te refieres|te va|te viene|quieres|prefieres|confirmas|lo reservo|reservo|sigo|hago|sigues|te parece|todo)[^?]*\?|(verdad|correcto|cierto|es así|vale)\?)\s*$/i;
const YES_NO = LANG === "es" ? YES_NO_ES : YES_NO_EN;

// El agente puede escribir etiquetas de expresión para la voz, como [friendly]. No se muestran.
const DIGIT: Record<string, string> = {
  cero: "0", uno: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5", seis: "6", siete: "7", ocho: "8", nueve: "9",
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};
// Tres cifras como mínimo: dos seguidas suelen ser horas ("nine, nine fifteen"), no un número.
const DIGIT_RUN = /\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)(?:[\s,]+(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)){2,}\b/gi;

// El agente escribe los números como se dicen ("five five five") para que la voz los lea bien.
// En pantalla, una serie de tres o más cifras dichas una a una se muestra como número: 555.
// En español, lo mismo con "uno, dos, tres".
const DIGIT_RUN_ES = /\b(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)(?:[\s,]+(?:cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)){2,}\b/gi;
const digits = (message: string) =>
  message.replace(LANG === "es" ? DIGIT_RUN_ES : DIGIT_RUN, (run) => run.split(/[\s,]+/).map((word) => DIGIT[word.toLowerCase()]).join(""));

// "6 7 8 9 0" (cifras sueltas para la voz) también se muestra junto: 67890.
const spaced = (message: string) => message.replace(/\b\d(?: \d){2,}\b/g, (run) => run.replace(/ /g, ""));
// La referencia del caso se dice letra a letra ("C S 1001"); en pantalla va como CS-1001.
const caseRef = (message: string) => message.replace(/\bC[\s.-]*S[\s.-]*(\d{4,6})\b/g, "CS-$1");
const clean = (message: string) => caseRef(spaced(digits(message.replace(/\[[a-z ]+\]\s*/gi, "")))).trim();

export function App() {
  const [lines, setLines] = useState<Line[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [outcomes, setOutcomes] = useState<SupportOutcome[]>([]);
  const [channel, setChannel] = useState<Channel>("voice");
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [ended, setEnded] = useState(false);
  const [quickFor, setQuickFor] = useState<number | null>(null); // frase cuyas respuestas rápidas se han quitado
  const counter = useRef(0);
  const opener = useRef<string | null>(null);
  const born = useRef(new Map<string, number>());
  const linesNow = useRef<Line[]>([]);
  linesNow.current = lines;
  const [leaving, setLeaving] = useState<Set<string>>(new Set()); // tarjetas que se están yendo
  const [startersOff, setStartersOff] = useState(false);

  // Una tarjeta se va con su animación y luego se quita de verdad.
  const dismiss = useCallback((id: string) => {
    setLeaving((current) => (current.has(id) ? current : new Set(current).add(id)));
    window.setTimeout(() => {
      setCards((current) => current.filter((c) => c.id !== id));
      setLeaving((current) => { const next = new Set(current); next.delete(id); return next; });
      born.current.delete(id);
    }, 560);
  }, []);

  // Cuando la conversación sigue, la tarjeta informativa ya ha cumplido: se va sola.
  // "Sigue" quiere decir que la persona ha contestado y Riley ha vuelto a hablar después.
  useEffect(() => {
    for (const card of cards) {
      if (!PASSING.has(card.kind) || leaving.has(card.id)) continue;
      const after = lines.slice(born.current.get(card.id) ?? lines.length);
      const reply = after.findIndex((line) => line.role === "user");
      if (reply >= 0 && after.slice(reply + 1).some((line) => line.role === "agent")) dismiss(card.id);
    }
  }, [lines, cards, leaving, dismiss]);
  const nextId = () => ++counter.current;

  const addCard = useCallback((tool: string, params: Record<string, unknown>) => {
    const card = cardFromTool(tool, params, `${tool}-${nextId()}`);
    if (!card) return;
    const outcome = supportOutcome(card);
    if (outcome) setOutcomes((current) => [...current.filter((item) => item.key !== outcome.key), outcome]);
    born.current.set(card.id, linesNow.current.length); // en qué punto de la conversación apareció
    setCards((current) => {
      // La guía del mismo dispositivo no se sustituye: solo cambia de paso, sin recargar la figura.
      if (card.kind === "guide") {
        const open = current.find((c) => c.kind === "guide" && c.device === card.device);
        if (open) return current.map((c) => (c === open ? { ...open, step: card.step } : c));
      }
      // Una tarjeta nueva del mismo tipo sustituye a la anterior; la de dirección actualizada cierra la de confirmar.
      // Elegida la vía, las dos opciones ya no hacen falta.
      if (card.kind === "call_booking" || card.kind === "case") current = current.filter((c) => c.kind !== "handoff");
      // La cita reservada sustituye a la lista de huecos.
      if (card.kind === "booked") return [card, ...current.filter((c) => c.kind !== "slots" && c.kind !== "booked")];
      const kept = current.filter((c) => c.kind !== card.kind && !(card.kind === "address_updated" && c.kind === "address_confirm"));
      return [card, ...kept]; // la más reciente, primero
    });
  }, []);

  const clientTools = useMemo(
    () => Object.fromEntries(CARD_TOOLS.map((tool) => [tool, (params: Record<string, unknown>) => addCard(tool, params)])),
    [addCard],
  );

  const conversation = useConversation({
    clientTools,
    onMessage: ({ message, role }) => {
      const textLine = clean(message);
      if (!textLine) return;
      setLines((current) => [...current, { id: nextId(), role: role === "user" ? "user" : "agent", text: textLine }]);
    },
    onError: (message) => setProblem(typeof message === "string" ? message : T("The connection had a problem.")),
    onDisconnect: () => setEnded(true),
  });

  const { status } = conversation;
  // Solo en desarrollo: ?mock=1 pinta la interfaz como si hubiera una llamada en curso, para maquetas.
  const mock = import.meta.env.DEV && new URLSearchParams(window.location.search).has("mock");
  const live = status === "connected" || mock;
  const connecting = status === "connecting";

  const start = useCallback(
    async (mode: Channel) => {
      setProblem(null);
      setEnded(false);
      setLines([]);
      setCards([]);
      setOutcomes([]);
      setLeaving(new Set());
      setStartersOff(false);
      born.current.clear();
      setChannel(mode);
      try {
        if (mode === "voice") {
          await navigator.mediaDevices.getUserMedia({ audio: true });
          conversation.startSession({ agentId: AGENT_ID, connectionType: "webrtc" });
        } else {
          conversation.startSession({ agentId: AGENT_ID, connectionType: "websocket", textOnly: true });
        }
      } catch {
        setProblem("The microphone is blocked. Allow it in your browser, or write to Riley instead.");
      }
    },
    [conversation],
  );

  const send = useCallback(
    (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || !live) return;
      conversation.sendUserMessage(trimmed);
      // El SDK transcribe el micrófono. Los mensajes enviados por la interfaz se muestran aquí en ambos canales.
      setLines((current) => [...current, { id: nextId(), role: "user", text: trimmed }]);
      setDraft("");
    },
    [conversation, live],
  );

  // Al elegir una palabra del título se abre el chat y, en cuanto conecta, se envía esa primera frase.
  const sendNow = useRef(send);
  sendNow.current = send; // send cambia en cada pintado; el temporizador usa siempre la última
  useEffect(() => {
    if (!live || !opener.current) return;
    const message = opener.current;
    // Se borra al enviarla, no antes: el efecto puede repetirse mientras conecta.
    const timer = window.setTimeout(() => { opener.current = null; sendNow.current(message); }, 900);
    return () => window.clearTimeout(timer);
  }, [live]);

  // Cerrar una tarjeta es decir "ya está": se quita de la pantalla y, si la conversación sigue,
  // el agente recibe ese mensaje para que pregunte si hace falta algo más.
  const closeCard = (card: Card) => {
    dismiss(card.id);
    // Quitar los huecos de cita no dice nada a Riley: la cita sigue su curso por voz.
    if (SILENT_CLOSE.has(card.kind)) return;
    if (live) send(CLOSE_MESSAGE[card.kind] ?? T("I'm done with that, thanks."));
  };

  // Solo en desarrollo: permite probar tarjetas y frases sin depender de una conversación real.
  if (import.meta.env.DEV) {
    (window as unknown as { __novamart?: unknown }).__novamart = {
      card: addCard,
      line: (role: Line["role"], text: string) => setLines((current) => [...current, { id: nextId(), role, text }]),
    };
  }

  // La marca funciona como en cualquier barra: vuelve al inicio y deja la conversación a cero.
  const goHome = () => {
    opener.current = null;
    if (live || connecting) conversation.endSession();
    setLines([]);
    setCards([]);
    setOutcomes([]);
    setLeaving(new Set());
    born.current.clear();
    setEnded(false);
    setProblem(null);
    setShowHistory(false);
    setDraft("");
  };

  const lastAgent = [...lines].reverse().find((line) => line.role === "agent");
  const agentLines = lines.filter((line) => line.role === "agent");
  const previousAgent = agentLines.length > 1 ? agentLines[agentLines.length - 2] : undefined;
  const lastUser = [...lines].reverse().find((line) => line.role === "user");
  const lastLine = lines[lines.length - 1];
  // Si lo último lo dijo la persona, va debajo de la frase de Riley; si Riley ya contestó, va encima.
  const userIsLatest = lastLine?.role === "user";
  const waiting = live && lastLine?.role === "user";
  const confirmAnswered =
    lastUser !== undefined &&
    cards.some((card) => card.kind === "address_confirm") &&
    lines.findIndex((l) => l.id === lastUser.id) > lines.findIndex((l) => l.id === (lastAgent?.id ?? -1));

  // Las insignias (verificación, traspaso a una persona) van aparte de las tarjetas de contenido.
  const badges = cards.filter((card) => card.kind === "verified" || card.kind === "human");
  const panels = cards.filter((card) => card.kind !== "verified" && card.kind !== "human");

  // La frase central se reduce cuando es larga, para que las tarjetas sigan a la vista.
  const saidLength = lastAgent?.text.length ?? 0;
  const saidSize = saidLength > 170 ? "said-long" : saidLength > 90 ? "said-medium" : "";

  const state = connecting ? "Connecting" : !live ? null : waiting ? "Thinking" : conversation.isSpeaking ? "Speaking" : "Listening";
  const idle = !live && !connecting;
  const closed = idle && ended;
  const askRiley = (message: string) => { opener.current = message; start("text"); };

  return (
    <div className="page">
      <header className="top">
        <button type="button" className="brand brand-home" aria-label={T("NovaMart Support: back to the start")} onClick={goHome}>
          NovaMart <span className="brand-light">{T("Support")}</span>
        </button>
        <nav className="langs" aria-label="Language">
          <a href="/" aria-current={LANG === "en" ? "page" : undefined}>EN</a>
          <a href="/es" aria-current={LANG === "es" ? "page" : undefined}>ES</a>
        </nav>
        {state ? (
          <span className="state" role="status" aria-live="polite">
            {state !== "Connecting" ? (
              <span className="state-orb" aria-hidden>
                <ThinkingOrb state={ORB_STATES[state]} size={20} />
              </span>
            ) : null}
            {T(state)}
          </span>
        ) : null}
      </header>

      <main className="stage">
        {idle && lines.length === 0 && outcomes.length === 0 ? (
          <>
          <section className="welcome welcome-centered">
            <Hero onPick={askRiley} />
            <p className="lede">
              {T("Riley is NovaMart's virtual assistant. Pick a word above to start there, or just call and say what you need.")}
            </p>
            <div className="welcome-actions">
              <button type="button" className="control control-primary control-large" onClick={() => start("voice")}>
                <Phone size={20} aria-hidden /> {T("Call Riley")}
              </button>
              <button type="button" className="control control-large" onClick={() => start("text")}>
                <Keyboard size={20} aria-hidden /> {T("Write instead")}
              </button>
            </div>
            {problem ? <p className="problem" role="alert">{problem}</p> : null}
            <p className="fine">{T("Calls are with an AI assistant. Training demo: NovaMart, its orders and its customers are fictional.")}</p>
          </section>
          <div className="below">
            <LiveData />
            <DemoVideo />
            <DemoNudge />
            <SupportFaq onAsk={askRiley} />
          </div>
          </>
        ) : (
          <section className="talk" aria-label={T("Conversation")} data-empty={T("What Riley finds for you shows up on this side.")}>
            {/* Orden cronológico de arriba abajo: frase anterior (desvaneciéndose), lo que dijo la persona, la respuesta */}
            {/* Al terminar, cierre limpio: solo la despedida, sin restos de la conversación alrededor. */}
            {closed ? <p className="closed-mark"><span aria-hidden>●</span> {T("Conversation ended")}</p> : null}
            {previousAgent && !closed ? <p key={previousAgent.id} className="fading" aria-hidden>{previousAgent.text}</p> : null}
            {lastUser && !userIsLatest && !closed ? <p key={lastUser.id} className="heard heard-before"><span className="sr-only">{T("You said: ")}</span>{lastUser.text}</p> : null}
            <div aria-live="polite">
              {lastAgent ? (
                <Typewriter key={lastAgent.id} text={lastAgent.text} className={`said ${saidSize}`} />
              ) : (
                <p className="said">{connecting ? T("Calling Riley…") : ""}</p>
              )}
            </div>
            {live && lastAgent && !lines.some((line) => line.role === "user") && !startersOff ? (
              <div className="quick quick-starters" role="group" aria-label={T("Common requests")}>
                {STARTERS.map((starter) => (
                  <button key={starter.label} type="button" className="quick-reply" onClick={() => send(starter.message)}>{starter.label}</button>
                ))}
                <button type="button" className="quick-close" aria-label={T("Hide suggestions")} onClick={() => setStartersOff(true)}>×</button>
              </div>
            ) : null}
            {live && lastAgent && lastLine === lastAgent && quickFor !== lastAgent.id && YES_NO.test(lastAgent.text) ? (
              <div className="quick" role="group" aria-label={T("Quick replies")}>
                <button type="button" className="quick-reply" onClick={() => send(T("Yes."))}>{T("Yes")}</button>
                <button type="button" className="quick-reply" onClick={() => send(T("No."))}>{T("No")}</button>
                <button type="button" className="quick-close" aria-label={T("Hide quick replies")} onClick={() => setQuickFor(lastAgent.id)}>×</button>
              </div>
            ) : null}
            {lastUser && userIsLatest && !closed ? <p key={lastUser.id} className="heard"><span className="sr-only">{T("You said: ")}</span>{lastUser.text}</p> : null}

            {closed && outcomes.length > 0 ? <SupportRecap outcomes={outcomes} /> : null}

            {badges.length > 0 ? (
              <div className="badges">
                {badges.map((card) => (
                  <div key={card.id} className="card-wrap" data-leaving={leaving.has(card.id) || undefined}><CardView card={card} /></div>
                ))}
              </div>
            ) : null}

            {panels.length > 0 ? (
              <div className="cards">
                {panels.map((card) => (
                  <div key={card.id} className="card-wrap" data-leaving={leaving.has(card.id) || undefined}>
                  <CardView
                    card={card}
                    onReply={live ? send : undefined}
                    settled={confirmAnswered}
                    onClose={() => closeCard(card)}
                  />
                  </div>
                ))}
              </div>
            ) : null}

            {problem ? <p className="problem" role="alert">{problem}</p> : null}

            {lines.length > 1 ? (
              <div className="history" data-docked={live || connecting || undefined}>
                <button type="button" className="history-toggle" aria-expanded={showHistory} onClick={() => setShowHistory((open) => !open)}>
                  {T("Conversation")} <ChevronDown size={16} aria-hidden className={showHistory ? "turned" : ""} />
                </button>
                {showHistory ? (
                  <ol className="history-list">
                    {lines.map((line) => (
                      <li key={line.id} className={line.role === "user" ? "from-user" : "from-agent"}>
                        <span className="who">{line.role === "user" ? T("You") : "Riley"}</span>
                        {line.text}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </div>
            ) : null}

            {idle && ended ? (
              <div className="welcome-actions after">
                <button type="button" className="control control-primary" onClick={() => start(channel)}>
                  {channel === "voice" ? <Phone size={18} aria-hidden /> : <Keyboard size={18} aria-hidden />} {T("Start again")}
                </button>
              </div>
            ) : null}
          </section>
        )}
      </main>

      {live || connecting ? (
        <footer className="bar" aria-label={T("Call controls")}>
          <form
            className="bar-inner"
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
          >
            {channel === "voice" ? (
              <button
                type="button"
                className="control control-round control-mic"
                aria-pressed={conversation.isMuted}
                aria-label={conversation.isMuted ? T("Unmute microphone") : T("Mute microphone")}
                onClick={() => conversation.setMuted(!conversation.isMuted)}
              >
                {conversation.isMuted ? <MicOff size={20} aria-hidden /> : <Mic size={20} aria-hidden />}
              </button>
            ) : null}
            <label className="sr-only" htmlFor="message">{T("Message for Riley")}</label>
            <input
              id="message"
              className="field"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={channel === "voice" ? T("Or type here") : T("Write to Riley")}
              autoComplete="off"
              disabled={!live}
            />
            <button type="submit" className="control control-round control-send" aria-label={T("Send message")} disabled={!live || !draft.trim()}>
              <Send size={18} aria-hidden />
            </button>
            <button type="button" className="control control-round control-end" aria-label={T("End conversation")} onClick={() => conversation.endSession()}>
              <PhoneOff size={20} aria-hidden />
            </button>
          </form>
        </footer>
      ) : null}
    </div>
  );
}
