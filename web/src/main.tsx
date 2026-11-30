import { LANG } from "./i18n";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConversationProvider } from "@elevenlabs/react";
import { App } from "./App";
import "./styles.css";
import "./duo";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConversationProvider>
      <App />
    </ConversationProvider>
  </StrictMode>,
);

// Título e idioma del documento según la ruta.
if (LANG === "es") { document.title = "NovaMart Soporte"; document.documentElement.lang = "es"; }
