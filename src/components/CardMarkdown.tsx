import React from "react";
import { App, MarkdownRenderer } from "obsidian";
import type { ItemView } from "obsidian";
import { Card } from "../types";

type Props = { app: App; view: ItemView; card: Card };

export default function CardMarkdown({ app, view, card }: Props) {
  const qRef = React.useRef<HTMLDivElement | null>(null);
  const aRef = React.useRef<HTMLDivElement | null>(null);
  const [showAnswer, setShowAnswer] = React.useState(false);

  // Frage rendern
  React.useEffect(() => {
    let stop = false;
    (async () => {
      if (!qRef.current) return;
      qRef.current.replaceChildren();
      const md = `**Q:** ${card.q}`;
      if (!stop) await MarkdownRenderer.render(app, md, qRef.current, card.file, view);
    })();
    return () => { stop = true; };
  }, [app, view, card.q, card.file]);

  // Antwort rendern, wenn sichtbar
  React.useEffect(() => {
    if (!showAnswer || !card.a) return;
    let stop = false;
    (async () => {
      if (!aRef.current) return;
      aRef.current.replaceChildren();
      const md = `**A:**\n${card.a}`;
      if (!stop) await MarkdownRenderer.render(app, md, aRef.current, card.file, view);
    })();
    return () => { stop = true; };
  }, [app, view, card.a, card.file, showAnswer]);

  return (
    <div
      className="voka-card"
      style={{
        border: "1px solid var(--background-modifier-border)",
        borderRadius: 8,
        padding: 8,
      }}
    >
      <div ref={qRef} />
      {card.a && (
        <div style={{ marginTop: 8 }}>
          {!showAnswer ? (
            <button
              className="mod-cta"
              onClick={() => setShowAnswer(true)}
            >
              Show answer
            </button>
          ) : (
            <div ref={aRef} />
          )}
        </div>
      )}
      <div style={{ marginTop: 8, opacity: 0.6, fontSize: "0.8em" }}>
        id: {card.id}
      </div>
    </div>
  );
}
