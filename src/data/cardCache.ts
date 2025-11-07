import { App } from "obsidian";
import { Card } from "../types";
import { loadAllCards } from "./cards";

export type CardCacheData = Record<string, Card>;
export type CardCacheListener = (cards: Card[]) => void;

export interface CardCacheBridge {
  getCards(): Card[];
  subscribe(listener: CardCacheListener): () => void;
  reload(): Promise<Card[]>;
}

export class CardCache implements CardCacheBridge {
  private cards: CardCacheData;
  private readonly listeners = new Set<CardCacheListener>();

  constructor(
    private readonly app: App,
    initial: CardCacheData | null | undefined,
    private readonly persist: (data: CardCacheData) => Promise<void>,
  ) {
    this.cards = { ...(initial ?? {}) };
  }

  getCards(): Card[] {
    return Object.values(this.cards);
  }

  subscribe(listener: CardCacheListener): () => void {
    this.listeners.add(listener);
    listener(this.getCards());
    return () => {
      this.listeners.delete(listener);
    };
  }

  async reload(): Promise<Card[]> {
    const fresh = await loadAllCards(this.app);
    this.cards = indexById(fresh);
    await this.persist(this.cards);
    this.emit();
    return fresh;
  }

  private emit() {
    const snapshot = this.getCards();
    for (const listener of this.listeners) listener(snapshot);
  }
}

function indexById(cards: Card[]): CardCacheData {
  const out: CardCacheData = {};
  for (const card of cards) out[card.id] = card;
  return out;
}
