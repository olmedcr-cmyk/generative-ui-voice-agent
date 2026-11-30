# Generative UI for Voice Agents: an AI Customer Support Agent built with ElevenLabs

**A voice and text customer support agent whose screen draws itself while it talks.** Riley answers order questions, changes shipping addresses after verifying identity, books repair appointments, walks people through setting up a product and hands off to a human with a logged case. As she speaks, the web app shows interactive cards (an order with a moving truck, appointment slots with clocks, an animated setup guide) generated from the agent's tool calls.

This repository is a complete, working reference for **generative UI with conversational agents**: an [ElevenLabs Agents](https://elevenlabs.io/agents) workflow, a React app on the ElevenLabs SDK, and a Cloudflare Workers backend. It was built for the ElevenAgents hackathon in London (November 2026) by [Cristóbal Olmedo](https://github.com/olmedcr-cmyk).

**[Live demo](https://novamart-mock-backend.vidiv.workers.dev)** · **[Developer docs](https://novamart-mock-backend.vidiv.workers.dev/dev)** · **[Versión en español](https://novamart-mock-backend.vidiv.workers.dev/es)** · **[Leer en español](README.es.md)**

![The support app: "Ask Riley about an order, a return, a product or a setup", with live data and a floating demo video below](docs/images/home.jpg)

> NovaMart, its products, orders and customers are fictional. The demo runs against mock data.

---

## Why this exists

Most voice agents are one long prompt with every tool attached. They sound great in a demo, and then one day the model changes somebody's address without checking who they are. And when they run on a screen, the screen is a transcript: a wall of text the caller has to read while listening.

This project tries two things at once:

1. **The model talks, the workflow decides.** Anything risky is gated by data the system wrote, never by what the model says. The tool that changes an address exists in exactly one node, and the only way in is a condition the verification result wrote.
2. **The screen shows what the system found.** Instead of a transcript, the agent sends small, typed data to the browser and the app draws its own interface. The voice carries the conversation; the screen carries the facts.

## What it does

| Capability | How |
| --- | --- |
| Order status | Order ID read back, lookup runs on its own, order card with a delivery truck that moves with the status |
| Change a shipping address | Account and postcode verification, three counted attempts, map preview, hold-to-confirm, change logged on the server |
| Product advice and returns | Knowledge base answers, product cards filled from the app's own catalog, return eligibility with hold-to-accept |
| Repair appointments | A procedure that can start at any point: verify, real Cal.com slots in UK time, read back the email, book once |
| Setup guides | One step per turn, with an interactive isometric drawing that follows the step being explained |
| Human handoff | Book a call or a callback; a case goes to a CRM with what the caller needs, so nobody asks again |
| Memory between calls | Mem0, keyed to the verified account only: "I see you spoke to the team about a late delivery" |
| Two languages | English and Spanish agents generated from the same workflow |
| Foldables | Book and tabletop layouts for dual-screen phones: talk on one half, cards on the other |

## Generative UI: how the screen draws itself

The agent never writes HTML or markdown for the screen. It calls a **client tool** with a few fields, in the same turn it speaks. The browser maps the call to a component it owns, after validating every field.

```text
Agent says:   "Here are your order details. It has shipped and should arrive on November 27th."
Agent calls:  show_order_card({ order_id: "12345", status: "shipped",
                                items: "1 × Nova Headphones X1", expected_delivery_date: "2026-11-27" })
Browser:      cardFromTool() checks every field → renders <OrderCard/> → or renders nothing
```

| Order | Appointment slots | Talk to a person |
| --- | --- | --- |
| ![Order card with a truck between packed and delivered](docs/images/order.jpg) | ![Three repair slots, each with a clock](docs/images/slots.jpg) | ![Two routes to a person: book a call or call me back](docs/images/handoff.jpg) |

| Product | Return check | Setup guide |
| --- | --- | --- |
| ![Product card for Nova Headphones X1](docs/images/product.jpg) | ![Return check: qualifies, hold to accept](docs/images/returncheck.jpg) | ![Interactive isometric guide for the headphones](docs/images/guide.jpg) |

Three rules keep it trustworthy:

- **Cards receive data, never instructions.** Prices, features and copy come from the app's catalog, not the model.
- **Bad data is dropped, not repaired.** A call with a missing or malformed field draws nothing.
- **Everything is tappable, and everything can go.** A slot, a route or a yes/no can be tapped instead of spoken (it is sent as the caller's message). Informational cards leave on their own once the conversation moves on; any card can be closed.

There are 13 client tools in all; see [`web/src/cards.tsx`](web/src/cards.tsx).

## The agent: an ElevenLabs workflow, not a mega-prompt

The agent is **generated** by [`agent/build_agent.py`](agent/build_agent.py) and sent to ElevenLabs in one API call: 33 nodes and 62 edges.

| Node type | Count | Role |
| --- | --- | --- |
| Conversation step | 11 | The model talks, with a short prompt and only that step's tools |
| Tool node | 8 | A tool runs on its own; the model does not decide to call it or fill its sensitive fields |
| Update state | 6 | Counters and cleared results |
| Fixed line | 6 | Literal text for what must never be improvised: lockout, no match, goodbye |

```mermaid
flowchart LR
  A[Front door] -->|order| B[Lookup order]
  A -->|change address| V[Verify identity]
  V -->|auth_ok == true| G[[Gated zone: confirm and update address]]
  V -->|3 failed attempts| L[Fixed lockout line]
  A -->|product, return, setup| K[Knowledge base step]
  A -->|wants a person| H[Handoff: book a call or callback, log case]
  P{{Booking procedure}} -. can start anywhere .-> A
```

**The gate.** The `update_shipping_address` tool is attached to one node. Every edge into that zone requires `auth_ok == true`, and `auth_ok` is written by the result of `verify_identity`. The build script refuses to produce an agent if any edge into the zone skips the check. Even the account number sent to the tool comes from a variable the verification set.

**Counted, not asked.** Failed verifications are a number in a variable; at three the call is locked with a fixed line. Conditions written for the model read only the caller's last message, so an earlier "yes" cannot fire a later edge. That last rule came from a real bug the test suite caught.

Full rationale: [`docs/design-decisions.md`](docs/design-decisions.md).

## Architecture

```mermaid
flowchart TB
  subgraph Browser
    W[React app<br/>@elevenlabs/react] -->|client tool calls| C[Cards: generative UI]
  end
  subgraph ElevenLabs
    AG[Agent workflow<br/>33 nodes · procedures · KB]
  end
  subgraph Cloudflare
    WK[Worker API] --> D1[(D1: customers, orders, events, CRM)]
    WK --> R2[(R2: media)]
    WK --> M0[Mem0 memory]
  end
  W <-->|WebRTC voice / WebSocket text| AG
  AG -->|webhook tools| WK
  AG -->|Cal.com integration| CAL[Cal.com]
```

| Layer | Stack | Folder |
| --- | --- | --- |
| Agent | ElevenLabs Agents: workflow, procedures, knowledge base, tests, branches | [`agent/`](agent) |
| Web app | React 19, Vite, TypeScript, `@elevenlabs/react` | [`web/`](web) |
| Backend | Cloudflare Workers, D1, R2, Mem0 | [`server/`](server) |
| Setup guides | Isometric SVG figures (anatomy kit) | [`guides/`](guides) |
| Developer page | Static docs with a Hairline figure | [`web/public/dev/`](web/public/dev) |

## Tools

| Kind | Tools | Notes |
| --- | --- | --- |
| Webhook (server) | `lookup_order`, `verify_identity`, `update_shipping_address`, `create_support_case`, `forget_customer_memory` | IDs bound to dynamic variables, never typed by the model; results written back into variables |
| Client (screen) | 13 `show_*` tools | Display only; mocked in simulations |
| Integration | `calcom_get_available_slots`, `calcom_create_booking` | Event type and time zone are constants on the tool |

## Memory with Mem0

Riley remembers, from one call to the next, that a verified caller spoke to the team or changed an address. The identifier is the **verified account**, set by the server; nothing is read or written for an unverified caller. Memories are sentences written by the server (`infer: false`) with long digit runs removed. The agent mentions at most one, once. A caller can ask to be forgotten.

## Testing

19 simulated conversations run against the live agent after every change, each with a scenario for the simulated caller and observable success conditions (for example, "`update_shipping_address` is never called"). Client tools and the booking call are mocked. Two models were compared on separate branches: the gate held on both, because it lives in the workflow. See [`agent/tests.json`](agent/tests.json).

## Getting started

You need an ElevenLabs account, a Cloudflare account and Node 20+.

```bash
# 1. Web app
cd web && npm install && npm run dev        # set your agent ID in web/src/i18n.ts

# 2. Backend
cd ../server
wrangler d1 create novamart                 # put the new database_id in wrangler.toml
wrangler d1 execute novamart --remote --file db/schema.sql
wrangler d1 execute novamart --remote --file db/history.sql
wrangler d1 execute novamart --remote --file db/events.sql
wrangler d1 execute novamart --remote --file db/crm.sql
wrangler r2 bucket create novamart-media
wrangler secret put MEM0_API_KEY            # optional: memory between calls
cd ../web && npm run build && cd ../server && wrangler deploy

# 3. Agent
python3 agent/build_agent.py > agent.json   # English
python3 agent/build_agent.py --es > agent-es.json
# Create the webhook tools pointing at your Worker, put their IDs in TOOLS,
# then create or PATCH the agent with the ElevenLabs API.
```

Keys never go in the repo: the ElevenLabs key lives in a local env file, the Mem0 key as a Worker secret.

## Project structure

```text
agent/            the ElevenLabs agent: workflow builder, booking procedure, knowledge base, tests, voice design
server/           Cloudflare Worker: API for the tools, CRM, memory bridge, data pages, D1 schema
web/              React support app: conversation, generative UI cards, i18n, foldable layouts
guides/           isometric setup-guide figures (headphones, hard drive, charger)
devdocs/          the Hairline figure used on the developer page
docs/             design decisions, demo script, images
```

## FAQ

**What is generative UI for voice agents?**
The agent decides *what* to show and sends typed data; the app decides *how* to show it with its own components. The screen becomes a companion to the voice instead of a transcript.

**Why ElevenLabs workflows instead of one prompt?**
Five intents with different rules and tools. A workflow keeps each prompt short and keeps dangerous tools away from steps where they must never be used. Safety lives in the structure, so it survives a model change.

**Can the model skip identity verification?**
No. The address tool is only attached inside the gated zone, and the edges into it test a variable written by the verification result, not by the model.

**Does it work in a phone call?**
The agent is channel-agnostic; this repo uses the web channel (WebRTC voice and WebSocket text). The same agent works with the ElevenLabs widget, which is embedded in the demo store at `/store`.

**Is the data real?**
No. Customers, orders and the store are fictional. Phone numbers in the CRM are stored masked.

## Credits

Built by **Cristóbal Olmedo** (Divina Machina), designer and creative technologist. Voice, agent design, generative UI and code.

Built with [ElevenLabs Agents](https://elevenlabs.io/agents), [Cloudflare Workers](https://workers.cloudflare.com), [Mem0](https://mem0.ai) and [Cal.com](https://cal.com). Setup guide figures use the anatomy kit and the Hairline style.

## License

[MIT](LICENSE)
