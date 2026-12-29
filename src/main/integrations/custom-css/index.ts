import fs from "fs";
import log from "electron-log";

import Integration from "../integration";
import YTMViewManager from "../../services/ytmviewmanager";
import ConfigStore from "../../services/configstore";

export default class CustomCSS extends Integration {
  public override name = "CustomCSS";
  public override storeEnableProperty: Integration["storeEnableProperty"] = "appearance.customCSSEnabled";
  public override disableFlags = ["disable_custom_css"];

  private injected = false;

  private customCSSKey: string | null = null;
  private storeListener: ReturnType<ConfigStore["onDidChange"]> | null = null;

  private currentWatcher: fs.FSWatcher | null = null;
  private renameCheckTimer: NodeJS.Timeout | null = null;
  private pendingOp: Promise<void> = Promise.resolve();

  private ytmViewRecreatedListener = () => {
    this.injected = false;
    this.updateCSS();
  };

  private enqueue(op: () => Promise<void>): Promise<void> {
    this.pendingOp = this.pendingOp.then(op).catch((err) => {
      log.error("custom-css: operation failed", err);
    });
    return this.pendingOp;
  }

  public onSetup() {}

  public onEnabled(): void {
    const ytmViewManager = this.getService(YTMViewManager);
    const configStore = this.getService(ConfigStore);

    ytmViewManager.on("view-recreated", this.ytmViewRecreatedListener);
    this.storeListener = configStore.onDidChange("appearance", (newState, oldState) => {
      if (newState === undefined || oldState === undefined) {
        this.updateCSS();
      } else {
        if (newState && (newState.customCSSEnabled && newState.customCSSPath !== oldState.customCSSPath)) {
          this.updateCSS();
        }
      }
    });

    this.enqueue(() => this.injectCSSInternal());
  }

  public onDisabled(): void {
    const ytmViewManager = this.getService(YTMViewManager);

    ytmViewManager.off("view-recreated", this.ytmViewRecreatedListener);
    if (this.renameCheckTimer) {
      clearTimeout(this.renameCheckTimer);
      this.renameCheckTimer = null;
    }
    if (this.currentWatcher) {
      this.currentWatcher.close();
      this.currentWatcher = null;
    }
    if (this.storeListener) {
      this.storeListener();
      this.storeListener = null;
    }

    this.enqueue(() => this.removeCSSInternal());
  }

  public updateCSS(): Promise<void> {
    return this.enqueue(async () => {
      await this.removeCSSInternal();
      await this.injectCSSInternal();
    });
  }

  private async injectCSSInternal() {
    if (this.injected) return;

    const ytmViewManager = this.getService(YTMViewManager);
    const configStore = this.getService(ConfigStore);

    const cssPath = configStore.get("appearance.customCSSPath");
    if (!cssPath) return;

    let content: string;
    try {
      if (!fs.existsSync(cssPath)) return;
      content = fs.readFileSync(cssPath, "utf8");
    } catch (err) {
      log.error("custom-css: failed to read CSS file", cssPath, err);
      return;
    }

    await ytmViewManager.ready();
    if (!this.isEnabled || this.injected) return;

    this.customCSSKey = await ytmViewManager.getView()?.webContents?.insertCSS(content, { cssOrigin: "user" }) ?? null;
    this.injected = this.customCSSKey !== null;

    this.watchCSSFile(cssPath);
  }

  private async removeCSSInternal() {
    if (this.customCSSKey === null || !this.injected) return;

    const ytmViewManager = this.getService(YTMViewManager);

    await ytmViewManager.ready();
    await ytmViewManager.getView()?.webContents?.removeInsertedCSS(this.customCSSKey);

    this.customCSSKey = null;
    this.injected = false;
  }

  private watchCSSFile(newFile?: string) {
    // Reset the file listener and pending rename timer if they exist
    if (this.renameCheckTimer) {
      clearTimeout(this.renameCheckTimer);
      this.renameCheckTimer = null;
    }
    if (this.currentWatcher) {
      this.currentWatcher.close();
      this.currentWatcher = null;
    }

    if (!newFile) return;

    try {
      // Watch for changes to the custom CSS file
      // and update the CSS when it changes
      this.currentWatcher = fs.watch(newFile, {}, (type) => {
        if (type === "change") {
          this.updateCSS();
        } else if (type === "rename") {
          // Editors often save atomically by replacing the inode, which emits "rename".
          if (this.renameCheckTimer) clearTimeout(this.renameCheckTimer);
          this.renameCheckTimer = setTimeout(() => {
            this.renameCheckTimer = null;
            if (!this.isEnabled) return;
            try {
              if (fs.existsSync(newFile)) {
                this.watchCSSFile(newFile);
                this.updateCSS();
                return;
              }
            } catch (err) {
              log.warn("custom-css: failed checking renamed CSS file", newFile, err);
            }

            const configStore = this.getService(ConfigStore);
            this.currentWatcher?.close();
            this.currentWatcher = null;
            this.enqueue(() => this.removeCSSInternal());
            if (configStore.get("appearance.customCSSPath") === newFile) {
              configStore.set("appearance.customCSSPath", null);
            }
          }, 150);
        }
      });
    } catch (err) {
      log.warn("custom-css: failed to watch CSS file", newFile, err);
    }
  }
}
