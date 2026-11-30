// Catálogo de NovaMart. Es la misma información que el documento de la base de conocimiento
// (agent/kb/catalog.md). La tarjeta de producto se pinta desde aquí: el agente solo envía
// el nombre, nunca el precio ni las características.
export type Product = {
  name: string;
  category: "Electronics" | "Home goods";
  price: number;
  summary: string;
  bestFor: string;
};

export const CATALOG: Record<string, Product> = Object.fromEntries(
  (
    [
      { name: "Nova Headphones X1", category: "Electronics", price: 149, summary: "Over-ear wireless headphones with active noise cancelling and thirty hours of battery.", bestFor: "Commuting and travel" },
      { name: "Nova Buds Go", category: "Electronics", price: 59, summary: "True wireless earbuds, sweat resistant, twenty-four hours with the case.", bestFor: "Workouts and a lower budget" },
      { name: "Nova Smart Speaker Mini", category: "Electronics", price: 79, summary: "Compact voice-controlled speaker with multi-room pairing and a microphone mute switch.", bestFor: "Kitchens and bedrooms" },
      { name: "Nova Smart Speaker Max", category: "Electronics", price: 179, summary: "Room-filling stereo sound with a built-in smart home hub.", bestFor: "Living rooms" },
      { name: "Nova Tab 10", category: "Electronics", price: 249, summary: "Ten-inch full HD tablet with sixty-four gigabytes and twelve hours of battery.", bestFor: "Reading, video and light work" },
      { name: "Nova Brew Pro", category: "Home goods", price: 129, summary: "Twelve-cup programmable coffee maker with a thermal carafe and auto shut-off.", bestFor: "Several cups a day" },
      { name: "Nova Air Fryer 5", category: "Home goods", price: 99, summary: "Five-quart air fryer with eight presets and a dishwasher-safe basket.", bestFor: "Two to four people" },
      { name: "Nova Clean Bot S2", category: "Home goods", price: 299, summary: "Robot vacuum with room mapping and ninety minutes of runtime. It does not mop.", bestFor: "Hard floors and low-pile carpet" },
      { name: "Nova Pure Air 300", category: "Home goods", price: 189, summary: "HEPA air purifier for rooms up to three hundred square feet, with a quiet night mode.", bestFor: "Bedrooms and home offices" },
      { name: "Nova Blend 900", category: "Home goods", price: 89, summary: "Nine-hundred-watt blender with a sixty-ounce jar and a travel cup.", bestFor: "Smoothies and everyday blending" },
    ] satisfies Product[]
  ).map((p) => [p.name, p]),
);
