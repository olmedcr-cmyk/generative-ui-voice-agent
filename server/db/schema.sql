-- NovaMart: datos ficticios para el laboratorio. Se puede volver a cargar entero con este archivo.
-- Después de cargarlo, aplicar db/history.sql: añade el historial de pedidos y los clientes habituales.
DROP TABLE IF EXISTS address_changes;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS products;

CREATE TABLE products (
  sku TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, category TEXT NOT NULL,
  price REAL NOT NULL, summary TEXT NOT NULL, best_for TEXT NOT NULL
);
CREATE TABLE customers (
  account_number TEXT PRIMARY KEY, postcode TEXT NOT NULL, customer_name TEXT NOT NULL, email TEXT NOT NULL
);
CREATE TABLE orders (
  order_id TEXT PRIMARY KEY, account_number TEXT NOT NULL REFERENCES customers(account_number),
  status TEXT NOT NULL CHECK (status IN ('processing', 'shipped', 'delivered')),
  delivery_in_days INTEGER NOT NULL, shipping_address TEXT NOT NULL, fulfillment_center TEXT NOT NULL,
  updated_at TEXT
);
CREATE TABLE order_items (
  order_id TEXT NOT NULL REFERENCES orders(order_id), sku TEXT NOT NULL REFERENCES products(sku), qty INTEGER NOT NULL
);
CREATE TABLE address_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, account_number TEXT NOT NULL,
  old_address TEXT NOT NULL, new_address TEXT NOT NULL, changed_at TEXT NOT NULL
);

INSERT INTO products VALUES
 ('NM-HX1', 'Nova Headphones X1', 'Electronics', 149, 'Over-ear wireless headphones with active noise cancelling and thirty hours of battery.', 'Commuting and travel'),
 ('NM-BGO', 'Nova Buds Go', 'Electronics', 59, 'True wireless earbuds, sweat resistant, twenty-four hours with the case.', 'Workouts and a lower budget'),
 ('NM-SSM', 'Nova Smart Speaker Mini', 'Electronics', 79, 'Compact voice-controlled speaker with multi-room pairing and a microphone mute switch.', 'Kitchens and bedrooms'),
 ('NM-SSX', 'Nova Smart Speaker Max', 'Electronics', 179, 'Room-filling stereo sound with a built-in smart home hub.', 'Living rooms'),
 ('NM-T10', 'Nova Tab 10', 'Electronics', 249, 'Ten-inch full HD tablet with sixty-four gigabytes and twelve hours of battery.', 'Reading, video and light work'),
 ('NM-BRW', 'Nova Brew Pro', 'Home goods', 129, 'Twelve-cup programmable coffee maker with a thermal carafe and auto shut-off.', 'Several cups a day'),
 ('NM-AF5', 'Nova Air Fryer 5', 'Home goods', 99, 'Five-quart air fryer with eight presets and a dishwasher-safe basket.', 'Two to four people'),
 ('NM-CB2', 'Nova Clean Bot S2', 'Home goods', 299, 'Robot vacuum with room mapping and ninety minutes of runtime. It does not mop.', 'Hard floors and low-pile carpet'),
 ('NM-PA3', 'Nova Pure Air 300', 'Home goods', 189, 'HEPA air purifier for rooms up to three hundred square feet, with a quiet night mode.', 'Bedrooms and home offices'),
 ('NM-B90', 'Nova Blend 900', 'Home goods', 89, 'Nine-hundred-watt blender with a sixty-ounce jar and a travel cup.', 'Smoothies and everyday blending');

-- Las dos primeras cuentas y los pedidos 12345 y 67890 son las credenciales de prueba del encargo.
INSERT INTO customers VALUES
 ('10000001', '94107', 'Jordan Rivera', 'jordan.rivera@example.com'),
 ('10000002', '10001', 'Sam Patel', 'sam.patel@example.com'),
 ('10000003', '60614', 'Maya Chen', 'maya.chen@example.com'),
 ('10000004', '78701', 'Diego Alvarez', 'diego.alvarez@example.com'),
 ('10000005', '98101', 'Priya Nair', 'priya.nair@example.com'),
 ('10000006', '02139', 'Tom Becker', 'tom.becker@example.com');

INSERT INTO orders VALUES
 ('12345', '10000001', 'shipped',    3, '742 Evergreen Terrace, Springfield', 'FC-WEST-03', NULL),
 ('67890', '10000001', 'processing', 6, '1600 Pennsylvania Ave NW, Washington DC', 'FC-EAST-01', NULL),
 ('24680', '10000002', 'processing', 5, '350 Fifth Avenue, New York, NY 10118', 'FC-EAST-01', NULL),
 ('13579', '10000002', 'delivered',  0, '350 Fifth Avenue, New York, NY 10118', 'FC-EAST-01', NULL),
 ('31415', '10000003', 'processing', 4, '2001 N Clark St, Chicago, IL 60614', 'FC-CENTRAL-02', NULL),
 ('27182', '10000003', 'shipped',    2, '2001 N Clark St, Chicago, IL 60614', 'FC-CENTRAL-02', NULL),
 ('16180', '10000004', 'processing', 7, '600 Congress Ave, Austin, TX 78701', 'FC-CENTRAL-02', NULL),
 ('11235', '10000005', 'shipped',    1, '400 Pine St, Seattle, WA 98101', 'FC-WEST-03', NULL),
 ('80808', '10000005', 'processing', 6, '400 Pine St, Seattle, WA 98101', 'FC-WEST-03', NULL),
 ('42424', '10000006', 'delivered',  0, '77 Massachusetts Ave, Cambridge, MA 02139', 'FC-EAST-01', NULL);

INSERT INTO order_items VALUES
 ('12345', 'NM-HX1', 1),
 ('67890', 'NM-SSM', 2),
 ('24680', 'NM-T10', 1), ('24680', 'NM-BGO', 1),
 ('13579', 'NM-BRW', 1),
 ('31415', 'NM-CB2', 1),
 ('27182', 'NM-AF5', 1), ('27182', 'NM-B90', 1),
 ('16180', 'NM-SSX', 1),
 ('11235', 'NM-PA3', 2),
 ('80808', 'NM-HX1', 1), ('80808', 'NM-SSM', 1),
 ('42424', 'NM-BGO', 2);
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
