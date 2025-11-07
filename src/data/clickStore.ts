export type ClickStoreData = {
  cardClicks: Record<string, PersistedCard>;
};

type PersistedCard = Partial<CardState> | number[];

export type CardState = {
  clicks: number[];
  starred: boolean;
  likes: number;
  dislikes: number;
  likeEvents: number[];
  dislikeEvents: number[];
};

const DEFAULT_CARD_STATE: CardState = {
  clicks: [],
  starred: false,
  likes: 0,
  dislikes: 0,
  likeEvents: [],
  dislikeEvents: [],
};

export type DailyActivityPoint = {
  day: string;
  clicks: number;
  likes: number;
  dislikes: number;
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
    const timestamp = Date.now();
    if (reaction === "like") {
      entry.likes += 1;
      entry.likeEvents.push(timestamp);
    } else {
      entry.dislikes += 1;
      entry.dislikeEvents.push(timestamp);
    }
    await this.save();
    return { likes: entry.likes, dislikes: entry.dislikes };
  }

  getDailyActivity(days = 14): DailyActivityPoint[] {
    const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
    const end = startOfDay(Date.now());
    const start = end - (safeDays - 1) * DAY_IN_MS;
    const buckets = new Map<number, DailyActivityPoint>();
    for (let i = 0; i < safeDays; i += 1) {
      const dayStart = start + i * DAY_IN_MS;
      buckets.set(dayStart, {
        day: formatDay(dayStart),
        clicks: 0,
        likes: 0,
        dislikes: 0,
      });
    }

    const accumulate = (timestamps: number[], key: "clicks" | "likes" | "dislikes") => {
      for (const ts of timestamps) {
        if (!Number.isFinite(ts)) continue;
        const dayKey = startOfDay(ts);
        if (dayKey < start || dayKey > end) continue;
        const bucket = buckets.get(dayKey);
        if (bucket) bucket[key] += 1;
      }
    };

    for (const entry of Object.values(this.data)) {
      accumulate(entry.clicks, "clicks");
      accumulate(entry.likeEvents, "likes");
      accumulate(entry.dislikeEvents, "dislikes");
    }

    return Array.from(buckets.keys()).sort((a, b) => a - b).map((key) => buckets.get(key)!);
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
      if (Array.isArray((value as CardState).likeEvents)) {
        base.likeEvents = (value as CardState).likeEvents.filter(isNumber);
      }
      if (Array.isArray((value as CardState).dislikeEvents)) {
        base.dislikeEvents = (value as CardState).dislikeEvents.filter(isNumber);
      }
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
      likeEvents: [...value.likeEvents],
      dislikeEvents: [...value.dislikeEvents],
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
    likeEvents: [],
    dislikeEvents: [],
  };
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;

function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function formatDay(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}
