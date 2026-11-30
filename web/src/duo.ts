// Posturas de un plegable tipo iPhone Duo (pantalla exterior pequeña, interior grande con bisagra).
//   - cerrado:    una sola pantalla estrecha; es el diseño de móvil de siempre.
//   - libro:      abierto del todo, dos mitades lado a lado con la bisagra vertical en medio.
//   - sobremesa:  medio abierto y apoyado, dos mitades una sobre otra con la bisagra horizontal.
// El navegador lo dice con los "viewport segments". Para probarlo en un ordenador se puede forzar
// con ?duo=book o ?duo=tabletop. El CSS solo mira el atributo data-duo del documento.
type Posture = "book" | "tabletop" | null;

const forced = new URLSearchParams(window.location.search).get("duo");
const book = window.matchMedia("(horizontal-viewport-segments: 2)");
const tabletop = window.matchMedia("(vertical-viewport-segments: 2)");

function posture(): Posture {
  if (forced === "book" || forced === "tabletop") return forced;
  if (book.matches) return "book";
  if (tabletop.matches) return "tabletop";
  return null;
}

function apply() {
  const now = posture();
  if (now) document.documentElement.dataset.duo = now;
  else delete document.documentElement.dataset.duo;
}

apply();
book.addEventListener("change", apply);
tabletop.addEventListener("change", apply);
