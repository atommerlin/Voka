export type ClickStoreData = {
  cardClicks: Record<string, number[]>;
};

const DEFAULT_DATA: ClickStoreData = { cardClicks: {} };

export class CardClickStore {
  private data: ClickStoreData;
  private readonly persist: (data: ClickStoreData) => Promise<void>;

  constructor(
    initial: ClickStoreData | null | undefined,
    persist: (data: ClickStoreData) => Promise<void>,
  ) {
    this.data = initial ? normalize(initial) : { ...DEFAULT_DATA };
    this.persist = persist;
  }

  getCount(cardId: string): number {
    return this.data.cardClicks[cardId]?.length ?? 0;
  }

  getTimestamps(cardId: string): number[] {
    const original = this.data.cardClicks[cardId];
    return original ? [...original] : [];
  }

  async recordClick(cardId: string, timestamp = Date.now()): Promise<number> {
    const bucket = this.data.cardClicks[cardId] ?? (this.data.cardClicks[cardId] = []);
    bucket.push(timestamp);
    await this.persist(this.data);
    return bucket.length;
  }
}

function normalize(data: ClickStoreData): ClickStoreData {
  const out: ClickStoreData = { cardClicks: {} };
  for (const [id, timestamps] of Object.entries(data.cardClicks ?? {})) {
    if (!Array.isArray(timestamps)) continue;
    out.cardClicks[id] = timestamps.filter((value): value is number => typeof value === "number");
  }
  return out;
}
