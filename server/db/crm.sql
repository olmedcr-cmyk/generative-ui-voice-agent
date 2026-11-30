-- CRM ficticio: un caso por cada traspaso a una persona. Lo escribe la herramienta create_support_case.
-- El teléfono se guarda enmascarado (solo las dos últimas cifras): la página /crm es pública.
CREATE TABLE IF NOT EXISTS crm_cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  conversation_id TEXT,
  account_number TEXT,
  customer_name TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  summary TEXT NOT NULL,
  contact_choice TEXT NOT NULL CHECK (contact_choice IN ('callback', 'booked_call')),
  phone_masked TEXT,
  status TEXT NOT NULL DEFAULT 'open'
);
