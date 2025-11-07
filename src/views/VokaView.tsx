import { ItemView, WorkspaceLeaf } from "obsidian";
import type { App } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { VIEW_TYPE_VOKA } from "./viewType";
import { loadAllCards } from "../data/cards";
import { CardClickStore } from "../data/clickStore";
import CardMarkdown from "../components/CardMarkdown";
import { Card } from "../types";
import { SettingsBridge, VokaPluginSettings } from "../settings";

export class VokaView extends ItemView {
  private root: Root | null = null;
  private readonly clickStore: CardClickStore;
  private readonly settingsBridge: SettingsBridge;
  private unsubscribeSettings: (() => void) | null = null;
  private reloadVersion = 0;
  private latestSettings: VokaPluginSettings | null = null;

  constructor(leaf: WorkspaceLeaf, clickStore: CardClickStore, settingsBridge: SettingsBridge) {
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

    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf?.view === this) this.triggerReload();
      }),
    );

    this.registerDomEvent(this.contentEl, "click", (event) => this.handleLinkClick(event));
  }

  async onClose() {
    this.unsubscribeSettings?.();
    this.root?.unmount();
    this.root = null;
  }

  private renderReact(settings: VokaPluginSettings) {
    this.latestSettings = settings;
    this.root?.render(
      <VokaTab
        app={this.app}
        view={this}
        clickStore={this.clickStore}
        settings={settings}
        reloadKey={this.reloadVersion}
      />,
    );
  }

  private triggerReload() {
    if (!this.root || !this.latestSettings) return;
    this.reloadVersion += 1;
    this.renderReact(this.latestSettings);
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
  reloadKey,
}: {
  app: App;
  view: ItemView;
  clickStore: CardClickStore;
  settings: VokaPluginSettings;
  reloadKey: number;
}) {
  const [cards, setCards] = React.useState<Card[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [cardMeta, setCardMeta] = React.useState<Record<string, CardMeta>>({});
  const [activeFolder, setActiveFolder] = React.useState<string>(ALL_FOLDERS);
  const [sortField, setSortField] = React.useState<SortField>("age");
  const [sortDirection, setSortDirection] = React.useState<SortDirection>("desc");
  const [showStarredOnly, setShowStarredOnly] = React.useState(false);

  const includeFolders = React.useMemo(() => normalizeFolderList(settings.includeFolders), [settings]);
  const folders = React.useMemo(
    () => buildFolderOptions(includeFolders, cards),
    [includeFolders, cards],
  );
  const cooldownMs = React.useMemo(
    () => Math.max(0, (settings.clickCooldownMinutes ?? 0) * 60_000),
    [settings.clickCooldownMinutes],
  );

  React.useEffect(() => {
    if (activeFolder !== ALL_FOLDERS && !folders.includes(activeFolder)) {
      setActiveFolder(ALL_FOLDERS);
    }
  }, [folders, activeFolder]);

  React.useEffect(() => {
    setLoading(true);
    let alive = true;
    (async () => {
      const all = await loadAllCards(app);
      if (!alive) return;
      const allowed = filterCardsByFolders(all, includeFolders);
      setCards(allowed);
      const initial: Record<string, CardMeta> = {};
      for (const card of allowed) {
        const reactions = clickStore.getReactions(card.id);
        initial[card.id] = {
          clickCount: clickStore.getCount(card.id),
          starred: clickStore.isStarred(card.id),
          likes: reactions.likes,
          dislikes: reactions.dislikes,
        };
      }
      setCardMeta(initial);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [app, clickStore, includeFolders, reloadKey]);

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
    const filtered = cards.filter((card) => {
      if (activeFolder !== ALL_FOLDERS && !isInFolder(card.file, activeFolder)) return false;
      if (showStarredOnly && !(cardMeta[card.id]?.starred ?? false)) return false;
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
  }, [cards, activeFolder, showStarredOnly, cardMeta, sortField, sortDirection]);

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Lade Karten…</div>;

  return (
    <div className="voka-layout">
      <div className="voka-stack">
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
  const parsed = Number.parseInt(cardId, 10);
  if (Number.isFinite(parsed)) return parsed;
  return 0;
}
