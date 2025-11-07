export type ClickStoreData = {
  cardClicks: Record<string, PersistedCard>;
};

type PersistedCard = Partial<CardState> | number[];

export type CardState = {
  clicks: number[];
  starred: boolean;
  likes: number;
  dislikes: number;
};

const DEFAULT_CARD_STATE: CardState = {
  clicks: [],
  starred: false,
  likes: 0,
  dislikes: 0,
};

export class CardClickStore {
  private data: Record<string, CardState>;
  private readonly persist: (data: ClickStoreData) => Promise<void>;

  constructor(
    initial: ClickStoreData | null | undefined,
    persist: (data: ClickStoreData) => Promise<void>,
  ) {
    this.data = normalize(initial);
    this.persist = persist;
  }

  getCount(cardId: string): number {
    return this.data[cardId]?.clicks.length ?? 0;
  }

  getTimestamps(cardId: string): number[] {
    const original = this.data[cardId]?.clicks;
    return original ? [...original] : [];
  }

  isStarred(cardId: string): boolean {
    return this.data[cardId]?.starred ?? false;
  }

  getReactions(cardId: string): { likes: number; dislikes: number } {
    const entry = this.data[cardId];
    return {
      likes: entry?.likes ?? 0,
      dislikes: entry?.dislikes ?? 0,
    };
  }

  async recordClick(cardId: string, timestamp = Date.now(), cooldownMs = 0): Promise<number> {
    const entry = this.ensure(cardId);
    if (cooldownMs > 0) {
      const last = entry.clicks[entry.clicks.length - 1];
      if (last && timestamp - last < cooldownMs) return entry.clicks.length;
    }
    entry.clicks.push(timestamp);
    await this.save();
    return entry.clicks.length;
  }

  async toggleStar(cardId: string): Promise<boolean> {
    const entry = this.ensure(cardId);
    entry.starred = !entry.starred;
    await this.save();
    return entry.starred;
  }

  async addReaction(cardId: string, reaction: "like" | "dislike"): Promise<{ likes: number; dislikes: number }> {
    const entry = this.ensure(cardId);
    if (reaction === "like") entry.likes += 1;
    else entry.dislikes += 1;
    await this.save();
    return { likes: entry.likes, dislikes: entry.dislikes };
  }

  private ensure(cardId: string): CardState {
    const existing = this.data[cardId];
    if (existing) return existing;
    const fresh = createDefaultState();
    this.data[cardId] = fresh;
    return fresh;
  }

  private async save() {
    await this.persist(serialize(this.data));
  }
}

function normalize(input: ClickStoreData | null | undefined): Record<string, CardState> {
  const out: Record<string, CardState> = {};
  if (!input || typeof input !== "object") return out;
  const source = input.cardClicks;
  if (!source || typeof source !== "object") return out;

  for (const [cardId, value] of Object.entries(source)) {
    const base = createDefaultState();
    if (Array.isArray(value)) {
      base.clicks = value.filter(isNumber);
    } else if (value && typeof value === "object") {
      if (Array.isArray(value.clicks)) base.clicks = value.clicks.filter(isNumber);
      base.starred = Boolean(value.starred);
      base.likes = isNumber(value.likes) ? Math.max(0, Math.floor(value.likes)) : 0;
      base.dislikes = isNumber(value.dislikes) ? Math.max(0, Math.floor(value.dislikes)) : 0;
    }
    out[cardId] = base;
  }

  return out;
}

function serialize(data: Record<string, CardState>): ClickStoreData {
  const cardClicks: Record<string, CardState> = {};
  for (const [id, value] of Object.entries(data)) {
    cardClicks[id] = {
      clicks: [...value.clicks],
      starred: value.starred,
      likes: value.likes,
      dislikes: value.dislikes,
    };
  }
  return { cardClicks };
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function createDefaultState(): CardState {
  return {
    clicks: [],
    starred: DEFAULT_CARD_STATE.starred,
    likes: DEFAULT_CARD_STATE.likes,
    dislikes: DEFAULT_CARD_STATE.dislikes,
  };
}
