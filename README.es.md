# Generative UI para agentes de voz: un agente de atención al cliente con IA hecho con ElevenLabs

**Un agente de atención al cliente, por voz y por texto, cuya pantalla se dibuja sola mientras habla.** Riley consulta pedidos, cambia la dirección de envío después de verificar la identidad, reserva citas de reparación, explica paso a paso cómo poner en marcha un producto y pasa la conversación a una persona dejando un caso registrado. Mientras habla, la web muestra tarjetas interactivas (un pedido con un camión que avanza, huecos de cita con relojes, una guía animada) generadas a partir de las herramientas que llama el agente.

Este repositorio es una referencia completa y funcionando de **generative UI con agentes conversacionales**: un flujo de [ElevenLabs Agents](https://elevenlabs.io/agents), una web en React con el SDK de ElevenLabs y un servidor en Cloudflare Workers. Lo hice para el hackathon ElevenAgents de Londres (noviembre de 2026).

**[Demo en vivo](https://novamart-mock-backend.vidiv.workers.dev/es)** · **[Documentación para desarrolladores](https://novamart-mock-backend.vidiv.workers.dev/dev)** · **[Read in English](README.md)**

![La web de soporte: «Pregunta a Riley por un pedido, una devolución, un producto o una instalación»](docs/images/home.jpg)

> NovaMart, sus productos, pedidos y clientes son ficticios.

## Por qué

La mayoría de los agentes de voz son un prompt enorme con todas las herramientas a mano. Suenan muy bien en una demo y un día el modelo cambia la dirección de alguien sin comprobar quién es. Y cuando van en una pantalla, la pantalla es una transcripción: un muro de texto que hay que leer mientras se escucha.

Aquí probé dos ideas a la vez:

1. **El modelo habla, el flujo decide.** Lo arriesgado depende de datos que escribe el sistema, nunca de lo que dice el modelo. La herramienta que cambia una dirección existe en un solo nodo, y solo se entra con una condición que escribió el resultado de la verificación.
2. **La pantalla enseña lo que el sistema encontró.** El agente manda datos pequeños y tipados al navegador, y la web dibuja su propia interfaz. La voz lleva la conversación; la pantalla, los datos.

## Lo que hace

| Qué | Cómo |
| --- | --- |
| Estado de un pedido | Se repite el número, la consulta se ejecuta sola, tarjeta con un camión que avanza según el estado |
| Cambio de dirección | Verificación con cuenta y código postal, tres intentos contados, mapa, mantener pulsado para confirmar |
| Productos y devoluciones | Base de conocimiento, tarjetas de producto con el catálogo de la propia web, devolución con «mantén para aceptar» |
| Citas de reparación | Un procedimiento que puede empezar en cualquier momento: verificar, huecos reales de Cal.com, reservar una sola vez |
| Guías de instalación | Un paso por turno, con un dibujo isométrico interactivo que sigue el paso que se explica |
| Pasar a una persona | Reservar una llamada o que te llamen; se registra un caso en un CRM para que nadie vuelva a preguntar |
| Memoria entre llamadas | Mem0, solo para cuentas verificadas |
| Dos idiomas | Agentes en inglés y en español generados con el mismo flujo |
| Plegables | Diseño de libro y sobremesa para móviles de doble pantalla |

## Cómo se dibuja la pantalla

El agente nunca escribe interfaz. Llama a una **herramienta de cliente** con unos pocos campos, en el mismo turno en que habla. El navegador lo convierte en un componente propio, después de validar cada campo. Si falta un campo o viene mal, no se dibuja nada. Todo lo que sale en pantalla se puede pulsar en vez de decirlo, y todo se puede quitar.

## El agente

Lo genera [`agent/build_agent.py`](agent/build_agent.py) y se manda a ElevenLabs en una sola llamada: 33 nodos y 62 conexiones. La herramienta que cambia la dirección vive en un solo nodo, protegido por `auth_ok == true`, una variable que escribe la verificación y no el modelo. Los intentos fallidos se cuentan en una variable; al tercero, bloqueo con una frase fija. Hay 19 conversaciones simuladas que se pasan contra el agente real después de cada cambio.

Todos los porqués, en inglés: [`docs/design-decisions.md`](docs/design-decisions.md). El guion de la demo, en español: [`docs/demo-script-es.md`](docs/demo-script-es.md).

## Autor

**Cristóbal Olmedo** (Divina Machina), diseñador y tecnólogo creativo.

Licencia [MIT](LICENSE).
