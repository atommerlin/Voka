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

  const includeFolders = React.useMemo(() => normalizeFolderList(settings.includeFolders), [settings]);
  const folders = React.useMemo(
    () => buildFolderOptions(includeFolders, cards),
    [includeFolders, cards],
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
    const updated = await clickStore.recordClick(cardId);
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
  }, [clickStore]);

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
    if (activeFolder === ALL_FOLDERS) return cards;
    return cards.filter((card) => isInFolder(card.file, activeFolder));
  }, [cards, activeFolder]);

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Lade Karten…</div>;

  return (
    <div className="space-y-4 p-6 lg:p-10">
      <div className="text-sm text-muted-foreground">
        {visibleCards.length} Karten
      </div>
      {folders.length > 0 && (
        <div className="voka-toolbar">
          <label htmlFor="folder-filter" className="text-xs uppercase tracking-wide">
            Ordner
          </label>
          <select
            id="folder-filter"
            value={activeFolder}
            onChange={(event) => setActiveFolder(event.currentTarget.value)}
            className="rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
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
  );
}

type CardMeta = {
  clickCount: number;
  starred: boolean;
  likes: number;
  dislikes: number;
};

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
