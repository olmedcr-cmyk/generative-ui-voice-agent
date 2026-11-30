-- Registro de atención: una fila por cada llamada a una herramienta, escrita por el servidor en el momento.
-- conversation_id lo rellena ElevenLabs (variable del sistema), no el modelo.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,           -- order_lookup | order_not_found | verified | verification_failed | address_changed | address_change_refused
  account_number TEXT,
  order_id TEXT,
  detail TEXT
);
CREATE INDEX IF NOT EXISTS events_conversation ON events (conversation_id, id);
