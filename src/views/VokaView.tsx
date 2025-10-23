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
  const [clickCounts, setClickCounts] = React.useState<Record<string, number>>({});

  React.useEffect(() => {
    let alive = true;
    (async () => {
      const all = await loadAllCards(app);
      if (!alive) return;
      setCards(all);
      const initialCounts: Record<string, number> = {};
      for (const card of all) {
        initialCounts[card.id] = clickStore.getCount(card.id);
      }
      setClickCounts(initialCounts);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [app, clickStore]);

  const handleReveal = React.useCallback(async (cardId: string) => {
    const updated = await clickStore.recordClick(cardId);
    setClickCounts((prev) => ({
      ...prev,
      [cardId]: updated,
    }));
  }, [clickStore]);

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
            clickCount={clickCounts[c.id] ?? 0}
            onReveal={handleReveal}
          />
        ))}
        {cards.length === 0 && <div>Keine Karten gefunden.</div>}
      </div>
    </div>
  );
}
