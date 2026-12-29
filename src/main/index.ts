import {
  app,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  MenuItemConstructorOptions,
  nativeTheme,
  powerMonitor,
  safeStorage,
  screen,
  shell,
  Tray,
} from "electron";
import log from "electron-log";
import { getIconPath, v1ConfigMigration } from "./util";
import { AppView } from "./services/windowmanager/appview";
import {
  YTMViewSetupCompletionFlags,
  YTMViewSetupCompletionFlagsNames,
  YTMViewStatus,
} from "~shared/types";
import CompanionServer from "./integrations/companion-server";
import CustomCSS from "./integrations/custom-css";
import DiscordPresence from "./integrations/discord-presence";
import LastFM from "./integrations/last-fm";
import NowPlayingNotifications from "./integrations/notifications";
import VolumeRatio from "./integrations/volume-ratio";
import EnhancedMediaService from "./integrations/enhanced-media-service";
import path from "node:path";
import electronSquirrelStartup from "electron-squirrel-startup";
import { ServiceHost } from "./services/servicehost";
import WatchDog from "./services/watchdog";
import AutoUpdater from "./services/autoupdater";
import ConfigStore from "./services/configstore";
import IntegrationManager, {
  IntegrationManagerHook,
} from "./services/integrationmanager";
import YTMViewManager from "./services/ytmviewmanager";
import ShortcutManager from "./services/shortcutmanager";
import TaskbarManager from "./services/taskbarmanager";
import AppWindowManager from "./services/windowmanager";
import { ServiceCollection } from "./services/servicecollection";
import StateManager from "./services/statemanager";
import MemoryStore from "./services/memorystore";
import { MemoryStoreSchema, TrayIconStyle } from "~shared/store/schema";
import ProtocolManager from "./services/protocolmanager";
import PlayerStateStore from "./services/playerstatestore";
import ProtectedAPIManager from "./services/protectedapimanager";
import { VideoType } from "~shared/playerstatestore/types";
import { resolveLocale, t } from "~shared/i18n";

declare const ALL_WINDOWS_VITE_DEV_SERVER_URL: string;

// Squirrel shortcut creation/removal
// This is part of application installation/uninstallation process close the app immediately
if (electronSquirrelStartup) {
  app.exit();
}

const serviceCollection = new ServiceCollection();
serviceCollection.addServices([
  WatchDog,
  ConfigStore,
  AppWindowManager,
  MemoryStore<MemoryStoreSchema>,
  AutoUpdater,
  StateManager,
  ProtectedAPIManager,
  PlayerStateStore,
  YTMViewManager,
  ShortcutManager,
  TaskbarManager,
  ProtocolManager,
  // This will always go last as it depends on every service since it's an optional system and integrations can perform work with any service
  IntegrationManager,
]);
const serviceHost = new ServiceHost(serviceCollection);

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.exit(0);
} else {
  app.on("second-instance", (_, commandLine) => {
    // If the service host isn't initialized the app is still starting up
    if (!serviceHost.initialized) return;

    log.debug("Second instance");

    const windowManager = serviceHost.getService(AppWindowManager);
    if (windowManager.hasWindow("Miniplayer")) {
      log.debug("Closing miniplayer");
      // Main window will automatically show upon closure of the miniplayer
      windowManager.getWindow("Miniplayer").closeWindow();
    } else if (windowManager.hasWindow("Main")) {
      windowManager.getWindow("Main").showAndFocus();
    }

    if (serviceHost.initialized)
      serviceHost
        .getService(ProtocolManager)
        .handleYTMDProtocol(commandLine[commandLine.length - 1]);
  });
}

log.info("Application launched");

// Application prerequisites before fully starting
app.enableSandbox();

// appMenu allows for some basic windows management, editMenu allow for copy and paste shortcuts on MacOS
const template: MenuItemConstructorOptions[] = [
  { role: "appMenu", label: "YTMDesktop" },
  { role: "editMenu" },
];
const builtMenu =
  process.platform === "darwin" ? Menu.buildFromTemplate(template) : null; // null for performance https://www.electronjs.org/docs/latest/tutorial/performance#8-call-menusetapplicationmenunull-when-you-do-not-need-a-default-menu
Menu.setApplicationMenu(builtMenu);

// At this stage the next lifecycle is PreInitialized
serviceHost.runNextLifecycle();
const integrationManager = serviceHost.getService(IntegrationManager);
function getCurrentLocale() {
  const configStore = serviceHost.getService(ConfigStore);
  return resolveLocale(configStore.get("general.language"), app.getLocale());
}

integrationManager.on("enable-error", (integration, error) => {
  const locale = getCurrentLocale();
  const dialogMessage = `${t(locale, "dialogs.integrationErrorDetail", { name: integration.name })}\n\n${error.stack}`;
  dialog.showMessageBox({
    title: t(locale, "dialogs.integrationErrorTitle"),
    message: t(locale, "dialogs.integrationErrorMessage"),
    detail: dialogMessage,
    type: "warning",
    buttons: [t(locale, "common.okay")],
  });
});
integrationManager.createIntegrations([
  CompanionServer,
  DiscordPresence,
  LastFM,
  NowPlayingNotifications,
  VolumeRatio,
  CustomCSS,
  EnhancedMediaService,
]);
integrationManager.runHook(IntegrationManagerHook.AppBeforeReady);

let tray: Tray;
let trayContextMenu;
let isQuitting = false;
let isFlushingBeforeQuit = false;

function getSafeWindowBounds(
  bounds: Electron.Rectangle | null,
): Partial<Electron.Rectangle> {
  if (!bounds) return {};

  const displays = screen.getAllDisplays();
  const isVisibleOnAnyDisplay = displays.some((display) => {
    const area = display.workArea;
    const overlapX = Math.max(
      0,
      Math.min(bounds.x + bounds.width, area.x + area.width) -
        Math.max(bounds.x, area.x),
    );
    const overlapY = Math.max(
      0,
      Math.min(bounds.y + bounds.height, area.y + area.height) -
        Math.max(bounds.y, area.y),
    );
    return overlapX >= 40 && overlapY >= 40;
  });

  if (isVisibleOnAnyDisplay) {
    return bounds;
  }

  return {
    width: bounds.width,
    height: bounds.height,
  };
}

app.on("ready", async () => {
  log.info("Application ready");

  // At this stage the next lifecycle is Initialized
  serviceHost.runNextLifecycle();

  const configStore = serviceHost.getService(ConfigStore);
  const memoryStore = serviceHost.getService(MemoryStore<MemoryStoreSchema>);
  const autoUpdater = serviceHost.getService(AutoUpdater);
  const windowManager = serviceHost.getService(AppWindowManager);
  const ytmViewManager = serviceHost.getService(YTMViewManager);
  const stateManager = serviceHost.getService(StateManager);
  const playerStateStore = serviceHost.getService(PlayerStateStore);

  //#region Updater Check
  let updaterWindow: ReturnType<AppWindowManager["createWindow"]> | null = null;
  if (!autoUpdater.isDisabled()) {
    updaterWindow = windowManager.createWindow("Browser", {
      name: "Updater",
      autoRecreate: false,
      waitForViews: true,
      url: app.isPackaged
        ? "ytmd-app://updater"
        : ALL_WINDOWS_VITE_DEV_SERVER_URL + "/windows/updater/index.html",
      electronOptions: {
        width: 256,
        height: 320,
        minWidth: 256,
        minHeight: 320,
        resizable: false,
        frame: false,
        show: false,
        icon: getIconPath("ytmd.png"),
        titleBarStyle: "hidden",
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          preload: path.join(
            __dirname,
            `../preload/windows/updater/preload.cjs`,
          ),
          devTools: !app.isPackaged
            ? true
            : configStore.get("developer.enableDevTools"),
        },
      },
    });
    const autoUpdaterCallbacks = {
      checking: () => updaterWindow?.webContents?.send("autoUpdater:checking"),
      available: () =>
        updaterWindow?.webContents?.send("autoUpdater:available"),
      notAvailable: () =>
        updaterWindow?.webContents?.send("autoUpdater:not-available"),
      downloaded: () =>
        updaterWindow?.webContents?.send("autoUpdater:downloaded"),
      error: () => updaterWindow?.webContents?.send("autoUpdater:error"),
    };
    autoUpdater.once("checking", autoUpdaterCallbacks.checking);
    autoUpdater.once("available", autoUpdaterCallbacks.available);
    autoUpdater.once("not-available", autoUpdaterCallbacks.notAvailable);
    autoUpdater.once("downloaded", autoUpdaterCallbacks.downloaded);
    autoUpdater.once("error", autoUpdaterCallbacks.error);
    if (await autoUpdater.checkForUpdates(true)) {
      autoUpdater.quitAndInstall();
      return;
    }
    // Ensure the events are unbinded as we don't need them anymore
    autoUpdater.off("checking", autoUpdaterCallbacks.checking);
    autoUpdater.off("available", autoUpdaterCallbacks.available);
    autoUpdater.off("not-available", autoUpdaterCallbacks.notAvailable);
    autoUpdater.off("downloaded", autoUpdaterCallbacks.downloaded);
    autoUpdater.off("error", autoUpdaterCallbacks.error);
  }
  //#endregion

  // At this stage the next lifecycle is PostInitialized
  serviceHost.runNextLifecycle();

  v1ConfigMigration(serviceHost.getService(ConfigStore));

  //#region safeStorage setup and checks
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    memoryStore.set("safeStorageAvailable", false);
  } else {
    memoryStore.set("safeStorageAvailable", true);
  }

  ipcMain.handle("safeStorage:decryptString", async (event, value: string) => {
    if (!memoryStore.get("safeStorageAvailable"))
      throw new Error("safeStorage is unavailable");

    if (value) {
      const decrypt = await safeStorage.decryptStringAsync(
        Buffer.from(value, "hex"),
      );
      return decrypt.result;
    } else {
      return null;
    }
  });

  ipcMain.handle("safeStorage:encryptString", async (event, value: string) => {
    if (!memoryStore.get("safeStorageAvailable"))
      throw new Error("safeStorage is unavailable");

    const encrypt = await safeStorage.encryptStringAsync(value);
    return encrypt.toString("hex");
  });
  //#endregion

  //#region App IPC
  ipcMain.handle("app:getVersion", () => {
    return app.getVersion();
  });

  ipcMain.on("app:relaunch", () => {
    app.relaunch();
    app.quit();
  });
  //#endregion

  //#region Main Window
  const scaleFactor =
    process.platform === "darwin" ? 1 : screen.getPrimaryDisplay().scaleFactor;
  const windowBounds = getSafeWindowBounds(
    configStore.get("state.windowBounds"),
  );

  const mainView = new AppView({
    name: "Main",
    url: app.isPackaged
      ? "ytmd-app://main"
      : ALL_WINDOWS_VITE_DEV_SERVER_URL + "/windows/main/index.html",
    autoRecreate: true,
    viewState: {
      autoResize: {
        width: true,
        height: true,
        offsetHeight: {
          anchor: "Bottom",
          pixels: 36,
        },
      },
    },
    electronOptions: {
      webPreferences: {
        transparent: true,
        sandbox: true,
        contextIsolation: true,
        preload: path.join(__dirname, `../preload/windows/main/preload.cjs`),
        devTools: !app.isPackaged
          ? true
          : configStore.get("developer.enableDevTools"),
      },
    },
  });
  mainView.ipcOn("ytmView:reload", () => {
    const ytmView = ytmViewManager.getView();
    if (ytmView) {
      ytmView.webContents?.reload();
    }
  });

  const mainWindow = windowManager.createWindow("Browser", {
    name: "Main",
    autoRecreate: false,
    waitForViews: true,
    windowState: {
      maximized: configStore.get("state.windowMaximized"),
    },
    views: [mainView],
    url: app.isPackaged
      ? "ytmd-app://titlebar"
      : ALL_WINDOWS_VITE_DEV_SERVER_URL + "/windows/titlebar/index.html",
    electronOptions: {
      width: windowBounds.width ?? Math.round(1280 / scaleFactor),
      height: windowBounds.height ?? Math.round(720 / scaleFactor),
      x: windowBounds.x,
      y: windowBounds.y,
      minWidth: 156,
      minHeight: 180,
      frame: false,
      show: false,
      icon: getIconPath("ytmd.png"),
      titleBarStyle: "hidden",
      ...(process.platform === "darwin"
        ? { trafficLightPosition: { x: 12, y: 11 } }
        : {
            titleBarOverlay: {
              color: "#000000",
              symbolColor: "#BBBBBB",
              height: 36,
            },
          }),
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        preload: path.join(
          __dirname,
          `../preload/windows/titlebar/preload.cjs`,
        ),
        devTools: !app.isPackaged
          ? true
          : configStore.get("developer.enableDevTools"),
        additionalArguments: ["is-main-window"],
      },
    },
  });

  mainWindow.on("electronwindow-resize", () => {
    stateManager.updateState({
      windowBounds: mainWindow._getElectronWindow().getBounds(),
    });
  });
  mainWindow.on("electronwindow-move", () => {
    stateManager.updateState({
      windowBounds: mainWindow._getElectronWindow().getBounds(),
    });
  });
  mainWindow.on("electronwindow-maximize", () => {
    stateManager.updateState({
      windowMaximized: true,
    });
  });
  mainWindow.on("electronwindow-unmaximize", () => {
    stateManager.updateState({
      windowMaximized: false,
    });
  });
  mainWindow.on("electronwindow-enter-full-screen", () => {
    mainView.setAutoResize({
      offsetHeight: {
        anchor: "Top",
        pixels: 0,
      },
    });
    ytmViewManager.getView()?.setAutoResize({
      offsetHeight: {
        anchor: "Top",
        pixels: 0,
      },
    });
  });
  mainWindow.on("electronwindow-leave-full-screen", () => {
    mainView.setAutoResize({
      offsetHeight: {
        anchor: "Bottom",
        pixels: 36,
      },
    });
    ytmViewManager.getView()?.setAutoResize({
      offsetHeight: {
        anchor: "Bottom",
        pixels: 36,
      },
    });
  });
  // This event is not called if the app is quitting
  // Do not put critical clean up code here
  mainWindow.on("electronwindow-close", (event) => {
    stateManager.updateState({
      windowBounds: mainWindow._getElectronWindow().getBounds(),
    });
    stateManager.updateState({
      windowMaximized: mainWindow._getElectronWindow().isMaximized(),
    });

    if (
      !isQuitting &&
      (process.platform === "darwin" ||
        configStore.get("general.hideToTrayOnClose"))
    ) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  function openSettingsWindow() {
    if (windowManager.hasWindow("Settings")) {
      windowManager.getWindow("Settings").showAndFocus();
      return;
    }

    const mainWindowBounds = mainWindow._getElectronWindow().getBounds();
    const settingsWindow = windowManager.createWindow("Browser", {
      name: "Settings",
      autoRecreate: false,
      waitForViews: true,
      url: app.isPackaged
        ? "ytmd-app://settings"
        : ALL_WINDOWS_VITE_DEV_SERVER_URL + "/windows/settings/index.html",
      electronOptions: {
        width: 800,
        height: 600,
        x: Math.round(mainWindowBounds.x + (mainWindowBounds.width / 2 - 400)),
        y: Math.round(mainWindowBounds.y + (mainWindowBounds.height / 2 - 300)),
        minimizable: false,
        maximizable: false,
        resizable: false,
        frame: false,
        show: false,
        icon: getIconPath("ytmd.png"),
        parent: mainWindow._getElectronWindow(),
        modal: process.platform !== "darwin",
        titleBarStyle: "hidden",
        ...(process.platform === "darwin"
          ? { trafficLightPosition: { x: 12, y: 11 } }
          : {
              titleBarOverlay: {
                color: "#000000",
                symbolColor: "#BBBBBB",
                height: 36,
              },
            }),
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          preload: path.join(
            __dirname,
            `../preload/windows/settings/preload.cjs`,
          ),
          devTools: !app.isPackaged
            ? true
            : configStore.get("developer.enableDevTools"),
        },
      },
    });
    settingsWindow.setWindowOpenHandler((details) => {
      if (
        details.url === "https://github.com/ytmdesktop/ytmdesktop" ||
        details.url === "https://ytmdesktop.github.io/"
      ) {
        shell.openExternal(details.url);
      }

      return {
        action: "deny",
      };
    });
  }

  mainWindow.ipcOn("window:openSettings", openSettingsWindow);

  mainWindow.ipcOn("window:openMiniplayer", () => {
    if (windowManager.hasWindow("Miniplayer")) {
      windowManager.getWindow("Miniplayer").showAndFocus();
      return;
    }

    const scaleFactor =
      process.platform === "darwin"
        ? 1
        : screen.getPrimaryDisplay().scaleFactor;
    const windowBounds = getSafeWindowBounds(
      configStore.get("state.miniplayerWindowBounds"),
    );
    const defaultMiniplayerWidth =
      process.platform === "darwin" ? 480 : Math.round(600 / scaleFactor);
    const defaultMiniplayerHeight =
      process.platform === "darwin" ? 320 : Math.round(400 / scaleFactor);
    const miniplayerWidth = windowBounds.width ?? defaultMiniplayerWidth;
    const miniplayerHeight = windowBounds.height ?? defaultMiniplayerHeight;

    const mainWindowBounds = mainWindow._getElectronWindow().getBounds();
    const miniplayerWindow = windowManager.createWindow("Browser", {
      name: "Miniplayer",
      autoRecreate: false,
      waitForViews: true,
      url: app.isPackaged
        ? "ytmd-app://miniplayer"
        : ALL_WINDOWS_VITE_DEV_SERVER_URL + "/windows/miniplayer/index.html",
      electronOptions: {
        width: miniplayerWidth,
        height: miniplayerHeight,
        minWidth: 240,
        minHeight: 240,
        x:
          windowBounds.x ??
          Math.round(
            mainWindowBounds.x +
              (mainWindowBounds.width / 2 - miniplayerWidth / 2),
          ),
        y:
          windowBounds.y ??
          Math.round(
            mainWindowBounds.y +
              (mainWindowBounds.height / 2 - miniplayerHeight / 2),
          ),
        minimizable: false,
        maximizable: false,
        frame: false,
        show: false,
        icon: getIconPath("ytmd.png"),
        titleBarStyle: "hidden",
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          preload: path.join(
            __dirname,
            `../preload/windows/miniplayer/preload.cjs`,
          ),
          devTools: !app.isPackaged
            ? true
            : configStore.get("developer.enableDevTools"),
        },
      },
    });
    // On mac and windows `pop-up-menu` will keep the miniplayer above the dock or taskbar
    const nativeMiniplayer = miniplayerWindow._getElectronWindow();
    nativeMiniplayer.setAlwaysOnTop(true, "pop-up-menu");
    if (process.platform === "darwin") {
      nativeMiniplayer.setWindowButtonVisibility(false);
      nativeMiniplayer.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true,
      });
    }
    miniplayerWindow.on("electronwindow-will-resize", () => {
      const playerState = playerStateStore.getState();
      if (playerState.videoDetails?.videoType === VideoType.MusicVideo) {
        miniplayerWindow.setAspectRatio(16 / 9);
      } else if (playerState.videoDetails?.videoType === VideoType.MusicAudio) {
        miniplayerWindow.setAspectRatio(1);
      }
    });
    miniplayerWindow.on("electronwindow-resize", () => {
      stateManager.updateState({
        miniplayerWindowBounds: miniplayerWindow
          ._getElectronWindow()
          .getBounds(),
      });
    });
    miniplayerWindow.on("electronwindow-move", () => {
      stateManager.updateState({
        miniplayerWindowBounds: miniplayerWindow
          ._getElectronWindow()
          .getBounds(),
      });
    });

    miniplayerWindow.once("electronwindow-close", () => {
      stateManager.updateState({
        miniplayerWindowBounds: miniplayerWindow
          ._getElectronWindow()
          .getBounds(),
      });
      mainWindow.showAndFocus();
    });

    miniplayerWindow.ipcOn(
      "remoteControl:execute",
      (event, command: string, ...args: unknown[]) => {
        const remoteControlApi = serviceHost
          .getService(ProtectedAPIManager)
          .createOrGetAPI("RemoteControl");
        remoteControlApi.postMessage("execute", command, ...args);
      },
    );

    miniplayerWindow.ipcHandle("playerStateStore:getState", () => {
      const playerStateStore = serviceHost.getService(PlayerStateStore);
      return playerStateStore.getState();
    });

    mainWindow.hide();
  });

  mainWindow.ipcOn("ytmView:navigateDefault", () => {
    const ytmView = ytmViewManager.getView();
    if (ytmView) ytmView.webContents?.loadURL("https://music.youtube.com/");
  });
  //#endregion

  // Late updater window closure to prevent Electron from emitting window-all-closed before creating the main window
  updaterWindow?.destroyWindow();

  //#region Tray creation
  function trayIconFileName(style: TrayIconStyle) {
    if (process.platform === "win32") return "tray.ico";
    if (process.platform === "darwin") return "trayTemplate.png";

    let color: "white" | "black";
    if (style === TrayIconStyle.White) {
      color = "white";
    } else if (style === TrayIconStyle.Black) {
      color = "black";
    } else {
      color = nativeTheme.shouldUseDarkColors ? "white" : "black";
    }
    return `ytmd_${color}.png`;
  }

  function getTrayIconPath() {
    const style = configStore.get("appearance").trayIconStyle;
    const iconsDir = app.isPackaged
      ? process.resourcesPath
      : path.join(app.getAppPath(), "src/assets/icons");
    return path.join(iconsDir, trayIconFileName(style));
  }

  function setTrayIcon() {
    tray.setImage(getTrayIconPath());
  }

  function buildMediaControlMenuItems(
    locale: ReturnType<typeof getCurrentLocale>,
  ): MenuItemConstructorOptions[] {
    return [
      {
        label: t(locale, "tray.showHide"),
        type: "normal",
        click: () => {
          if (windowManager.hasWindow("Miniplayer")) {
            windowManager.getWindow("Miniplayer").closeWindow();
            // Closing the miniplayer automatically shows and focuses the mainWindow so we don't need to continue
            return;
          }

          if (mainWindow.isVisible()) {
            mainWindow.hide();
          } else {
            mainWindow.showAndFocus();
          }
        },
      },
      {
        label: t(locale, "tray.playPause"),
        type: "normal",
        click: async () => {
          const remoteControlApi = serviceHost
            .getService(ProtectedAPIManager)
            .createOrGetAPI("RemoteControl");
          remoteControlApi.postMessage("execute", "playPause");
        },
      },
      {
        label: t(locale, "tray.previous"),
        type: "normal",
        click: async () => {
          const remoteControlApi = serviceHost
            .getService(ProtectedAPIManager)
            .createOrGetAPI("RemoteControl");
          remoteControlApi.postMessage("execute", "previous");
        },
      },
      {
        label: t(locale, "tray.next"),
        type: "normal",
        click: async () => {
          const remoteControlApi = serviceHost
            .getService(ProtectedAPIManager)
            .createOrGetAPI("RemoteControl");
          remoteControlApi.postMessage("execute", "next");
        },
      },
    ];
  }

  function buildTrayContextMenu() {
    const locale = getCurrentLocale();
    return Menu.buildFromTemplate([
      {
        label: "YTMDesktop",
        type: "normal",
        enabled: false,
      },
      {
        type: "separator",
      },
      ...buildMediaControlMenuItems(locale),
      {
        type: "separator",
      },
      {
        label: t(locale, "tray.quit"),
        type: "normal",
        click: () => {
          app.quit();
        },
      },
    ]);
  }

  function updateTrayContextMenu() {
    trayContextMenu = buildTrayContextMenu();
    tray.setContextMenu(trayContextMenu);
  }

  function updateDockMenu() {
    if (process.platform !== "darwin") return;
    const locale = getCurrentLocale();
    app.dock?.setMenu(
      Menu.buildFromTemplate(buildMediaControlMenuItems(locale)),
    );
  }

  function updateDarwinApplicationMenu() {
    if (process.platform !== "darwin") return;

    const locale = getCurrentLocale();
    const devToolsEnabled =
      !app.isPackaged || configStore.get("developer.enableDevTools");
    const appMenuTemplate: MenuItemConstructorOptions[] = [
      {
        label: "YTMDesktop",
        submenu: [
          { role: "about" },
          { type: "separator" },
          {
            label: t(locale, "menu.settings"),
            accelerator: "CmdOrCtrl+,",
            click: openSettingsWindow,
          },
          { type: "separator" },
          { role: "services" },
          { type: "separator" },
          { role: "hide" },
          { role: "hideOthers" },
          { role: "unhide" },
          { type: "separator" },
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      {
        label: t(locale, "menu.view"),
        submenu: [
          {
            label: t(locale, "menu.reload"),
            accelerator: "CmdOrCtrl+R",
            click: () => {
              ytmViewManager.getView()?.webContents?.reload();
            },
          },
          { type: "separator" },
          {
            label: t(locale, "menu.zoomIn"),
            accelerator: "CmdOrCtrl+Plus",
            click: () => {
              const currentZoom = configStore.get("appearance.zoom") ?? 100;
              configStore.set(
                "appearance.zoom",
                Math.min(300, currentZoom + 10),
              );
            },
          },
          {
            label: t(locale, "menu.zoomOut"),
            accelerator: "CmdOrCtrl+-",
            click: () => {
              const currentZoom = configStore.get("appearance.zoom") ?? 100;
              configStore.set(
                "appearance.zoom",
                Math.max(30, currentZoom - 10),
              );
            },
          },
          {
            label: t(locale, "menu.resetZoom"),
            accelerator: "CmdOrCtrl+0",
            click: () => {
              configStore.set("appearance.zoom", 100);
            },
          },
          { type: "separator" },
          {
            label: t(locale, "menu.toggleFullScreen"),
            role: "togglefullscreen",
          },
          ...(devToolsEnabled
            ? ([
                { type: "separator" },
                {
                  label: t(locale, "menu.toggleDevTools"),
                  accelerator: "Alt+Cmd+I",
                  click: () => {
                    ytmViewManager.getView()?.webContents?.toggleDevTools();
                  },
                },
              ] satisfies MenuItemConstructorOptions[])
            : []),
        ],
      },
      {
        label: t(locale, "menu.window"),
        role: "windowMenu",
      },
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(appMenuTemplate));
  }

  tray = new Tray(getTrayIconPath());
  tray.setToolTip("YTMDesktop");
  updateTrayContextMenu();
  updateDockMenu();
  updateDarwinApplicationMenu();

  if (process.platform !== "darwin") {
    tray.on("click", () => {
      mainWindow.showAndFocus();
    });
    nativeTheme.on("updated", setTrayIcon);
  }

  configStore.onDidChange("appearance", (newAppearance, oldAppearance) => {
    if (newAppearance?.trayIconStyle !== oldAppearance?.trayIconStyle) {
      setTrayIcon();
    }
  });
  configStore.onDidChange("general", (newGeneral, oldGeneral) => {
    if (newGeneral?.language !== oldGeneral?.language) {
      updateTrayContextMenu();
      updateDockMenu();
      updateDarwinApplicationMenu();
    }
  });
  configStore.onDidChange("developer", (newDeveloper, oldDeveloper) => {
    if (newDeveloper?.enableDevTools !== oldDeveloper?.enableDevTools) {
      updateDarwinApplicationMenu();
    }
  });

  log.info("Created tray icon");
  //#endregion

  // Wait for the main window to be ready
  await mainWindow.ready();

  // Attach events for the ytmviewmanager
  ytmViewManager.on("status-changed", async () => {
    mainView.webContents?.send("ytmView:statusChanged", ytmViewManager.status);
    if (ytmViewManager.status === YTMViewStatus.Ready) {
      await mainView.hide(true);
      if (ytmViewManager.hasError()) {
        const locale = getCurrentLocale();
        const hookError = ytmViewManager.getError();
        const setupFlags = ytmViewManager.getSetupFlags();
        const setupFlagNames = YTMViewSetupCompletionFlagsNames.filter(
          (key) => key != "LocationNotApplicable",
        );
        const setFlags = setupFlagNames.filter(
          (key) => (setupFlags & YTMViewSetupCompletionFlags[key]) !== 0,
        );
        const unsetFlags = setupFlagNames.filter(
          (key) => (setupFlags & YTMViewSetupCompletionFlags[key]) === 0,
        );

        const dialogMessage =
          `${t(locale, "dialogs.hookErrorIntro")}\n\nHook log:\n${setFlags.map((flag) => `    ${flag}... OK\n`).join("")}${unsetFlags.map((flag) => `    ${flag}... FAIL\n`).join("")}\n` +
          `${hookError?.stack}`;
        dialog
          .showMessageBox({
            title: t(locale, "dialogs.hookErrorTitle"),
            message: t(locale, "dialogs.hookErrorMessage"),
            detail: dialogMessage,
            type: "warning",
            buttons: [
              t(locale, "common.copyAndUnderstand"),
              t(locale, "common.understand"),
            ],
          })
          .then((result) => {
            if (result.response === 0) {
              clipboard.writeText(`${dialogMessage}`);
            }
          });
      }
    } else {
      await mainView.show(true);
    }
  });
  ytmViewManager.on("view-recreated", async () => {
    await mainView.show(true);
  });
  ytmViewManager.on("unresponsive", async () => {
    await mainView.show(true);
  });
  ytmViewManager.on("responsive", async () => {
    await mainView.hide(true);
  });
  ytmViewManager.on("load-errored", () => {
    mainView.webContents?.send("ytmView:loadError", ytmViewManager.loadError);
  });

  // Initially create the YTM view and attach it
  ytmViewManager.createView();
  const ytmView = ytmViewManager.getView();
  if (ytmView) mainWindow.attachView(ytmView, 0);

  // This hides the main view if it was recreated and the YTMView is in a ready state
  await mainView.on("recreated", async () => {
    await ytmViewManager.ready();
    await mainView.hide(true);
  });

  integrationManager.runHook(IntegrationManagerHook.AppReady);

  // Show a changelog popup window if one should be shown
  if (configStore.get("metadata.appVersion") !== app.getVersion()) {
    const mainWindowBounds = mainWindow._getElectronWindow().getBounds();
    const changelogWindow = windowManager.createWindow("Browser", {
      name: "Changelog",
      autoRecreate: false,
      waitForViews: true,
      url: app.isPackaged
        ? "ytmd-app://changelog"
        : ALL_WINDOWS_VITE_DEV_SERVER_URL + "/windows/changelog/index.html",
      electronOptions: {
        width: 800,
        height: 600,
        x: Math.round(mainWindowBounds.x + (mainWindowBounds.width / 2 - 400)),
        y: Math.round(mainWindowBounds.y + (mainWindowBounds.height / 2 - 300)),
        minimizable: false,
        maximizable: false,
        frame: false,
        show: false,
        icon: getIconPath("ytmd.png"),
        parent: mainWindow._getElectronWindow(),
        modal: process.platform !== "darwin",
        titleBarStyle: "hidden",
        ...(process.platform === "darwin"
          ? { trafficLightPosition: { x: 12, y: 11 } }
          : {
              titleBarOverlay: {
                color: "#000000",
                symbolColor: "#BBBBBB",
                height: 36,
              },
            }),
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          preload: path.join(
            __dirname,
            `../preload/windows/changelog/preload.cjs`,
          ),
          devTools: !app.isPackaged
            ? true
            : configStore.get("developer.enableDevTools"),
        },
      },
    });
    changelogWindow.ipcHandle("changelog:getReleaseMetadata", async () => {
      try {
        const feedUrl = autoUpdater.getFeedUrlNoPlatform();
        // Not all platforms are supported so we just use win32 to grab the notes
        const res = await fetch(
          `${feedUrl}/win32/${configStore.get("metadata.appVersion")}`,
        );
        if (res.ok && res.status != 204) {
          const json = await res.json();
          return json;
        }

        return {
          name: app.getVersion(),
          notes: t(getCurrentLocale(), "dialogs.changelogFailed"),
        };
      } catch (err) {
        log.warn("Failed to retrieve changelog", err);
        return {
          name: app.getVersion(),
          notes: t(getCurrentLocale(), "dialogs.changelogFailed"),
        };
      }
    });
    const openSafeExternalUrl = (urlString: string) => {
      try {
        const parsed = new URL(urlString);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          shell.openExternal(parsed.toString());
        } else {
          log.warn(`Blocked opening unsafe URL protocol from changelog: ${urlString}`);
        }
      } catch {
        log.warn(`Blocked opening invalid URL from changelog: ${urlString}`);
      }
    };
    changelogWindow.setWindowOpenHandler((details) => {
      openSafeExternalUrl(details.url);

      return {
        action: "deny",
      };
    });
    changelogWindow.webContents?.on("will-navigate", (event) => {
      event.preventDefault();
      openSafeExternalUrl(event.url);
    });
    changelogWindow.webContents?.on("will-redirect", (event) => {
      event.preventDefault();
      openSafeExternalUrl(event.url);
    });
    changelogWindow.on("electronwindow-close", () => {
      configStore.set("metadata.appVersion", app.getVersion());
    });
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (!serviceHost.initialized) return;

  const windowManager = serviceHost.getService(AppWindowManager);
  if (windowManager.hasWindow("Miniplayer")) {
    windowManager.getWindow("Miniplayer").showAndFocus();
  } else if (windowManager.hasWindow("Main")) {
    windowManager.getWindow("Main").showAndFocus();
  }
});

app.on("open-url", (_, url) => {
  if (serviceHost.initialized)
    serviceHost.getService(ProtocolManager).handleYTMDProtocol(url);
});

// @ts-expect-error powerMonitor doesn't have the correct type here
powerMonitor.on("shutdown", (event: Electron.Event) => {
  event.preventDefault();
  isQuitting = true;
  if (serviceHost.initialized) {
    const stateManager = serviceHost.getService(StateManager);
    stateManager.forceWrite();
  }
  app.quit();
});
app.on("before-quit", (event) => {
  isQuitting = true;

  if (!isFlushingBeforeQuit) {
    event.preventDefault();
    isFlushingBeforeQuit = true;
    log.debug("Application going to quit, flushing state and session");

    const flushPromise = (async () => {
      if (serviceHost.initialized) {
        const stateManager = serviceHost.getService(StateManager);
        const ytmViewManager = serviceHost.getService(YTMViewManager);
        stateManager.forceWrite();
        await ytmViewManager.flushSession();
      }
    })();

    const timeoutPromise = new Promise<void>((resolve) =>
      setTimeout(resolve, 2000),
    );

    Promise.race([flushPromise, timeoutPromise]).finally(() => {
      if (serviceHost.initialized) {
        const windowManager = serviceHost.getService(AppWindowManager);
        windowManager.forceWindowClosures();
      }
      app.quit();
    });
    return;
  }

  log.debug("Application going to quit");

  if (serviceHost.initialized) {
    const windowManager = serviceHost.getService(AppWindowManager);
    windowManager.forceWindowClosures();
  }
});
app.on("quit", () => {
  log.debug("Application quit");

  // At this stage the next lifecycle is Terminated
  serviceHost.runNextLifecycle();
});
