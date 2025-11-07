import { ItemView, WorkspaceLeaf } from "obsidian";
import type { App } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { RotateCcw } from "lucide-react";
import { VIEW_TYPE_VOKA } from "./viewType";
import { CardClickStore } from "../data/clickStore";
import { loadAllCards } from "../data/cards";
import { ActivityChart } from "../components/ActivityChart";
import CardMarkdown from "../components/CardMarkdown";
import { Card } from "../types";
import { SettingsBridge, VokaPluginSettings } from "../settings";

export class VokaView extends ItemView {
  private root: Root | null = null;
  private readonly clickStore: CardClickStore;
  private readonly settingsBridge: SettingsBridge;
  private unsubscribeSettings: (() => void) | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    clickStore: CardClickStore,
    settingsBridge: SettingsBridge,
  ) {
    super(leaf);
    this.clickStore = clickStore;
    this.settingsBridge = settingsBridge;
  }

  getViewType() { return VIEW_TYPE_VOKA; }
  getDisplayText() { return "Voka"; }

  async onOpen() {
    const container = this.contentEl.createDiv();
    container.addClass("voka-root");
    this.root = createRoot(container);
    this.unsubscribeSettings = this.settingsBridge.subscribe((settings) => this.renderReact(settings));
    this.registerDomEvent(this.contentEl, "click", (event) => this.handleLinkClick(event));
  }

  async onClose() {
    this.unsubscribeSettings?.();
    this.root?.unmount();
    this.root = null;
  }

  private renderReact(settings: VokaPluginSettings) {
    this.root?.render(
      <VokaTab
        app={this.app}
        view={this}
        clickStore={this.clickStore}
        settings={settings}
      />,
    );
  }

  private handleLinkClick(event: MouseEvent) {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const anchor = target.closest("a.internal-link") as HTMLAnchorElement | null;
    if (!anchor) return;

    const linkText = anchor.getAttribute("data-href") ?? anchor.getAttribute("href");
    if (!linkText) return;

    event.preventDefault();
    const sourcePath = anchor.getAttribute("data-source-path") ?? "";
    const newLeaf = event.ctrlKey || event.metaKey;
    this.app.workspace.openLinkText(linkText, sourcePath, newLeaf);
  }
}

function VokaTab({
  app,
  view,
  clickStore,
  settings,
}: {
  app: App;
  view: ItemView;
  clickStore: CardClickStore;
  settings: VokaPluginSettings;
}) {
  const [cards, setCards] = React.useState<Card[]>(() => clickStore.getStoredCards());
  const [loading, setLoading] = React.useState(() => clickStore.getStoredCards().length === 0);
  const [reloading, setReloading] = React.useState(false);
  const [cardMeta, setCardMeta] = React.useState<Record<string, CardMeta>>({});
  const [activeFolder, setActiveFolder] = React.useState<string>(ALL_FOLDERS);
  const [sortField, setSortField] = React.useState<SortField>("age");
  const [sortDirection, setSortDirection] = React.useState<SortDirection>("desc");
  const [showStarredOnly, setShowStarredOnly] = React.useState(false);
  const [showCardsWithoutAnswers, setShowCardsWithoutAnswers] = React.useState(false);

  const includeFolders = React.useMemo(() => normalizeFolderList(settings.includeFolders), [settings]);
  const allowedCards = React.useMemo(
    () => filterCardsByFolders(cards, includeFolders),
    [cards, includeFolders],
  );
  const folders = React.useMemo(
    () => buildFolderOptions(includeFolders, allowedCards),
    [includeFolders, allowedCards],
  );
  const cooldownMs = React.useMemo(
    () => Math.max(0, (settings.clickCooldownMinutes ?? 0) * 60_000),
    [settings.clickCooldownMinutes],
  );
  const activityData = React.useMemo(
    () => clickStore.getDailyActivity(90),
    [clickStore, cardMeta],
  );

  React.useEffect(() => {
    if (activeFolder !== ALL_FOLDERS && !folders.includes(activeFolder)) {
      setActiveFolder(ALL_FOLDERS);
    }
  }, [folders, activeFolder]);

  React.useEffect(() => {
    if (cards.length > 0) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      const fresh = await loadAllCards(app);
      await clickStore.upsertCards(fresh);
      if (!cancelled) {
        setCards(clickStore.getStoredCards());
        setLoading(false);
      }
    })().catch(() => { /* eslint-disable-line no-empty */ });
    return () => { cancelled = true; };
  }, [app, clickStore, cards.length]);

  React.useEffect(() => {
    const initial: Record<string, CardMeta> = {};
    for (const card of allowedCards) {
      const reactions = clickStore.getReactions(card.id);
      initial[card.id] = {
        clickCount: clickStore.getCount(card.id),
        starred: clickStore.isStarred(card.id),
        likes: reactions.likes,
        dislikes: reactions.dislikes,
      };
    }
    setCardMeta(initial);
  }, [allowedCards, clickStore]);

  const handleReloadCards = React.useCallback(async () => {
    setReloading(true);
    try {
      const fresh = await loadAllCards(app);
      await clickStore.upsertCards(fresh);
      setCards(clickStore.getStoredCards());
      setLoading(false);
    } finally {
      setReloading(false);
    }
  }, [app, clickStore]);

  const handleReveal = React.useCallback(async (cardId: string) => {
    const updated = await clickStore.recordClick(cardId, Date.now(), cooldownMs);
    setCardMeta((prev) => {
      const current = prev[cardId] ?? DEFAULT_META;
      return {
        ...prev,
        [cardId]: {
          ...current,
          clickCount: updated,
        },
      };
    });
  }, [clickStore, cooldownMs]);

  const handleToggleStar = React.useCallback(async (cardId: string) => {
    const starred = await clickStore.toggleStar(cardId);
    setCardMeta((prev) => {
      const current = prev[cardId] ?? DEFAULT_META;
      return {
        ...prev,
        [cardId]: {
          ...current,
          starred,
        },
      };
    });
  }, [clickStore]);

  const handleReact = React.useCallback(
    async (cardId: string, reaction: "like" | "dislike") => {
      const counts = await clickStore.addReaction(cardId, reaction);
      setCardMeta((prev) => {
        const current = prev[cardId] ?? DEFAULT_META;
        return {
          ...prev,
          [cardId]: {
            ...current,
            likes: counts.likes,
            dislikes: counts.dislikes,
          },
        };
      });
    },
    [clickStore],
  );

  const visibleCards = React.useMemo(() => {
    const filtered = allowedCards.filter((card) => {
      if (activeFolder !== ALL_FOLDERS && !isInFolder(card.file, activeFolder)) return false;
      if (showStarredOnly && !(cardMeta[card.id]?.starred ?? false)) return false;
      const hasAnswer = Boolean(card.a && card.a.trim().length > 0);
      if (!showCardsWithoutAnswers && !hasAnswer) return false;
      return true;
    });
    const directionFactor = sortDirection === "asc" ? 1 : -1;
    return filtered.sort((a, b) => {
      const metaA = cardMeta[a.id] ?? DEFAULT_META;
      const metaB = cardMeta[b.id] ?? DEFAULT_META;
      let valueA = 0;
      let valueB = 0;
      switch (sortField) {
        case "clicks":
          valueA = metaA.clickCount;
          valueB = metaB.clickCount;
          break;
        case "likes":
          valueA = metaA.likes;
          valueB = metaB.likes;
          break;
        case "dislikes":
          valueA = metaA.dislikes;
          valueB = metaB.dislikes;
          break;
        case "age":
        default:
          valueA = getTimestampFromId(a.id);
          valueB = getTimestampFromId(b.id);
          break;
      }
      if (valueA === valueB) return a.id.localeCompare(b.id);
      return (valueA - valueB) * directionFactor;
    });
  }, [allowedCards, activeFolder, showStarredOnly, showCardsWithoutAnswers, cardMeta, sortField, sortDirection]);

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Lade Karten…</div>;

  return (
    <div className="voka-layout">
      <div className="voka-stack">
      <ActivityChart data={activityData} />
        <div className="text-sm text-muted-foreground">
          {visibleCards.length} Karten
        </div>
        <div className="voka-toolbar">
          {folders.length > 0 && (
            <div className="flex min-w-[180px] flex-col gap-1">
              <label htmlFor="folder-filter" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Ordner
              </label>
              <select
                id="folder-filter"
                value={activeFolder}
                onChange={(event) => setActiveFolder(event.currentTarget.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value={ALL_FOLDERS}>Alle</option>
                {folders.map((folder) => (
                  <option key={folder} value={folder}>
                    {folder}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex min-w-[160px] flex-col gap-1">
            <label htmlFor="sort-field" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Sortieren nach
            </label>
            <select
              id="sort-field"
              value={sortField}
              onChange={(event) => setSortField(event.currentTarget.value as SortField)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="clicks">Klicks</option>
              <option value="likes">Upvotes</option>
              <option value="dislikes">Downvotes</option>
              <option value="age">Alter</option>
            </select>
          </div>
          <div className="flex min-w-[160px] flex-col gap-1">
            <label htmlFor="sort-direction" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Reihenfolge
            </label>
            <select
              id="sort-direction"
              value={sortDirection}
              onChange={(event) => setSortDirection(event.currentTarget.value as SortDirection)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="desc">Absteigend</option>
              <option value="asc">Aufsteigend</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="star-filter" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <input
                type="checkbox"
                id="star-filter"
                checked={showStarredOnly}
                onChange={(event) => setShowStarredOnly(event.currentTarget.checked)}
                className="h-4 w-4 rounded border border-input text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Nur Favoriten</span>
            </label>
            <label htmlFor="without-answer-filter" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <input
                type="checkbox"
                id="without-answer-filter"
                checked={showCardsWithoutAnswers}
                onChange={(event) => setShowCardsWithoutAnswers(event.currentTarget.checked)}
                className="h-4 w-4 rounded border border-input text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Ohne Antworten</span>
            </label>
          </div>
          <div className="flex min-w-[150px] flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Aktualisieren</span>
            <button
              type="button"
              onClick={handleReloadCards}
              disabled={reloading}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium shadow-sm transition hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RotateCcw className={reloading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              Neu laden
            </button>
          </div>
        </div>
        
        <div className="voka-grid">
          {visibleCards.map(c => (
            <CardMarkdown
              key={`${c.id}-${c.file}`}
              app={app}
              view={view}
              card={c}
              clickCount={cardMeta[c.id]?.clickCount ?? 0}
              starred={cardMeta[c.id]?.starred ?? false}
              likeCount={cardMeta[c.id]?.likes ?? 0}
              dislikeCount={cardMeta[c.id]?.dislikes ?? 0}
              onReveal={handleReveal}
              onToggleStar={handleToggleStar}
              onReact={handleReact}
            />
          ))}
          {visibleCards.length === 0 && <div className="text-sm text-muted-foreground">Keine Karten gefunden.</div>}
        </div>
      </div>
    </div>
  );
}

type CardMeta = {
  clickCount: number;
  starred: boolean;
  likes: number;
  dislikes: number;
};

type SortField = "clicks" | "likes" | "dislikes" | "age";
type SortDirection = "asc" | "desc";

const DEFAULT_META: CardMeta = {
  clickCount: 0,
  starred: false,
  likes: 0,
  dislikes: 0,
};

const ALL_FOLDERS = "__ALL__";

function normalizeFolderList(folders: string[]): string[] {
  const out = new Set<string>();
  for (const folder of folders) {
    const normalized = normalizeFolder(folder);
    if (normalized) out.add(normalized);
  }
  return Array.from(out);
}

function normalizeFolder(folder: string): string {
  return folder.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
}

function buildFolderOptions(includeFolders: string[], cards: Card[]): string[] {
  if (includeFolders.length === 0) return [];
  const baseSet = new Set(includeFolders);
  const collected = collectFoldersFromCards(cards);
  const extras = collected
    .filter((folder) => !baseSet.has(folder))
    .filter((folder) => includeFolders.some((base) => isInFolder(folder, base)))
    .sort();
  return [...includeFolders, ...Array.from(new Set(extras))];
}

function collectFoldersFromCards(cards: Card[]): string[] {
  const out = new Set<string>();
  for (const card of cards) {
    const folder = extractFolderFromPath(card.file);
    if (!folder) continue;
    const segments = folder.split("/");
    for (let i = 1; i <= segments.length; i += 1) {
      out.add(segments.slice(0, i).join("/"));
    }
  }
  return Array.from(out);
}

function extractFolderFromPath(filePath: string): string | null {
  const normalized = normalizeFolder(filePath);
  const idx = normalized.lastIndexOf("/");
  if (idx === -1) return null;
  return normalized.slice(0, idx);
}

function filterCardsByFolders(cards: Card[], folders: string[]): Card[] {
  if (folders.length === 0) return cards;
  return cards.filter((card) => folders.some((folder) => isInFolder(card.file, folder)));
}

function isInFolder(filePath: string, folder: string): boolean {
  if (!folder) return true;
  if (filePath === folder) return true;
  return filePath.startsWith(`${folder}/`);
}

function getTimestampFromId(cardId: string): number {
  if (!cardId) return 0;
  const numeric = Number.parseInt(cardId, 10);
  if (Number.isFinite(numeric) && `${numeric}` === cardId) return numeric;
  const match = cardId.match(/(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{3})/);
  if (match) {
    const [, year, month, day, hour, minute, second, millis] = match.map(Number);
    const parsed = Date.UTC(year, month - 1, day, hour, minute, second, millis);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}
