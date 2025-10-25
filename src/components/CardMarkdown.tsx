import React from "react";
import { App, MarkdownRenderer } from "obsidian";
import type { ItemView } from "obsidian";
import { Card } from "../types";

const AUDIO_DIR = "Data/Voka/audios";
const QUESTION_SUFFIX = "-q.wav";
const ANSWER_SUFFIX = "-a.wav";

type Props = {
  app: App;
  view: ItemView;
  card: Card;
  clickCount: number;
  starred: boolean;
  likeCount: number;
  dislikeCount: number;
  onReveal: (cardId: string) => Promise<void>;
  onToggleStar: (cardId: string) => Promise<void>;
  onReact: (cardId: string, reaction: "like" | "dislike") => Promise<void>;
};

export default function CardMarkdown({
  app,
  view,
  card,
  clickCount,
  starred,
  likeCount,
  dislikeCount,
  onReveal,
  onToggleStar,
  onReact,
}: Props) {
  const qRef = React.useRef<HTMLDivElement | null>(null);
  const aRef = React.useRef<HTMLDivElement | null>(null);
  const [showAnswer, setShowAnswer] = React.useState(false);
  const [audioSources, setAudioSources] = React.useState<{ question: string | null; answer: string | null }>({
    question: null,
    answer: null,
  });

  const handleShowAnswer = React.useCallback(() => {
    setShowAnswer(true);
    void onReveal(card.id);
  }, [card.id, onReveal]);

  const handleToggleStar = React.useCallback(() => {
    void onToggleStar(card.id);
  }, [card.id, onToggleStar]);

  const handleLike = React.useCallback(() => {
    void onReact(card.id, "like");
  }, [card.id, onReact]);

  const handleDislike = React.useCallback(() => {
    void onReact(card.id, "dislike");
  }, [card.id, onReact]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const [question, answer] = await Promise.all([
        resolveAudioResource(app, card.id, QUESTION_SUFFIX),
        resolveAudioResource(app, card.id, ANSWER_SUFFIX),
      ]);
      if (!cancelled) setAudioSources({ question, answer });
    })();
    return () => { cancelled = true; };
  }, [app, card.id]);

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
      {audioSources.question && (
        <audio
          controls
          preload="none"
          src={audioSources.question}
          style={{ display: "block", marginTop: 8 }}
        >
          <track kind="captions" />
        </audio>
      )}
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
            <>
            <div ref={aRef} />
            {audioSources.answer && (
              <audio
                controls
                preload="none"
                src={audioSources.answer}
                style={{ display: "block", marginTop: 8 }}
              >
                <track kind="captions" />
              </audio>
            )}
                  <div style={{ marginTop: 6, display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={handleToggleStar}>
          {starred ? "Unstar" : "Star"}
        </button>
        <button type="button" onClick={handleLike}>
          Like ({likeCount})
        </button>
        <button type="button" onClick={handleDislike}>
          Dislike ({dislikeCount})
        </button>
      </div>
            </>
            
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
        <span>{card.file}</span>
        <span>
          {clickCount} Klick{clickCount === 1 ? "" : "s"}
        </span>

      </div>
    </div>
  );
}

async function resolveAudioResource(app: App, cardId: string, suffix: string): Promise<string | null> {
  const relPath = `${AUDIO_DIR}/${cardId}${suffix}`;
  const exists = await app.vault.adapter.exists(relPath);
  if (!exists) return null;
  return app.vault.adapter.getResourcePath(relPath);
}
