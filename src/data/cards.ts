import { App } from "obsidian";
import { Card } from "../types";

export function extractCards(text: string, filePath: string): Card[] {
  const re = /Q:\s*(.*?)(?:A:\s*(.*?))?id\s*:\s*([0-9a-fA-F-]+)\s*---/gs;
  const out: Card[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const q = m[1]?.trim() ?? "";
    const a = m[2]?.trim();
    const id = m[3]?.trim() ?? "";
    if (q && id) out.push({ q, a, id, file: filePath });
  }
  return out;
}

export async function loadAllCards(app: App): Promise<Card[]> {
  const files = app.vault.getMarkdownFiles();
  const cards: Card[] = [];
  for (const f of files) {
    const txt = await app.vault.read(f);
    cards.push(...extractCards(txt, f.path));
  }
  return cards;
}
