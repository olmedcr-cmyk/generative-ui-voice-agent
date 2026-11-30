-- Historial de atención: una fila por conversación terminada, escrita por el webhook de fin de llamada.
CREATE TABLE IF NOT EXISTS interactions (
  conversation_id TEXT PRIMARY KEY,
  occurred_at TEXT NOT NULL,
  duration_secs INTEGER,
  account_number TEXT,          -- cuenta verificada, o la dueña del pedido consultado si no hubo verificación
  customer_name TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  verify_attempts INTEGER NOT NULL DEFAULT 0,
  intent TEXT,
  outcome TEXT,
  orders_consulted TEXT,        -- números de pedido separados por comas
  last_order_status TEXT,
  address_changed_order TEXT,
  events TEXT NOT NULL,         -- frases legibles: qué pasó en la llamada
  summary TEXT,
  branch_id TEXT
);
CREATE INDEX IF NOT EXISTS interactions_account ON interactions (account_number, occurred_at);
