import { Card } from "../types";

export type DailyCounter = Record<string, number>;

export type StoredCard = {
  q: string;
  a?: string;
  file: string;
  starred: boolean;
  clicks: DailyCounter;
  likes: DailyCounter;
  dislikes: DailyCounter;
  lastClickAt?: number;
};

export type ClickStoreData = {
  cards: Record<string, StoredCard>;
};

type LegacyClickStoreData = {
  cardClicks?: Record<string, unknown>;
};

type LegacyCardState = {
  clicks: number[];
  starred: boolean;
  likes: number;
  dislikes: number;
  likeEvents?: number[];
  dislikeEvents?: number[];
};

export type CardState = StoredCard;

const DEFAULT_CARD_STATE: CardState = {
  q: "",
  a: undefined,
  file: "",
  starred: false,
  clicks: {},
  likes: {},
  dislikes: {},
  lastClickAt: undefined,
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
    initial: ClickStoreData | LegacyClickStoreData | null | undefined,
    persist: (data: ClickStoreData) => Promise<void>,
  ) {
    this.data = normalize(initial);
    this.persist = persist;
  }

  getCount(cardId: string): number {
    const entry = this.data[cardId];
    if (!entry) return 0;
    return sumTimeline(entry.clicks);
  }

  isStarred(cardId: string): boolean {
    return this.data[cardId]?.starred ?? false;
  }

  getReactions(cardId: string): { likes: number; dislikes: number } {
    const entry = this.data[cardId];
    return {
      likes: entry ? sumTimeline(entry.likes) : 0,
      dislikes: entry ? sumTimeline(entry.dislikes) : 0,
    };
  }

  async recordClick(cardId: string, timestamp = Date.now(), cooldownMs = 0): Promise<number> {
    const entry = this.ensure(cardId);
    if (cooldownMs > 0 && entry.lastClickAt && timestamp - entry.lastClickAt < cooldownMs) {
      return sumTimeline(entry.clicks);
    }
    entry.lastClickAt = timestamp;
    incrementTimeline(entry.clicks, timestamp);
    await this.save();
    return sumTimeline(entry.clicks);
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
    if (reaction === "like") incrementTimeline(entry.likes, timestamp);
    else incrementTimeline(entry.dislikes, timestamp);
    await this.save();
    return { likes: sumTimeline(entry.likes), dislikes: sumTimeline(entry.dislikes) };
  }

  getStoredCards(): Card[] {
    return Object.entries(this.data).map(([id, entry]) => ({
      id,
      q: entry.q,
      a: entry.a,
      file: entry.file,
    }));
  }

  async upsertCards(cards: Card[]): Promise<void> {
    let changed = false;
    for (const card of cards) {
      const entry = this.ensure(card.id);
      if (entry.q !== card.q || entry.a !== card.a || entry.file !== card.file) {
        entry.q = card.q;
        entry.a = card.a;
        entry.file = card.file;
        changed = true;
      }
    }
    if (changed) await this.save();
  }

  getDailyActivity(days = 14): DailyActivityPoint[] {
    const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
    const end = startOfDay(Date.now());
    const start = end - (safeDays - 1) * DAY_IN_MS;
    const buckets = new Map<string, DailyActivityPoint>();
    for (let i = 0; i < safeDays; i += 1) {
      const day = formatDay(start + i * DAY_IN_MS);
      buckets.set(day, { day, clicks: 0, likes: 0, dislikes: 0 });
    }

    const accumulate = (timeline: DailyCounter, key: "clicks" | "likes" | "dislikes") => {
      for (const [day, value] of Object.entries(timeline)) {
        const bucket = buckets.get(day);
        if (bucket) bucket[key] += value ?? 0;
      }
    };

    for (const entry of Object.values(this.data)) {
      accumulate(entry.clicks, "clicks");
      accumulate(entry.likes, "likes");
      accumulate(entry.dislikes, "dislikes");
    }

    return Array.from(buckets.values());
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

function normalize(input: ClickStoreData | LegacyClickStoreData | null | undefined): Record<string, CardState> {
  if (!input || typeof input !== "object") return {};
  if ("cards" in input && input.cards) {
    return Object.entries(input.cards).reduce<Record<string, CardState>>((acc, [id, value]) => {
      acc[id] = normalizeCard(value);
      return acc;
    }, {});
  }
  if ("cardClicks" in input && input.cardClicks) {
    return Object.entries(input.cardClicks).reduce<Record<string, CardState>>((acc, [id, value]) => {
      acc[id] = convertLegacyCard(value);
      return acc;
    }, {});
  }
  return {};
}

function serialize(data: Record<string, CardState>): ClickStoreData {
  return {
    cards: Object.fromEntries(
      Object.entries(data).map(([id, value]) => [
        id,
        {
          q: value.q,
          a: value.a,
          file: value.file,
          starred: value.starred,
          clicks: { ...value.clicks },
          likes: { ...value.likes },
          dislikes: { ...value.dislikes },
          lastClickAt: value.lastClickAt,
        },
      ]),
    ),
  };
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function createDefaultState(): CardState {
  return {
    q: DEFAULT_CARD_STATE.q,
    a: DEFAULT_CARD_STATE.a,
    file: DEFAULT_CARD_STATE.file,
    starred: DEFAULT_CARD_STATE.starred,
    clicks: {},
    likes: {},
    dislikes: {},
    lastClickAt: undefined,
  };
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;

function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function formatDay(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function incrementTimeline(timeline: DailyCounter, timestamp: number) {
  const day = formatDay(timestamp);
  timeline[day] = (timeline[day] ?? 0) + 1;
}

function sumTimeline(timeline: DailyCounter): number {
  return Object.values(timeline).reduce((sum, value) => sum + (value ?? 0), 0);
}

function normalizeCard(card: StoredCard): CardState {
  return {
    q: typeof card.q === "string" ? card.q : "",
    a: typeof card.a === "string" ? card.a : undefined,
    file: typeof card.file === "string" ? card.file : "",
    starred: Boolean(card.starred),
    clicks: normalizeTimeline(card.clicks),
    likes: normalizeTimeline(card.likes),
    dislikes: normalizeTimeline(card.dislikes),
    lastClickAt: isNumber(card.lastClickAt) ? card.lastClickAt : undefined,
  };
}

function normalizeTimeline(timeline: DailyCounter | undefined): DailyCounter {
  if (!timeline || typeof timeline !== "object") return {};
  const out: DailyCounter = {};
  for (const [day, value] of Object.entries(timeline)) {
    if (typeof day !== "string" || !isNumber(value)) continue;
    out[day] = Math.max(0, Math.floor(value));
  }
  return out;
}

function convertLegacyCard(value: unknown): CardState {
  const base = createDefaultState();
  if (Array.isArray(value)) {
    base.clicks = timestampsToTimeline(value);
    return base;
  }
  if (value && typeof value === "object") {
    const legacy = value as Partial<LegacyCardState>;
    if (Array.isArray(legacy.clicks)) base.clicks = timestampsToTimeline(legacy.clicks);
    base.starred = Boolean(legacy.starred);
    base.likes = legacy.likeEvents ? timestampsToTimeline(legacy.likeEvents) : totalsToTimeline(legacy.likes);
    base.dislikes = legacy.dislikeEvents ? timestampsToTimeline(legacy.dislikeEvents) : totalsToTimeline(legacy.dislikes);
  }
  return base;
}

function timestampsToTimeline(values: number[]): DailyCounter {
  const out: DailyCounter = {};
  for (const ts of values) {
    if (!isNumber(ts)) continue;
    incrementTimeline(out, ts);
  }
  return out;
}

function totalsToTimeline(total: number | undefined): DailyCounter {
  if (!isNumber(total) || total <= 0) return {};
  const day = formatDay(Date.now());
  return { [day]: Math.floor(total) };
}
