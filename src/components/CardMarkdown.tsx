import React from "react";
import { App, MarkdownRenderer } from "obsidian";
import type { ItemView } from "obsidian";
import { ArrowDown, ArrowUp, Star } from "lucide-react";
import { Card as UiCard, CardContent, CardFooter, CardHeader } from "./ui/card";
import { Button } from "./ui/button";
import { Separator } from "./ui/separator";
import { cn } from "../lib/utils";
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
    <UiCard className="voka-card space-y-4">
      <CardHeader className="space-y-4 pb-0">
        <div className="flex items-start justify-between gap-3">
          <div ref={qRef} className="prose prose-sm dark:prose-invert" />
          <Button
            type="button"
            variant={starred ? "secondary" : "ghost"}
            size="icon"
            aria-pressed={starred}
            aria-label={starred ? "Favorit entfernen" : "Als Favorit markieren"}
            onClick={handleToggleStar}
            className="shrink-0"
          >
            <Star className={cn("h-4 w-4", starred ? "fill-current" : "fill-transparent")} />
          </Button>
        </div>
        {audioSources.question && (
          <audio controls preload="none" src={audioSources.question}>
            <track kind="captions" />
          </audio>
        )}
      </CardHeader>

      {card.a && (
        <CardContent className="space-y-4 pt-4">
          {!showAnswer ? (
            <Button onClick={handleShowAnswer} className="w-full sm:w-auto">
              Antwort anzeigen
            </Button>
          ) : (
            <>
              <div ref={aRef} className="prose prose-sm dark:prose-invert" />
              {audioSources.answer && (
                <audio controls preload="none" src={audioSources.answer}>
                  <track kind="captions" />
                </audio>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={handleLike} className="gap-2">
                  <ArrowUp className="h-4 w-4" />
                  <span>Like ({likeCount})</span>
                </Button>
                <Button type="button" variant="outline" onClick={handleDislike} className="gap-2">
                  <ArrowDown className="h-4 w-4" />
                  <span>Dislike ({dislikeCount})</span>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      )}

      <Separator className="mx-6" />
      <CardFooter className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span className="truncate" title={card.file}>{card.file}</span>
        <span>
          {clickCount} Klick{clickCount === 1 ? "" : "s"}
        </span>
      </CardFooter>
    </UiCard>
  );
}

async function resolveAudioResource(app: App, cardId: string, suffix: string): Promise<string | null> {
  const relPath = `${AUDIO_DIR}/${cardId}${suffix}`;
  const exists = await app.vault.adapter.exists(relPath);
  if (!exists) return null;
  return app.vault.adapter.getResourcePath(relPath);
}
