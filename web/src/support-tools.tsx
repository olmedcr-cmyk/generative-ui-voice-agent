import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { SupportOutcome } from "./cards";
import { T } from "./i18n";

// Política de la tienda ficticia: agent/kb/faq.md y agent/kb/returns.md.
const FAQ = [
  {
    topic: "Shipping times and costs",
    answer: "NovaMart ships within the United States. Standard delivery takes 3–5 business days and costs $5.99, or is free on orders of $50 or more. Express delivery takes 2 business days and costs $14.99.",
    action: "Track my order",
    opener: "I'd like to check on an order.",
  },
  {
    topic: "Returns and refunds",
    answer: "Most items can be returned within 30 days of delivery with the order number or confirmation email, original packaging and accessories. Opened electronics generally cannot be returned for a refund. If the item arrived damaged or wrong, it can be returned free within 30 days, even when opened. Refunds take 5–7 business days after inspection.",
    action: "Check my return",
    opener: "I'd like to return something.",
  },
  {
    topic: "Warranty and faulty items",
    answer: "NovaMart-brand products have a one-year limited warranty from delivery for manufacturing defects. It excludes accidents, liquid damage and normal wear. Have your order number ready for a claim.",
    action: "Ask about my warranty",
    opener: "I have a faulty product and I'd like to know how to make a warranty claim.",
  },
] as const;

export function SupportFaq({ onAsk }: { onAsk: (message: string) => void }) {
  return (
    <section className="support-faq" aria-labelledby="support-faq-title">
      <h2 id="support-faq-title">{T("Help at a glance")}</h2>
      {FAQ.map(({ topic, answer, action, opener }) => (
        <details name="support-faq" key={topic}>
          <summary>{T(topic)}</summary>
          <p>{T(answer)}</p>
          <button type="button" className="support-link" onClick={() => onAsk(T(opener))}>{T(action)}</button>
        </details>
      ))}
    </section>
  );
}

export function SupportRecap({ outcomes }: { outcomes: SupportOutcome[] }) {
  const [copyStatus, setCopyStatus] = useState("");

  async function copy() {
    const summary = [T("NovaMart support summary"), ...outcomes.map(({ title, detail }) => `${title} — ${detail}`)].join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      setCopyStatus(T("Summary copied"));
    } catch {
      setCopyStatus(T("Couldn't copy. You can select the summary and copy it manually."));
    }
  }

  return (
    <section className="card support-recap" aria-labelledby="support-recap-title">
      <header className="support-recap-head">
        <h2 className="card-title" id="support-recap-title">{T("Support summary")}</h2>
        <button type="button" className="control" onClick={copy}><Copy size={16} aria-hidden /> {T("Copy summary")}</button>
      </header>
      <ul>
        {outcomes.map(({ key, title, detail }) => (
          <li key={key}><Check size={17} aria-hidden /><div><strong>{title}</strong><p>{detail}</p></div></li>
        ))}
      </ul>
      <div role="status" className="card-note">{copyStatus}</div>
    </section>
  );
}
