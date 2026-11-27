import { WindowsEventArguments, YTMViewStatus } from "~shared/types";
import Store from "../store-ipc/store";
import {
  StoreSchema,
  MemoryStoreSchema,
  AppLanguage,
} from "~shared/store/schema";
import MemoryStore from "../store-ipc/memory-store";
import { PlayerState } from "~shared/playerstatestore/types";

declare global {
  interface Window {
    ytmd: {
      // i18n
      i18n: {
        getLocaleInfo(): Promise<{
          language: AppLanguage;
          systemLocale: string;
        }>;
        onLanguageChanged(
          callback: (language: AppLanguage) => void,
        ): () => void;
      };

      // Settings specific
      isDarwin: boolean;
      isLinux: boolean;
      isWindows: boolean;
      store: Store<StoreSchema>;
      memoryStore: MemoryStore<MemoryStoreSchema>;
      safeStorage: {
        decryptString(value: string): Promise<string | null>;
        encryptString(value: string): Promise<string>;
      };
      openSettingsWindow(): void;
      openMiniplayerWindow(): void;
      restartApplication(): void;
      restartApplicationForUpdate(): void;
      getTrueFilePath(file: File): string;
      lastFMStepAuthenticate(): void;
      processVersions: {
        electron: string;
        chrome: string;
      };

      // Companion Authorization specific
      sendResult(authorized: boolean): void;
      getAppName(): Promise<string>;
      getCode(): Promise<string>;

      // Main window specific
      isMainWindow: boolean;
      switchFocus(context: "main" | "ytm"): void;

      // YTM view specific
      ytmViewNavigateDefault(): void;
      ytmViewRecreate(): void;
      ytmViewStatusChanged(callback: (status: YTMViewStatus) => void): void;
      ytmViewLoadError(
        callback: (loadError: { code: number; description: string }) => void,
      ): void;
      ytmViewReload(): void;

      // View specific
      appViewHiding(callback: () => void): void;
      appViewShowing(callback: () => void): void;
      appViewHide(): void;

      // Window control
      minimizeWindow(): void;
      maximizeWindow(): void;
      restoreWindow(): void;
      closeWindow(): void;
      setAlwaysOnTopWindow(alwaysOnTop: boolean): void;
      handleWindowEvents(callback: (args: WindowsEventArguments) => void): void;
      requestWindowState(): void;

      // App specific
      getAppVersion(): Promise<string>;
      getReleaseMetadata(): Promise<{ name: string; notes: string }>;
      checkForUpdates(): void;
      handleCheckingForUpdate(callback: () => void): void;
      handleUpdateAvailable(callback: () => void): void;
      handleUpdateNotAvailable(callback: () => void): void;
      handleUpdateDownloaded(callback: () => void): void;
      isAppUpdateAvailable(): Promise<boolean>;
      isAppUpdateDownloaded(): Promise<boolean>;
      autoUpdater: {
        onChecking(callback: () => void): void;
        onNotAvailable(callback: () => void): void;
        onAvailable(callback: () => void): void;
        onDownloaded(callback: () => void): void;
        onError(callback: () => void): void;
      };

      // Miniplayer specific
      playerStore: {
        getState(): Promise<PlayerState | null>;
        handleStateChanged(callback: (state: PlayerState) => void): void;
      };
      executeCommandInYTMView(command: string, ...args: unknown[]): void;
      isWayland(): boolean;
    };
  }

  // Fixes the navigator type to include windowControlsOverlay
  interface Navigator {
    windowControlsOverlay: {
      visible: boolean;
      addEventListener(
        event: "geometrychange",
        listener: (event: { visible: boolean }) => void,
      ): void;
    };
  }
}
