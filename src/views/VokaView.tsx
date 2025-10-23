import { ItemView, WorkspaceLeaf } from "obsidian";
import type { App } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";
import { VIEW_TYPE_VOKA } from "./viewType";
import { loadAllCards } from "../data/cards";
import CardMarkdown from "../components/CardMarkdown";
import { Card } from "../types";

export class VokaView extends ItemView {
  private root: Root | null = null;
  constructor(leaf: WorkspaceLeaf) { super(leaf); }

  getViewType() { return VIEW_TYPE_VOKA; }
  getDisplayText() { return "Voka"; }

  async onOpen() {
    const container = this.contentEl.createDiv();
    this.root = createRoot(container);
    this.root.render(<VokaTab app={this.app} view={this} />);
  }

  async onClose() {
    this.root?.unmount();
    this.root = null;
  }
}

function VokaTab({ app, view }: { app: App; view: ItemView }) {
  const [cards, setCards] = React.useState<Card[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let alive = true;
    (async () => {
      const all = await loadAllCards(app);
      if (!alive) return;
      setCards(all);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [app]);

  if (loading) return <div style={{ padding: 12 }}>Lade Karten…</div>;

  return (
    <div style={{ padding: 12 }}>
      <div style={{ marginBottom: 8 }}>{cards.length} Karten</div>
      <div style={{ display: "grid", gap: 20 }}>
        {cards.map(c => (
          <CardMarkdown key={`${c.id}-${c.file}`} app={app} view={view} card={c} />
        ))}
        {cards.length === 0 && <div>Keine Karten gefunden.</div>}
      </div>
    </div>
  );
}
