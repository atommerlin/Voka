import { App, PluginSettingTab, Setting } from "obsidian";
import type ReactVokaPlugin from "./main";

export type VokaPluginSettings = {
  includeFolders: string[];
  clickCooldownMinutes: number;
};

export const DEFAULT_SETTINGS: VokaPluginSettings = {
  includeFolders: [],
  clickCooldownMinutes: 2,
};

export function parseFolderList(input: string): string[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export type SettingsBridge = {
  getSettings: () => VokaPluginSettings;
  subscribe: (callback: (settings: VokaPluginSettings) => void) => () => void;
};

export class VokaSettingTab extends PluginSettingTab {
  private readonly plugin: ReactVokaPlugin;

  constructor(app: App, plugin: ReactVokaPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Voka Einstellungen" });

    new Setting(containerEl)
      .setName("Ordner mit Vokabeln")
      .setDesc("Ein Pfad pro Zeile, relativ zum Vault. Beispiel:\nMathe\nPhysik\nEnglisch")
      .addTextArea((text) => {
        text
          .setValue(this.plugin.settings.includeFolders.join("\n"))
          .setPlaceholder("Mathe\nPhysik\nEnglisch")
          .onChange(async (value) => {
            await this.plugin.updateIncludeFolders(parseFolderList(value));
          });
        text.inputEl.rows = 6;
      });

    new Setting(containerEl)
      .setName("Klick-Cooldown")
      .setDesc("Minuten, die zwischen zwei Klicks mindestens liegen müssen (0 = kein Limit).")
      .addText((text) => {
        text.inputEl.type = "number";
        text.inputEl.min = "0";
        text.inputEl.step = "0.5";
        text
          .setValue(String(this.plugin.settings.clickCooldownMinutes))
          .onChange(async (value) => {
            const parsed = Number(value);
            const normalized = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
            await this.plugin.updateClickCooldownMinutes(normalized);
          });
      });
  }
}
