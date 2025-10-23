import { ItemView, WorkspaceLeaf } from "obsidian";
import type { App } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { VIEW_TYPE_VOKA } from "./viewType";
import { loadAllCards } from "../data/cards";
import { CardClickStore } from "../data/clickStore";
import CardMarkdown from "../components/CardMarkdown";
import { Card } from "../types";

export class VokaView extends ItemView {
  private root: Root | null = null;
  private readonly clickStore: CardClickStore;

  constructor(leaf: WorkspaceLeaf, clickStore: CardClickStore) {
    super(leaf);
    this.clickStore = clickStore;
  }

  getViewType() { return VIEW_TYPE_VOKA; }
  getDisplayText() { return "Voka"; }

  async onOpen() {
    const container = this.contentEl.createDiv();
    this.root = createRoot(container);
    this.root.render(<VokaTab app={this.app} view={this} clickStore={this.clickStore} />);
  }

  async onClose() {
    this.root?.unmount();
    this.root = null;
  }
}

function VokaTab({
  app,
  view,
  clickStore,
}: {
  app: App;
  view: ItemView;
  clickStore: CardClickStore;
}) {
  const [cards, setCards] = React.useState<Card[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [cardMeta, setCardMeta] = React.useState<Record<string, CardMeta>>({});

  React.useEffect(() => {
    let alive = true;
    (async () => {
      const all = await loadAllCards(app);
      if (!alive) return;
      setCards(all);
      const initial: Record<string, CardMeta> = {};
      for (const card of all) {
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
  }, [app, clickStore]);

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

  if (loading) return <div style={{ padding: 12 }}>Lade Karten…</div>;

  return (
    <div style={{ padding: 100 }}>
      <div style={{ marginBottom: 8 }}>{cards.length} Karten</div>
      <div style={{ display: "grid", gap: 20 }}>
        {cards.map(c => (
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
        {cards.length === 0 && <div>Keine Karten gefunden.</div>}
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
