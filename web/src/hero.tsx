import { useEffect, useRef, useState } from "react";
import { LANG, T } from "./i18n";
import {
  BadgeCheck, Banknote, BatteryCharging, Bluetooth, BookOpen, Box, Cable, CalendarDays, Clock, Coffee, Fan, HardDrive,
  Headphones, MapPin, Package, Plug, Receipt, RotateCcw, Speaker, Tablet, Truck, Undo2, Wind,
  type LucideIcon,
} from "lucide-react";

// Título de bienvenida con palabras vivas. Al pasar por una palabra clave se enciende y
// aparecen alrededor iconos de ese tema (idea del hero de Figma Community, de Daniel Destefanis).
// Las fichas con emoji dentro de la frase siguen el estilo de los titulares de Cal.com.

export type Topic = "order" | "return" | "product" | "setup";

const TOPICS: Record<Topic, { word: string; emoji: string; opener: string; icons: LucideIcon[] }> = {
  order: { word: LANG === "es" ? "pedido" : "order", emoji: "📦", opener: T("I'd like to check on an order."), icons: [Package, Truck, MapPin, Clock, Receipt, Box, CalendarDays] },
  return: { word: LANG === "es" ? "devolución" : "return", emoji: "↩️", opener: T("I'd like to return something."), icons: [RotateCcw, Undo2, BadgeCheck, CalendarDays, Receipt, Banknote, Box] },
  product: { word: LANG === "es" ? "producto" : "product", emoji: "🛍️", opener: T("I'm looking for a product."), icons: [Headphones, Speaker, Tablet, Coffee, Fan, Wind, Package] },
  setup: { word: LANG === "es" ? "instalación" : "setup", emoji: "🔌", opener: T("I need help setting up a product."), icons: [BookOpen, Plug, HardDrive, Bluetooth, BatteryCharging, Cable, Headphones] },
};
const ORDER: Topic[] = ["order", "return", "product", "setup"];

// Siete sitios alrededor del título: tres a cada lado y uno arriba. En porcentaje de la caja.
const SLOTS = [
  { x: 1, y: 4, r: -12 }, { x: 9, y: 44, r: 8 }, { x: 0, y: 84, r: -6 },
  { x: 92, y: 0, r: 10 }, { x: 85, y: 42, r: -8 }, { x: 93, y: 82, r: 12 }, { x: 50, y: -24, r: 4 },
];
const TINTS = ["blue", "violet", "green", "amber", "pink", "ink", "blue"];

type Props = { onPick: (opener: string) => void };

export function Hero({ onPick }: Props) {
  const [active, setActive] = useState<Topic | null>(null);
  const held = useRef(false); // la persona está encima de una palabra: no se cambia sola

  // Sin nadie encima, los temas se van turnando despacio para que el título esté vivo.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let at = -1;
    const timer = window.setInterval(() => {
      if (held.current) return;
      at = (at + 1) % ORDER.length;
      setActive(ORDER[at]);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  const hold = (topic: Topic) => { held.current = true; setActive(topic); };
  const release = () => { held.current = false; };

  const word = (topic: Topic) => {
    const { word: label, emoji, opener } = TOPICS[topic];
    return (
      <button
        type="button"
        className="hero-word"
        data-on={active === topic || undefined}
        onPointerEnter={() => hold(topic)}
        onPointerLeave={release}
        onFocus={() => hold(topic)}
        onBlur={release}
        onClick={() => onPick(opener)}
        aria-label={LANG === "es" ? `${label}: escribir a Riley sobre esto` : `${label}: write to Riley about it`}
      >
        <span className="hero-emoji" aria-hidden>{emoji}</span>
        {label}
      </button>
    );
  };

  return (
    <div className="hero">
      <div className="hero-floats" aria-hidden>
        {ORDER.map((topic) =>
          TOPICS[topic].icons.map((Icon, index) => {
            const slot = SLOTS[index];
            return (
              <span
                key={`${topic}-${index}`}
                className="hero-float"
                data-on={active === topic || undefined}
                data-tint={TINTS[index]}
                style={{
                  left: `${slot.x}%`, top: `${slot.y}%`,
                  ["--turn" as string]: `${slot.r}deg`,
                  ["--from-x" as string]: `${(50 - slot.x) * 0.5}px`,
                  ["--from-y" as string]: `${(50 - slot.y) * 0.3}px`,
                  ["--wait" as string]: `${index * 45}ms`,
                }}
              >
                <Icon size={22} strokeWidth={1.8} />
              </span>
            );
          }),
        )}
      </div>
      {LANG === "es" ? (
        <h1 className="hero-title">
          Pregunta a{" "}
          <span className="hero-chip">
          <span className="hero-chip-wave" aria-hidden><i /><i /><i /></span>
          Riley
          <span className="hero-chip-tag">{T("AI")}</span>
        </span>{" "}
          por un <span className="hero-keep">{word("order")},</span> una <span className="hero-keep">{word("return")},</span> un{" "}
          {word("product")} o una <span className="hero-keep">{word("setup")}.</span>
        </h1>
      ) : (
        <h1 className="hero-title">
          Ask{" "}
          <span className="hero-chip">
          <span className="hero-chip-wave" aria-hidden><i /><i /><i /></span>
          Riley
          <span className="hero-chip-tag">{T("AI")}</span>
        </span>{" "}
          about an <span className="hero-keep">{word("order")},</span> a <span className="hero-keep">{word("return")},</span> a{" "}
          {word("product")} or a <span className="hero-keep">{word("setup")}.</span>
        </h1>
      )}
    </div>
  );
}
