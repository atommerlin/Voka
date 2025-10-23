import React from "react";
import { App, MarkdownRenderer } from "obsidian";
import type { ItemView } from "obsidian";
import { Card } from "../types";

type Props = {
  app: App;
  view: ItemView;
  card: Card;
  clickCount: number;
  onReveal: (cardId: string) => Promise<number>;
};

export default function CardMarkdown({ app, view, card, clickCount, onReveal }: Props) {
  const qRef = React.useRef<HTMLDivElement | null>(null);
  const aRef = React.useRef<HTMLDivElement | null>(null);
  const [showAnswer, setShowAnswer] = React.useState(false);

  const handleShowAnswer = React.useCallback(() => {
    setShowAnswer(true);
    void onReveal(card.id);
  }, [card.id, onReveal]);

  // Frage rendern
  React.useEffect(() => {
    let stop = false;
    (async () => {
      if (!qRef.current) return;
      qRef.current.replaceChildren();
      const md = `${card.q}`;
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
      const md = `\n---\n${card.a}`;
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

        paddingTop: 20,
        paddingBottom: 20,
        paddingLeft: 50,
        paddingRight: 50,
        boxShadow: "var(--shadow-elevation-2)",
      }}
    >
      <div ref={qRef} />
      {card.a && (
        <div style={{ marginTop: 8 }}>
          {!showAnswer ? (
            <button
              className="mod-cta"
              onClick={handleShowAnswer}
            >
              Show answer
            </button>
          ) : (
            <div ref={aRef} />
          )}
        </div>
      )}
      <div
        style={{
          marginTop: 8,
          opacity: 0.6,
          fontSize: "0.8em",
          display: "flex",
          justifyContent: "space-between",
          gap: 8,
        }}
      > 
        <span>
          {clickCount} Klick{clickCount === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  );
}
