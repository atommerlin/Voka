import { Plugin, WorkspaceLeaf } from "obsidian";
import { VokaView } from "./views/VokaView";
import { VIEW_TYPE_VOKA } from "./views/viewType";
import { CardClickStore, ClickStoreData } from "./data/clickStore";
import { CardCache, CardCacheData } from "./data/cardCache";
import { DEFAULT_SETTINGS, VokaPluginSettings, VokaSettingTab } from "./settings";

export default class ReactVokaPlugin extends Plugin {
  private clickStore!: CardClickStore;
  private cardCache!: CardCache;
  private data: StoredData = { cardClicks: {}, cardCache: {}, settings: { ...DEFAULT_SETTINGS } };
  public settings: VokaPluginSettings = { ...DEFAULT_SETTINGS };
  private readonly settingsListeners = new Set<(settings: VokaPluginSettings) => void>();

  async onload() {
    await this.prepareData();

    this.registerView(
      VIEW_TYPE_VOKA,
      (leaf: WorkspaceLeaf) => new VokaView(leaf, this.clickStore, this.cardCache, {
        getSettings: () => this.settings,
        subscribe: (callback) => this.subscribeSettings(callback),
      }),
    );

    this.addCommand({
      id: "open-react-voka-tab",
      name: "Voka-Tab öffnen",
      callback: () => this.activateView(),
    });

    this.addRibbonIcon("plus", "Voka-Tab öffnen", () => this.activateView());
    this.addSettingTab(new VokaSettingTab(this.app, this));
  }

  onunload() {
    this.app.workspace.getLeavesOfType(VIEW_TYPE_VOKA).forEach(l => l.detach());
  }

  private async activateView() {
    const { workspace } = this.app;

    // Prüfen, ob schon ein Voka-Tab existiert
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_VOKA)[0];

    if (!leaf) {
      // neues Tab im aktiven Pane erzeugen
      leaf = workspace.getLeaf(true);
      await leaf.setViewState({ type: VIEW_TYPE_VOKA, active: true });
    }

    // existierenden oder neuen Tab fokussieren
    workspace.revealLeaf(leaf);
  }

  private async prepareData() {
    const raw = await this.loadData();
    this.data = normalizeStoredData(raw);
    this.settings = this.data.settings;
    this.clickStore = new CardClickStore(
      { cardClicks: this.data.cardClicks },
      async (payload) => {
        this.data.cardClicks = payload.cardClicks;
        await this.saveData(this.data);
      },
    );
    this.cardCache = new CardCache(
      this.app,
      this.data.cardCache,
      async (cache) => {
        this.data.cardCache = cache;
        await this.saveData(this.data);
      },
    );
    if (this.cardCache.getCards().length === 0) {
      await this.cardCache.reload();
    }
  }

  private subscribeSettings(callback: (settings: VokaPluginSettings) => void): () => void {
    this.settingsListeners.add(callback);
    callback(this.settings);
    return () => {
      this.settingsListeners.delete(callback);
    };
  }

  private notifySettingsChanged() {
    for (const listener of this.settingsListeners) listener(this.settings);
  }

  async updateIncludeFolders(includeFolders: string[]) {
    this.settings = { ...this.settings, includeFolders };
    this.data.settings = this.settings;
    await this.saveData(this.data);
    this.notifySettingsChanged();
  }

  async updateClickCooldownMinutes(clickCooldownMinutes: number) {
    const normalized = normalizeCooldownMinutes(clickCooldownMinutes);
    this.settings = { ...this.settings, clickCooldownMinutes: normalized };
    this.data.settings = this.settings;
    await this.saveData(this.data);
    this.notifySettingsChanged();
  }
}

type StoredData = {
  cardClicks: ClickStoreData["cardClicks"];
  cardCache: CardCacheData;
  settings: VokaPluginSettings;
};

function normalizeStoredData(input: unknown): StoredData {
  if (!input || typeof input !== "object") return cloneDefaults();
  const maybe = input as Partial<Record<keyof StoredData, unknown>>;
  const cardClicks = extractCardClicks(maybe.cardClicks);
  const cardCache = extractCardCache(maybe.cardCache);
  const settings = extractSettings(maybe.settings);
  return { cardClicks, cardCache, settings };
}

function extractCardClicks(value: unknown): ClickStoreData["cardClicks"] {
  if (value && typeof value === "object") return value as ClickStoreData["cardClicks"];
  return {};
}

function extractCardCache(value: unknown): CardCacheData {
  if (value && typeof value === "object") {
    const entries = value as Record<string, unknown>;
    const out: CardCacheData = {};
    for (const [id, raw] of Object.entries(entries)) {
      if (!raw || typeof raw !== "object") continue;
      const maybe = raw as Partial<CardCacheData[string]>;
      if (typeof maybe?.q !== "string" || typeof maybe?.id !== "string" || typeof maybe?.file !== "string") continue;
      out[id] = {
        q: maybe.q,
        a: typeof maybe.a === "string" ? maybe.a : undefined,
        id: maybe.id,
        file: maybe.file,
      };
    }
    return out;
  }
  return {};
}

function extractSettings(value: unknown): VokaPluginSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_SETTINGS };
  const maybe = value as Partial<VokaPluginSettings>;
  const includeFolders = Array.isArray(maybe.includeFolders)
    ? maybe.includeFolders.filter((item): item is string => typeof item === "string")
    : [];
  const clickCooldownMinutes = normalizeCooldownMinutes(maybe.clickCooldownMinutes);
  return { includeFolders, clickCooldownMinutes };
}

function normalizeCooldownMinutes(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_SETTINGS.clickCooldownMinutes;
  return Math.max(0, Math.min(60, value));
}

function cloneDefaults(): StoredData {
  return {
    cardClicks: {},
    cardCache: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}
