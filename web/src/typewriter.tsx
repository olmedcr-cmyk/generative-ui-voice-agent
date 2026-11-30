import { useEffect, useState } from "react";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Escribe el texto palabra a palabra; cada palabra entra con un fundido. */
export function Typewriter({ text, className }: { text: string; className?: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  const [shown, setShown] = useState(() => (reducedMotion() ? words.length : 0));

  useEffect(() => {
    if (reducedMotion()) {
      setShown(words.length);
      return;
    }
    setShown(0);
    // Ritmo de habla: pausa breve tras una coma y más larga al acabar una frase.
    let timer = 0;
    let count = 0;
    const next = () => {
      count += 1;
      setShown(count);
      if (count >= words.length) return;
      const word = words[count - 1];
      const pause = /[.?!…]$/.test(word) ? 520 : /[,;:]$/.test(word) ? 300 : 150;
      timer = window.setTimeout(next, pause);
    };
    timer = window.setTimeout(next, 250);
    return () => window.clearTimeout(timer);
    // Se reinicia solo cuando cambia el texto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    // El lector de pantalla recibe la frase entera; las palabras animadas son solo visuales.
    <p className={className} aria-label={text}>
      <span aria-hidden>
        {/* Todas las palabras ocupan su sitio desde el principio: el texto no se recoloca al aparecer */}
        {words.map((word, index) => (
          <span key={`${index}-${word}`} className={index < shown ? "word" : "word-wait"}>{word} </span>
        ))}
      </span>
    </p>
  );
}
