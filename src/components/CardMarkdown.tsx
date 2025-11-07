import React from "react";
import { App, MarkdownRenderer } from "obsidian";
import type { ItemView } from "obsidian";
import { ArrowDown, ArrowUp, Star } from "lucide-react";
import { Card as UiCard, CardContent, CardFooter, CardHeader } from "./ui/card";
import { Button } from "./ui/button";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "./ui/breadcrumb";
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
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const qRef = React.useRef<HTMLDivElement | null>(null);
  const aRef = React.useRef<HTMLDivElement | null>(null);
  const [showAnswer, setShowAnswer] = React.useState(false);
  const [audioSources, setAudioSources] = React.useState<{ question: string | null; answer: string | null }>({
    question: null,
    answer: null,
  });

  const hasAnswer = Boolean(card.a);

  const handleToggleAnswer = React.useCallback(() => {
    if (!hasAnswer) return;
    setShowAnswer((prev) => {
      const next = !prev;
      if (!prev) void onReveal(card.id);
      return next;
    });
  }, [card.id, hasAnswer, onReveal]);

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

  const reactionsDisabled = !hasAnswer || !showAnswer;
  const breadcrumbSegments = React.useMemo(() => card.file.split("/").filter(Boolean), [card.file]);
  const handleOpenFile = React.useCallback(() => {
    app.workspace.openLinkText(card.file, card.file, false);
  }, [app, card.file]);

  const handleBreadcrumbKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleOpenFile();
    }
  }, [handleOpenFile]);

  React.useEffect(() => {
    if (!cardRef.current || typeof ResizeObserver === "undefined") return;
    const updateHeight = () => {
      if (!cardRef.current) return;
      cardRef.current.style.setProperty("--card-height", `${cardRef.current.clientHeight}px`);
    };
    updateHeight();
    const observer = new ResizeObserver(() => updateHeight());
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [showAnswer, card.q, card.a, audioSources.question, audioSources.answer]);

  return (
    <UiCard ref={cardRef} className="voka-card space-y-4" onDoubleClick={handleToggleAnswer}>
      <CardHeader className="space-y-4 pb-0">
        <div className="flex items-start justify-between gap-3">
          <div
            ref={qRef}
            className="prose prose-base md:prose-lg dark:prose-invert"
            title={hasAnswer ? "Doppelklick zeigt/versteckt die Antwort" : undefined}
          />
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
          <audio
            controls
            preload="none"
            src={audioSources.question}
            controlsList="nodownload noplaybackrate noremoteplayback"
            disablePictureInPicture
          >
            <track kind="captions" />
          </audio>
        )}
      </CardHeader>

      <CardContent className="flex gap-4 pt-2">
        <div
          className="flex-1 space-y-4"
          title={hasAnswer ? "Doppelklick zeigt/versteckt die Antwort" : undefined}
        >
          {hasAnswer && showAnswer && (
            <>
              <div ref={aRef} className="prose prose-sm dark:prose-invert" />
              {audioSources.answer && (
                <audio
                  controls
                  preload="none"
                  src={audioSources.answer}
                  controlsList="nodownload noplaybackrate noremoteplayback"
                  disablePictureInPicture
                >
                  <track kind="captions" />
                </audio>
              )}
            </>
          )}
        </div>
        <div className="flex flex-col items-center justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLike}
            disabled={reactionsDisabled}
            className="rounded-full px-2 py-1 text-[11px] font-semibold gap-1.5 h-8"
            aria-label="Karte liken"
          >
            <ArrowUp className="h-3 w-3" />
            <span>{likeCount}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDislike}
            disabled={reactionsDisabled}
            className="rounded-full px-2 py-1 text-[11px] font-semibold gap-1.5 h-8"
            aria-label="Karte disliken"
          >
            <ArrowDown className="h-3 w-3" />
            <span>{dislikeCount}</span>
          </Button>
        </div>
      </CardContent>

      <CardFooter className="mt-auto flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <Breadcrumb
          className="self-center cursor-pointer sm:self-start"
          role="button"
          tabIndex={0}
          onClick={handleOpenFile}
          onKeyDown={handleBreadcrumbKeyDown}
        >
          <BreadcrumbList>
            {breadcrumbSegments.map((segment, index) => {
              const isLast = index === breadcrumbSegments.length - 1;
              return (
                <React.Fragment key={`${card.file}-${segment}-${index}`}>
                  <BreadcrumbItem>
                    {isLast ? (
                      <BreadcrumbPage className="truncate" aria-current="page">{segment}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink className="truncate" tabIndex={-1} role="presentation">
                        {segment}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!isLast && <BreadcrumbSeparator className="px-0" />}
                </React.Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
        <span className="whitespace-nowrap self-center sm:self-auto">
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
