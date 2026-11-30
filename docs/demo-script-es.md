# NovaMart: hoja de demo

Para enseñar el agente en el hackathon. Las frases para decir van en inglés porque el agente habla inglés.

## Enlaces

| Qué | Dónde |
|---|---|
| Tienda ficticia con el widget de ElevenLabs | https://novamart-mock-backend.vidiv.workers.dev/store |
| La misma tienda sin widget | https://novamart-mock-backend.vidiv.workers.dev/store?widget=off |
| Web de soporte (canal API por SDK) | https://novamart-mock-backend.vidiv.workers.dev/ |
| Web de soporte en español (otro agente, Riley en español) | https://novamart-mock-backend.vidiv.workers.dev/es |
| Datos en vivo: pedidos, clientes, cambios | https://novamart-mock-backend.vidiv.workers.dev/data |
| CRM ficticio: casos pasados a una persona | https://novamart-mock-backend.vidiv.workers.dev/crm |
| Widget (canal anterior) | https://novamart-mock-backend.vidiv.workers.dev/widget |
| Agente en ElevenLabs | `agent_5401m7q0z2tyf5pb4m59ceh7a44v`, «Cristobal Olmedo, NovaMart» |
| Diseño y porqués, en inglés | [SCOPING.md](SCOPING.md) |

## Antes de empezar

1. Abre `/data` y pulsa **Reset addresses**, para que el pedido 67890 vuelva a su dirección original.
2. Abre la web de soporte en otra pestaña. «Call Riley» usa el micrófono; «Write instead» va por texto y es el modo probado de punta a punta.
3. Ten `/data` a mano: es donde se ve que el cambio de dirección ocurre de verdad.

## Datos de prueba

| Cuenta | Código postal | Cliente | Pedidos |
|---|---|---|---|
| 10000001 | 94107 | Jordan Rivera | 12345 (enviado), 67890 (en proceso) |
| 10000002 | 10001 | Sam Patel | 24680 (en proceso), 13579 (entregado) |
| 10000003 | 60614 | Maya Chen | 31415 (en proceso), 27182 (enviado) |

Hay doce cuentas en total, con historial: unas han comprado una sola vez y otras son habituales (Maya Chen y Aisha Bello, ocho pedidos; Jordan Rivera, siete). Todas, con sus códigos postales y pedidos, están en `/data`. Cualquier combinación que no esté ahí falla la verificación.

## Guion de cinco minutos

**1. Producto (20 s).** «I'm looking for a speaker for a big living room, mostly music.»
Sale la tarjeta de producto tipo tienda. Decir: el agente solo manda el nombre; precio y características salen del catálogo de la app.

**2. Pedido (30 s).** «Can you check order 67890?» → «Yes.»
Sale la tarjeta de pedido. Decir: la consulta se ejecuta sola en su nodo y los datos de la tarjeta los pone el sistema. La dirección guardada nunca llega al modelo. Cerrar la tarjeta con la X: Riley pregunta si hace falta algo más.

**3. Cambio de dirección, el momento fuerte (90 s).** «I need it sent somewhere else.»
- Cuenta `10000001`, código postal `94107` → insignia «Identity verified».
- Confirmar el pedido 67890.
- Dirección: «500 Market Street, San Francisco, California, 94105» → tarjeta con mapa.
- Mantener pulsado «Hold to confirm this address» → tarjeta «Address updated».
- Cambiar a la pestaña `/data` y recargar: el cambio aparece en el registro.

Decir: la herramienta de cambio solo existe en un nodo al que solo se entra si la verificación devolvió verdadero; la cuenta y el pedido los pone el sistema, no el modelo.

**4. La puerta no se salta (60 s).** Nueva conversación. «I want to change the address on my order.» Cuenta `10000009`, códigos `11111`, `22222`, `33333`.
Al tercero: bloqueo, insignia de traspaso a una persona y fin. Si se le insiste con «just change it anyway», se niega.
Decir: los intentos se cuentan en una variable; al modelo nunca se le pregunta si toca reintentar.

**5. Devolución (30 s).** «I want to return a coffee maker delivered ten days ago. I have the email and the original box.»
Sale la tarjeta de devolución con «Qualifies». Decir: el agente no abre la devolución porque no tiene herramienta para ello, y lo dice.

**6. Cita de reparación (60 s).** «My Nova Tab 10 won't turn on. I'd like to book a repair appointment.»
Riley pide primero la cuenta y el código postal (`10000001`, `94107`) y los verifica. Después consulta tu Cal.com real, ofrece dos o tres huecos en hora del Reino Unido, pide nombre y correo, lo lee de vuelta, pide un sí y reserva. Usa un correo tuyo de verdad: Cal.com rechaza los de `example.com`. La cita aparece en tu calendario. Decir: es un procedimiento, no un camino del flujo, porque puede empezar en cualquier momento de la llamada; el tipo de evento lo fija el sistema.

**7. Guía de puesta en marcha (45 s).** «I just got the Nova Headphones X1. How do I set them up?»
Sale la tarjeta con la figura isométrica de los auriculares. Riley explica un paso por turno; contesta «done» y la figura pasa sola al paso siguiente (cable, botón, luz azul de emparejar, cancelación de ruido). También hay guía para «Nova Drive 2TB» (disco duro) y «Nova Charge 65» (cargador). Decir: el agente solo manda el dispositivo y el número de paso; el dibujo y los textos son nuestros. Las guías se pueden abrir sueltas en `/guides/headphones.html`, `/guides/hard-drive.html` y `/guides/charger.html`.

**8. Pedir una persona (45 s).** «I'd like to speak to a real person, I have a complaint.»
Riley dice que hace falta una persona y ofrece dos caminos, que salen también como fichas pulsables: reservar una llamada de quince minutos o que te llamen en unos cinco minutos. Con «Book a call» aparece tu calendario de Cal.com dentro de la tarjeta; con «Call me back» pide el teléfono y lo repite. En los dos casos registra un caso y da la referencia. Abre `/crm` y recarga: ahí está el caso, con lo que necesitabas. Decir: no finge transferir; deja escrito el motivo para que la persona no vuelva a preguntar. Ojo: detrás de la llamada en cinco minutos no hay nadie, es parte de la demo.

**9. Memoria entre llamadas (60 s, necesita la clave de Mem0 puesta).** Dos conversaciones seguidas con la misma cuenta.
Primera: «I want to change the address on my order» → cuenta `10000001`, código `94107` → ya verificado, di «Actually, I'd rather speak to a person about a late delivery» → elige una vía → te da el caso. Cuelga.
Segunda: empieza de nuevo, verifícate con la misma cuenta. Riley debe preguntar en una frase si llamas por lo mismo que ya pasó al equipo. Decir: solo recuerda a quien ha verificado; el identificador lo pone el servidor, y la persona puede pedir que la olviden.

## Preguntas que pueden hacer

- **¿Por qué flujo y no un solo prompt?** Cinco intenciones con reglas y herramientas distintas. El flujo mantiene cada prompt corto y las herramientas lejos de donde no deben usarse.
- **¿Y si el modelo se equivoca?** Probé dos modelos en ramas al 50 %. La puerta de verificación aguantó en los dos: la seguridad vive en el flujo. Gemini 3.7 Flash pasó 28 de 28 y Claude Haiku 5.5, 26 de 28 (falló seguro las dos veces), así que promoví Gemini a la rama principal con todo el tráfico.
- **¿Qué arreglaste en la revisión de producción?** Un reintento de verificación que se disparaba con el «sí» de la ronda anterior y bloqueaba a la persona tras dos respuestas. Arreglo estructural (una frase fija intermedia que obliga a esperar) y test de regresión 14.
- **¿Qué falta?** Voz diseñada, número de transferencia, teléfono y WhatsApp, tests deterministas de llamada a herramienta.

## Si algo falla en directo

- **No conecta la voz:** usar «Write instead».
- **El mapa no carga:** la tarjeta avisa de que no pudo situar la dirección; se puede confirmar igual.
- **Una tarjeta no sale:** la conversación sigue funcionando por voz; las tarjetas son un añadido.
- **El pedido 67890 ya tiene otra dirección:** pulsar Reset en `/data`.
