// VokaView.tsx
import { App, ItemView, MarkdownRenderer, WorkspaceLeaf } from "obsidian";
import React from "react";
import { createRoot, Root } from "react-dom/client";

export const VIEW_TYPE_VOKA = "react-voka-view";

type Card = { q: string; a?: string; id: string; file: string };

// ---- Markdown-Komponente ----
function CardMarkdown(props: { app: App; card: Card; view: ItemView }) {
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const { app, card, view } = props;
    const renderMarkdown = async () => {
      if (!ref.current) return;
      ref.current.replaceChildren();

      // Markdowntext aus der Karte zusammenbauen
      let md = `**Q:** ${card.q}`;
      if (card.a) md += `\n\n**A:** ${card.a}`;
      md += `\n\n**id:** ${card.id}`;

      await MarkdownRenderer.render(app, md, ref.current, card.file, view);
    };

    renderMarkdown();
  }, [props.app, props.card, props.view]);

  return (
    <div
      ref={ref}
      className="voka-card"
      style={{
        border: "1px solid var(--background-modifier-border)",
        borderRadius: 8,
        padding: 8,
      }}
    />
  );
}

// ---- Kartenextraktion ----
function extractCards(text: string): Card[] {
  const re = /Q:\s*(.*?)(?:A:\s*(.*?))?id\s*:\s*([0-9a-fA-F-]+)\s*---/gs;
  const out: Card[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const q = m[1]?.trim() ?? "";
    const a = m[2]?.trim();
    const id = m[3]?.trim() ?? "";
    if (q && id) out.push({ q, a, id, file: "" });
  }
  return out;
}

async function loadAllCards(app: App): Promise<Card[]> {
  const files = app.vault.getMarkdownFiles();
  const cards: Card[] = [];
  for (const f of files) {
    const txt = await app.vault.read(f);
    const parsed = extractCards(txt).map(c => ({ ...c, file: f.path }));
    cards.push(...parsed);
  }
  return cards;
}

// ---- Haupt-Tab ----
function VokaTab(props: { app: App; view: ItemView }) {
  const [cards, setCards] = React.useState<Card[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let alive = true;
    (async () => {
      const all = await loadAllCards(props.app);
      if (alive) {
        setCards(all);
        setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [props.app]);

  if (loading) return <div style={{ padding: 12 }}>Lade Karten…</div>;

  return (
    <div style={{ padding: 12 }}>
      <div style={{ marginBottom: 8 }}>{cards.length} Karten gefunden</div>
      <div style={{ display: "grid", gap: 8 }}>
        {cards.map(c => (
          <CardMarkdown key={`${c.id}-${c.file}`} app={props.app} card={c} view={props.view} />
        ))}
        {cards.length === 0 && <div>Keine Karten gefunden.</div>}
      </div>
    </div>
  );
}

// ---- View-Klasse ----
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
