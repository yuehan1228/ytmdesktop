import { nativeImage } from "electron";
import log from "electron-log";
import { getControlsIconPath } from "../../util";
import Service from "../service";
import { StoreSchema } from "~shared/store/schema";
import ConfigStore from "../configstore";
import AppWindowManager from "../windowmanager";
import { DependencyConstructor } from "~shared/types";
import { VideoState } from "~shared/playerstatestore/types";
import PlayerStateStore from "../playerstatestore";
import ProtectedAPIManager from "../protectedapimanager";

export default class TaskbarManager extends Service {
  public static override readonly dependencies: DependencyConstructor<Service>[] =
    [ConfigStore, AppWindowManager, ProtectedAPIManager, PlayerStateStore];

  private _initialized = false;
  public get initialized() {
    return this._initialized;
  }

  private previousIcon?: Electron.NativeImage;
  private playIcon?: Electron.NativeImage;
  private pauseIcon?: Electron.NativeImage;
  private nextIcon?: Electron.NativeImage;

  private lastHasVideo: boolean | null = null;
  private lastIsPlaying: boolean | null = null;
  private lastProgressValue: number | null = null;
  private lastProgressMode:
    | "none"
    | "normal"
    | "indeterminate"
    | "error"
    | "paused"
    | null = null;

  public override onPreInitialized(): void {}
  public onInitialized() {
    if (this._initialized)
      throw new Error("TaskbarManager is already initialized!");
    this._initialized = true;

    if (process.platform === "win32") {
      this.previousIcon = nativeImage.createFromPath(
        getControlsIconPath("play-previous-button.png"),
      );
      this.playIcon = nativeImage.createFromPath(
        getControlsIconPath("play-button.png"),
      );
      this.pauseIcon = nativeImage.createFromPath(
        getControlsIconPath("pause-button.png"),
      );
      this.nextIcon = nativeImage.createFromPath(
        getControlsIconPath("play-next-button.png"),
      );
    }

    log.info("TaskbarManager initialized");
  }
  public override onPostInitialized(): void {
    const configStore = this.getDependency(ConfigStore);
    const playerStateStore = this.getDependency(PlayerStateStore);

    playerStateStore.on("state-changed", () => this.reconcileTaskbar());
    configStore.onDidChange("playback", (state) =>
      this.reconcileTaskbar(state),
    );

    this.reconcileTaskbar();
  }
  public override onTerminated(): void {}

  public reconcileTaskbar(state?: StoreSchema["playback"]) {
    const windowManager = this.getDependency(AppWindowManager);
    if (windowManager.hasWindow("Main")) {
      const mainWindow = windowManager.getWindow("Main");

      const playerStateStore = this.getDependency(PlayerStateStore);

      const playerState = playerStateStore.getState();
      const hasVideo = !!playerState.videoDetails;
      const isPlaying = playerState.trackState === VideoState.Playing;

      if (
        process.platform === "win32" &&
        (this.lastHasVideo !== hasVideo || this.lastIsPlaying !== isPlaying)
      ) {
        this.lastHasVideo = hasVideo;
        this.lastIsPlaying = isPlaying;

        const taskbarFlags: string[] = [];
        if (!hasVideo) {
          taskbarFlags.push("disabled");
        }

        const protectedApiManager = this.getDependency(ProtectedAPIManager);
        mainWindow.setThumbarButtons([
          {
            tooltip: "Previous",
            icon: this.previousIcon!,
            flags: taskbarFlags,
            async click() {
              const remoteControlApi =
                protectedApiManager.createOrGetAPI("RemoteControl");
              remoteControlApi.postMessage("execute", "previous");
            },
          },
          {
            tooltip: "Play/Pause",
            icon: isPlaying ? this.pauseIcon! : this.playIcon!,
            flags: taskbarFlags,
            async click() {
              const remoteControlApi =
                protectedApiManager.createOrGetAPI("RemoteControl");
              remoteControlApi.postMessage("execute", "playPause");
            },
          },
          {
            tooltip: "Next",
            icon: this.nextIcon!,
            flags: taskbarFlags,
            async click() {
              const remoteControlApi =
                protectedApiManager.createOrGetAPI("RemoteControl");
              remoteControlApi.postMessage("execute", "next");
            },
          },
        ]);
      }

      let progressInTaskbar = false;
      if (!state) {
        const configStore = this.getDependency(ConfigStore);
        progressInTaskbar = configStore.get("playback.progressInTaskbar");
      } else {
        progressInTaskbar = state.progressInTaskbar;
      }

      let targetProgress = -1;
      let targetMode: "none" | "normal" | "indeterminate" | "error" | "paused" =
        "none";
      if (
        progressInTaskbar &&
        playerState.videoDetails &&
        playerState.videoDetails.durationSeconds > 0
      ) {
        targetProgress =
          Math.round(
            (playerState.videoProgress /
              playerState.videoDetails.durationSeconds) *
              100,
          ) / 100;
        targetProgress = Math.max(0, Math.min(1, targetProgress));
        targetMode = isPlaying ? "normal" : "paused";
      }

      if (
        this.lastProgressValue !== targetProgress ||
        this.lastProgressMode !== targetMode
      ) {
        this.lastProgressValue = targetProgress;
        this.lastProgressMode = targetMode;
        if (targetProgress >= 0) {
          mainWindow.setProgressBar(targetProgress, { mode: targetMode });
        } else {
          mainWindow.setProgressBar(-1);
        }
      }
    }
  }
}
