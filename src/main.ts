import { Plugin, WorkspaceLeaf } from "obsidian";
import { VokaView } from "./views/VokaView";
import { VIEW_TYPE_VOKA } from "./views/viewType";
import { CardClickStore } from "./data/clickStore";

export default class ReactVokaPlugin extends Plugin {
  private clickStore!: CardClickStore;

  async onload() {
    await this.prepareClickStore();

    this.registerView(
      VIEW_TYPE_VOKA,
      (leaf: WorkspaceLeaf) => new VokaView(leaf, this.clickStore),
    );

    this.addCommand({
      id: "open-react-voka-tab",
      name: "Voka-Tab öffnen",
      callback: () => this.activateView(),
    });

    this.addRibbonIcon("plus", "Voka-Tab öffnen", () => this.activateView());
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

  private async prepareClickStore() {
    const data = await this.loadData();
    this.clickStore = new CardClickStore(data, (payload) => this.saveData(payload));
  }
}
