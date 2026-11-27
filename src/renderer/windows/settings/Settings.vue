<script setup lang="ts">
import { computed, ref } from "vue";
import KeybindInput from "../../components/KeybindInput.vue";
import YTMDSetting from "../../components/YTMDSetting.vue";
import { AppLanguage, StoreSchema, TrayIconStyle } from "~shared/store/schema";
import { AuthToken } from "~shared/integrations/companion-server/types";
import logo from "~assets/icons/ytmd.png";
import { useI18n } from "../../composables/useI18n";

const { t } = useI18n();

const languageOptions = computed(() => ({
  auto: t("settings.general.languageAuto"),
  "zh-CN": t("settings.general.languageZhCN"),
  en: t("settings.general.languageEn"),
}));

const trayIconOptions = computed(() => ({
  [TrayIconStyle.Auto]: t("settings.appearance.trayIconAuto"),
  [TrayIconStyle.White]: t("settings.appearance.trayIconWhite"),
  [TrayIconStyle.Black]: t("settings.appearance.trayIconBlack"),
}));

declare const YTMD_GIT_COMMIT_HASH: string | undefined;
declare const YTMD_GIT_BRANCH: string | undefined;

const ytmdVersion = await window.ytmd.getAppVersion();
const ytmdCommitHash = YTMD_GIT_COMMIT_HASH?.substring(0, 7);
const ytmdBranch = YTMD_GIT_BRANCH;

const processVersions = window.ytmd.processVersions;

const isDarwin = window.ytmd.isDarwin;
const isLinux = window.ytmd.isLinux;

const currentTab = ref(1);
const requiresRestart = ref(false);
const checkingForUpdate = ref(false);
const updateAvailable = ref(await window.ytmd.isAppUpdateAvailable());
const updateNotAvailable = ref(false);
const updateDownloaded = ref(await window.ytmd.isAppUpdateDownloaded());

const store = window.ytmd.store;
const memoryStore = window.ytmd.memoryStore;
const safeStorage = window.ytmd.safeStorage;

const safeStorageAvailable = ref<boolean>(
  await memoryStore.get("safeStorageAvailable"),
);

const general: StoreSchema["general"] = await store.get("general");
const appearance: StoreSchema["appearance"] = await store.get("appearance");
const playback: StoreSchema["playback"] = await store.get("playback");
const integrations: StoreSchema["integrations"] =
  await store.get("integrations");
const shortcuts: StoreSchema["shortcuts"] = await store.get("shortcuts");
const lastFM: StoreSchema["lastfm"] = await store.get("lastfm");

const language = ref<AppLanguage>(general.language ?? "auto");
const disableHardwareAcceleration = ref<boolean>(
  general.disableHardwareAcceleration,
);
const hideToTrayOnClose = ref<boolean>(general.hideToTrayOnClose);
const showNotificationOnSongChange = ref<boolean>(
  general.showNotificationOnSongChange,
);
const startOnBoot = ref<boolean>(general.startOnBoot);
const startMinimized = ref<boolean>(general.startMinimized);

const alwaysShowVolumeSlider = ref<boolean>(appearance.alwaysShowVolumeSlider);
const customCSSEnabled = ref<boolean>(appearance.customCSSEnabled);
const customCSSPath = ref<string>(appearance.customCSSPath);
const zoom = ref<number>(appearance.zoom);
const trayIconStyle = ref<number>(appearance.trayIconStyle);

const continueWhereYouLeftOff = ref<boolean>(playback.continueWhereYouLeftOff);
const continueWhereYouLeftOffPaused = ref<boolean>(
  playback.continueWhereYouLeftOffPaused,
);
const enableSpeakerFill = ref<boolean>(playback.enableSpeakerFill);
const progressInTaskbar = ref<boolean>(playback.progressInTaskbar);
const ratioVolume = ref<boolean>(playback.ratioVolume);

let lastEncryptedAuthTokens = integrations.companionServerAuthTokens;
const companionServerEnabled = ref<boolean>(
  integrations.companionServerEnabled,
);
const companionServerAuthTokens = ref<AuthToken[]>(
  safeStorageAvailable.value && integrations.companionServerAuthTokens
    ? (JSON.parse(
        await safeStorage.decryptString(integrations.companionServerAuthTokens),
      ) ?? [])
    : [],
);
const companionServerCORSWildcardEnabled = ref<boolean>(
  integrations.companionServerCORSWildcardEnabled,
);
const discordPresenceEnabled = ref<boolean>(
  integrations.discordPresenceEnabled,
);
const lastFMEnabled = ref<boolean>(integrations.lastFMEnabled);
const enhancedMediaServiceEnabled = ref<boolean>(
  integrations.enhancedMediaServiceEnabled,
);

const shortcutPlayPause = ref<string>(shortcuts.playPause);
const shortcutNext = ref<string>(shortcuts.next);
const shortcutPrevious = ref<string>(shortcuts.previous);
const shortcutThumbsUp = ref<string>(shortcuts.thumbsUp);
const shortcutThumbsDown = ref<string>(shortcuts.thumbsDown);
const shortcutVolumeUp = ref<string>(shortcuts.volumeUp);
const shortcutVolumeDown = ref<string>(shortcuts.volumeDown);
const shortcutVolumeMute = ref<string>(shortcuts.volumeMute);
const shortcutToggleShuffle = ref<string>(shortcuts.toggleShuffle);
const shortcutToggleRepeat = ref<string>(shortcuts.toggleRepeat);

const lastFMSessionKey = ref<string>(lastFM.sessionKey);
const scrobblePercent = ref<number>(lastFM.scrobblePercent);

const lastPersistedValues: Record<string, unknown> = {
  "general.language": language.value,
  "general.hideToTrayOnClose": hideToTrayOnClose.value,
  "general.showNotificationOnSongChange": showNotificationOnSongChange.value,
  "general.startOnBoot": startOnBoot.value,
  "general.startMinimized": startMinimized.value,
  "general.disableHardwareAcceleration": disableHardwareAcceleration.value,
  "appearance.alwaysShowVolumeSlider": alwaysShowVolumeSlider.value,
  "appearance.customCSSEnabled": customCSSEnabled.value,
  "appearance.zoom": zoom.value,
  "appearance.trayIconStyle": trayIconStyle.value,
  "playback.continueWhereYouLeftOff": continueWhereYouLeftOff.value,
  "playback.continueWhereYouLeftOffPaused": continueWhereYouLeftOffPaused.value,
  "playback.progressInTaskbar": progressInTaskbar.value,
  "playback.enableSpeakerFill": enableSpeakerFill.value,
  "playback.ratioVolume": ratioVolume.value,
  "integrations.companionServerEnabled": companionServerEnabled.value,
  "integrations.companionServerCORSWildcardEnabled":
    companionServerCORSWildcardEnabled.value,
  "integrations.discordPresenceEnabled": discordPresenceEnabled.value,
  "integrations.lastFMEnabled": lastFMEnabled.value,
  "lastfm.scrobblePercent": scrobblePercent.value,
  "integrations.enhancedMediaServiceEnabled": enhancedMediaServiceEnabled.value,
  "shortcuts.playPause": shortcutPlayPause.value,
  "shortcuts.next": shortcutNext.value,
  "shortcuts.previous": shortcutPrevious.value,
  "shortcuts.thumbsUp": shortcutThumbsUp.value,
  "shortcuts.thumbsDown": shortcutThumbsDown.value,
  "shortcuts.volumeUp": shortcutVolumeUp.value,
  "shortcuts.volumeDown": shortcutVolumeDown.value,
  "shortcuts.volumeMute": shortcutVolumeMute.value,
  "shortcuts.toggleShuffle": shortcutToggleShuffle.value,
  "shortcuts.toggleRepeat": shortcutToggleRepeat.value,
};

store.onDidAnyChange(async (newState) => {
  language.value = newState.general.language ?? "auto";
  disableHardwareAcceleration.value =
    newState.general.disableHardwareAcceleration;
  hideToTrayOnClose.value = newState.general.hideToTrayOnClose;
  showNotificationOnSongChange.value =
    newState.general.showNotificationOnSongChange;
  startOnBoot.value = newState.general.startOnBoot;
  startMinimized.value = newState.general.startMinimized;

  alwaysShowVolumeSlider.value = newState.appearance.alwaysShowVolumeSlider;
  customCSSEnabled.value = newState.appearance.customCSSEnabled;
  customCSSPath.value = newState.appearance.customCSSPath;
  zoom.value = newState.appearance.zoom;
  trayIconStyle.value = newState.appearance.trayIconStyle;

  continueWhereYouLeftOff.value = newState.playback.continueWhereYouLeftOff;
  continueWhereYouLeftOffPaused.value =
    newState.playback.continueWhereYouLeftOffPaused;
  enableSpeakerFill.value = newState.playback.enableSpeakerFill;
  progressInTaskbar.value = newState.playback.progressInTaskbar;
  ratioVolume.value = newState.playback.ratioVolume;

  companionServerEnabled.value = newState.integrations.companionServerEnabled;
  if (
    newState.integrations.companionServerAuthTokens !== lastEncryptedAuthTokens
  ) {
    lastEncryptedAuthTokens = newState.integrations.companionServerAuthTokens;
    companionServerAuthTokens.value =
      safeStorageAvailable.value &&
      newState.integrations.companionServerAuthTokens
        ? (JSON.parse(
            await safeStorage.decryptString(
              newState.integrations.companionServerAuthTokens,
            ),
          ) ?? [])
        : [];
  }
  companionServerCORSWildcardEnabled.value =
    newState.integrations.companionServerCORSWildcardEnabled;
  discordPresenceEnabled.value = newState.integrations.discordPresenceEnabled;
  lastFMEnabled.value = newState.integrations.lastFMEnabled;
  lastFMSessionKey.value = newState.lastfm.sessionKey;
  scrobblePercent.value = newState.lastfm.scrobblePercent;
  enhancedMediaServiceEnabled.value =
    newState.integrations.enhancedMediaServiceEnabled;

  shortcutPlayPause.value = newState.shortcuts.playPause;
  shortcutNext.value = newState.shortcuts.next;
  shortcutPrevious.value = newState.shortcuts.previous;
  shortcutThumbsUp.value = newState.shortcuts.thumbsUp;
  shortcutThumbsDown.value = newState.shortcuts.thumbsDown;
  shortcutVolumeUp.value = newState.shortcuts.volumeUp;
  shortcutVolumeDown.value = newState.shortcuts.volumeDown;
  shortcutVolumeMute.value = newState.shortcuts.volumeMute;
  shortcutToggleShuffle.value = newState.shortcuts.toggleShuffle;
  shortcutToggleRepeat.value = newState.shortcuts.toggleRepeat;

  lastPersistedValues["general.language"] = language.value;
  lastPersistedValues["general.hideToTrayOnClose"] = hideToTrayOnClose.value;
  lastPersistedValues["general.showNotificationOnSongChange"] =
    showNotificationOnSongChange.value;
  lastPersistedValues["general.startOnBoot"] = startOnBoot.value;
  lastPersistedValues["general.startMinimized"] = startMinimized.value;
  lastPersistedValues["general.disableHardwareAcceleration"] =
    disableHardwareAcceleration.value;
  lastPersistedValues["appearance.alwaysShowVolumeSlider"] =
    alwaysShowVolumeSlider.value;
  lastPersistedValues["appearance.customCSSEnabled"] = customCSSEnabled.value;
  lastPersistedValues["appearance.zoom"] = zoom.value;
  lastPersistedValues["appearance.trayIconStyle"] = trayIconStyle.value;
  lastPersistedValues["playback.continueWhereYouLeftOff"] =
    continueWhereYouLeftOff.value;
  lastPersistedValues["playback.continueWhereYouLeftOffPaused"] =
    continueWhereYouLeftOffPaused.value;
  lastPersistedValues["playback.progressInTaskbar"] = progressInTaskbar.value;
  lastPersistedValues["playback.enableSpeakerFill"] = enableSpeakerFill.value;
  lastPersistedValues["playback.ratioVolume"] = ratioVolume.value;
  lastPersistedValues["integrations.companionServerEnabled"] =
    companionServerEnabled.value;
  lastPersistedValues["integrations.companionServerCORSWildcardEnabled"] =
    companionServerCORSWildcardEnabled.value;
  lastPersistedValues["integrations.discordPresenceEnabled"] =
    discordPresenceEnabled.value;
  lastPersistedValues["integrations.lastFMEnabled"] = lastFMEnabled.value;
  lastPersistedValues["lastfm.scrobblePercent"] = scrobblePercent.value;
  lastPersistedValues["integrations.enhancedMediaServiceEnabled"] =
    enhancedMediaServiceEnabled.value;
  lastPersistedValues["shortcuts.playPause"] = shortcutPlayPause.value;
  lastPersistedValues["shortcuts.next"] = shortcutNext.value;
  lastPersistedValues["shortcuts.previous"] = shortcutPrevious.value;
  lastPersistedValues["shortcuts.thumbsUp"] = shortcutThumbsUp.value;
  lastPersistedValues["shortcuts.thumbsDown"] = shortcutThumbsDown.value;
  lastPersistedValues["shortcuts.volumeUp"] = shortcutVolumeUp.value;
  lastPersistedValues["shortcuts.volumeDown"] = shortcutVolumeDown.value;
  lastPersistedValues["shortcuts.volumeMute"] = shortcutVolumeMute.value;
  lastPersistedValues["shortcuts.toggleShuffle"] = shortcutToggleShuffle.value;
  lastPersistedValues["shortcuts.toggleRepeat"] = shortcutToggleRepeat.value;
});

const discordPresenceConnectionFailed = ref<boolean>(
  await memoryStore.get("discordPresenceConnectionFailed"),
);

const shortcutsPlayPauseRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsPlayPauseRegisterFailed"),
);
const shortcutsNextRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsNextRegisterFailed"),
);
const shortcutsPreviousRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsPreviousRegisterFailed"),
);
const shortcutsThumbsUpRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsThumbsUpRegisterFailed"),
);
const shortcutsThumbsDownRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsThumbsDownRegisterFailed"),
);
const shortcutsVolumeUpRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsVolumeUpRegisterFailed"),
);
const shortcutsVolumeDownRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsVolumeDownRegisterFailed"),
);
const shortcutsVolumeMuteRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsVolumeMuteRegisterFailed"),
);
const shortcutsToggleShuffleRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsToggleShuffleRegisterFailed"),
);
const shortcutsToggleRepeatRegisterFailed = ref<boolean>(
  await memoryStore.get("shortcutsToggleRepeatRegisterFailed"),
);

const companionServerAuthWindowEnabled = ref<boolean>(
  await memoryStore.get("companionServerAuthWindowEnabled"),
);

const autoUpdaterDisabled = ref<boolean>(
  await memoryStore.get("autoUpdaterDisabled"),
);

const lastFMAuthenticationStep = ref<number>(
  await memoryStore.get("lastFMAuthenticationStep"),
);

memoryStore.onStateChanged((newState) => {
  discordPresenceConnectionFailed.value =
    newState.discordPresenceConnectionFailed;

  shortcutsPlayPauseRegisterFailed.value =
    newState.shortcutsPlayPauseRegisterFailed;
  shortcutsNextRegisterFailed.value = newState.shortcutsNextRegisterFailed;
  shortcutsPreviousRegisterFailed.value =
    newState.shortcutsPreviousRegisterFailed;
  shortcutsThumbsUpRegisterFailed.value =
    newState.shortcutsThumbsUpRegisterFailed;
  shortcutsThumbsDownRegisterFailed.value =
    newState.shortcutsThumbsDownRegisterFailed;
  shortcutsVolumeUpRegisterFailed.value =
    newState.shortcutsVolumeUpRegisterFailed;
  shortcutsVolumeDownRegisterFailed.value =
    newState.shortcutsVolumeDownRegisterFailed;
  shortcutsVolumeMuteRegisterFailed.value =
    newState.shortcutsVolumeMuteRegisterFailed;
  shortcutsToggleShuffleRegisterFailed.value =
    newState.shortcutsToggleShuffleRegisterFailed;
  shortcutsToggleRepeatRegisterFailed.value =
    newState.shortcutsToggleRepeatRegisterFailed;

  companionServerAuthWindowEnabled.value =
    newState.companionServerAuthWindowEnabled;

  safeStorageAvailable.value = newState.safeStorageAvailable;

  autoUpdaterDisabled.value = newState.autoUpdaterDisabled;
  checkingForUpdate.value = newState.autoUpdaterChecking;
  updateAvailable.value = newState.autoUpdaterAvailable;
  updateNotAvailable.value = newState.autoUpdaterNotAvailable;
  updateDownloaded.value = newState.autoUpdaterDownloaded;

  lastFMAuthenticationStep.value = newState.lastFMAuthenticationStep;
});

async function memorySettingsChanged() {
  memoryStore.set(
    "companionServerAuthWindowEnabled",
    companionServerAuthWindowEnabled.value,
  );
}

function setIfChanged(key: string, value: unknown) {
  if (lastPersistedValues[key] !== value) {
    lastPersistedValues[key] = value;
    store.set(key, value);
  }
}

async function settingsChanged() {
  setIfChanged("general.language", language.value);
  setIfChanged("general.hideToTrayOnClose", hideToTrayOnClose.value);
  setIfChanged(
    "general.showNotificationOnSongChange",
    showNotificationOnSongChange.value,
  );
  setIfChanged("general.startOnBoot", startOnBoot.value);
  setIfChanged("general.startMinimized", startMinimized.value);
  setIfChanged(
    "general.disableHardwareAcceleration",
    disableHardwareAcceleration.value,
  );

  setIfChanged(
    "appearance.alwaysShowVolumeSlider",
    alwaysShowVolumeSlider.value,
  );
  setIfChanged("appearance.customCSSEnabled", customCSSEnabled.value);
  setIfChanged("appearance.zoom", zoom.value);
  setIfChanged("appearance.trayIconStyle", trayIconStyle.value);

  setIfChanged(
    "playback.continueWhereYouLeftOff",
    continueWhereYouLeftOff.value,
  );
  setIfChanged(
    "playback.continueWhereYouLeftOffPaused",
    continueWhereYouLeftOffPaused.value,
  );
  setIfChanged("playback.progressInTaskbar", progressInTaskbar.value);
  setIfChanged("playback.enableSpeakerFill", enableSpeakerFill.value);
  setIfChanged("playback.ratioVolume", ratioVolume.value);

  setIfChanged(
    "integrations.companionServerEnabled",
    companionServerEnabled.value,
  );
  setIfChanged(
    "integrations.companionServerCORSWildcardEnabled",
    companionServerCORSWildcardEnabled.value,
  );
  setIfChanged(
    "integrations.discordPresenceEnabled",
    discordPresenceEnabled.value,
  );
  setIfChanged("integrations.lastFMEnabled", lastFMEnabled.value);
  setIfChanged("lastfm.scrobblePercent", scrobblePercent.value);
  setIfChanged(
    "integrations.enhancedMediaServiceEnabled",
    enhancedMediaServiceEnabled.value,
  );

  setIfChanged("shortcuts.playPause", shortcutPlayPause.value);
  setIfChanged("shortcuts.next", shortcutNext.value);
  setIfChanged("shortcuts.previous", shortcutPrevious.value);
  setIfChanged("shortcuts.thumbsUp", shortcutThumbsUp.value);
  setIfChanged("shortcuts.thumbsDown", shortcutThumbsDown.value);
  setIfChanged("shortcuts.volumeUp", shortcutVolumeUp.value);
  setIfChanged("shortcuts.volumeDown", shortcutVolumeDown.value);
  setIfChanged("shortcuts.volumeMute", shortcutVolumeMute.value);
  setIfChanged("shortcuts.toggleShuffle", shortcutToggleShuffle.value);
  setIfChanged("shortcuts.toggleRepeat", shortcutToggleRepeat.value);
}

async function settingChangedRequiresRestart() {
  requiresRestart.value = true;
  settingsChanged();
}

async function settingChangedFile(event: Event) {
  const target = event.target as HTMLInputElement;

  const setting = target.dataset.setting;
  if (!setting) {
    throw new Error("No setting specified in File Input");
  }

  store.set(
    setting,
    target.files.length > 0
      ? window.ytmd.getTrueFilePath(target.files[0])
      : null,
  );

  target.value = null;
}

async function restartDiscordPresence() {
  discordPresenceEnabled.value = false;
  await settingsChanged();
  discordPresenceEnabled.value = true;
  await settingsChanged();
}

async function deleteCompanionAuthToken(appId: string) {
  const index = companionServerAuthTokens.value.findIndex(
    (token) => token.appId === appId,
  );
  if (index > -1) {
    companionServerAuthTokens.value.splice(index, 1);
  }

  if (safeStorageAvailable.value)
    store.set(
      "integrations.companionServerAuthTokens",
      await safeStorage.encryptString(
        JSON.stringify(companionServerAuthTokens.value),
      ),
    );
}

function removeCustomCSSPath() {
  store.set("appearance.customCSSPath", null);
}

function changeTab(newTab: number) {
  currentTab.value = newTab;
}

function restartApplication() {
  window.ytmd.restartApplication();
}

function restartApplicationForUpdate() {
  window.ytmd.restartApplicationForUpdate();
}

function checkForUpdates() {
  window.ytmd.checkForUpdates();
  checkingForUpdate.value = true;
}

async function logoutLastFM() {
  store.set("lastfm.sessionKey", null);
  lastFMEnabled.value = false;
  lastFMSessionKey.value = null;
  await settingsChanged();
}

function stepLastFMAuth() {
  window.ytmd.lastFMStepAuthenticate();
}
</script>

<template>
  <div class="settings-container">
    <div class="content-container">
      <ul class="sidebar">
        <li :class="{ active: currentTab === 1 }" @click="changeTab(1)">
          <span class="material-symbols-outlined">settings_applications</span
          >{{ t("settings.tabs.general") }}
        </li>
        <li :class="{ active: currentTab === 2 }" @click="changeTab(2)">
          <span class="material-symbols-outlined">brush</span
          >{{ t("settings.tabs.appearance") }}
        </li>
        <li :class="{ active: currentTab === 3 }" @click="changeTab(3)">
          <span class="material-symbols-outlined">music_note</span
          >{{ t("settings.tabs.playback") }}
        </li>
        <li :class="{ active: currentTab === 4 }" @click="changeTab(4)">
          <span class="material-symbols-outlined">wifi_tethering</span
          >{{ t("settings.tabs.integrations") }}
        </li>
        <li :class="{ active: currentTab === 5 }" @click="changeTab(5)">
          <span class="material-symbols-outlined">keyboard</span
          >{{ t("settings.tabs.shortcuts") }}
        </li>
        <span class="push" />
        <li :class="{ active: currentTab === 99 }" @click="changeTab(99)">
          <span class="material-symbols-outlined">info</span
          >{{ t("settings.tabs.about") }}
        </li>
      </ul>
      <div class="content">
        <div v-if="requiresRestart" class="restart-banner">
          <p class="message">
            <span class="material-symbols-outlined">autorenew</span>
            {{ t("settings.restartBanner.message") }}
          </p>
          <button class="restart-button" @click="restartApplication">
            {{ t("settings.restartBanner.button") }}
          </button>
        </div>
        <div v-if="currentTab === 1" class="general-tab">
          <YTMDSetting
            v-model="language"
            :options-map="languageOptions"
            type="select"
            :name="t('settings.general.language')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-if="!isDarwin"
            v-model="hideToTrayOnClose"
            type="checkbox"
            :name="t('settings.general.hideToTrayOnClose')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-model="showNotificationOnSongChange"
            type="checkbox"
            :name="t('settings.general.showNotificationOnSongChange')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-model="startOnBoot"
            type="checkbox"
            :name="t('settings.general.startOnBoot')"
            @change="settingsChanged"
          />
          <!--<div class="setting">
            <p>Start minimized</p>
            <input v-model="startMinimized" @change="settingsChanged" class="toggle" type="checkbox" />
          </div>-->
          <YTMDSetting
            v-model="disableHardwareAcceleration"
            type="checkbox"
            restart-required
            :name="t('settings.general.disableHardwareAcceleration')"
            @change="settingChangedRequiresRestart"
          />
        </div>

        <div v-if="currentTab === 2" class="appearance-tab">
          <YTMDSetting
            v-model="alwaysShowVolumeSlider"
            type="checkbox"
            :name="t('settings.appearance.alwaysShowVolumeSlider')"
            :description="t('settings.appearance.alwaysShowVolumeSliderDesc')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-model="customCSSEnabled"
            type="checkbox"
            :name="t('settings.appearance.customCSS')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-if="customCSSEnabled"
            v-model="customCSSPath"
            type="file"
            indented
            bind-setting="appearance.customCSSPath"
            :name="t('settings.appearance.customCSSPath')"
            @file-change="settingChangedFile"
            @clear="removeCustomCSSPath"
          />
          <YTMDSetting
            v-model="zoom"
            type="range"
            max="300"
            min="30"
            step="10"
            :name="t('settings.appearance.zoom')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-if="isLinux"
            v-model="trayIconStyle"
            :options-map="trayIconOptions"
            type="select"
            :name="t('settings.appearance.trayIconStyle')"
            @change="settingsChanged"
          />
        </div>

        <div v-if="currentTab === 3" class="playback-tab">
          <YTMDSetting
            v-model="continueWhereYouLeftOff"
            :name="t('settings.playback.continueWhereYouLeftOff')"
            :description="t('settings.playback.continueWhereYouLeftOffDesc')"
            type="checkbox"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-if="continueWhereYouLeftOff"
            v-model="continueWhereYouLeftOffPaused"
            type="checkbox"
            indented
            :name="t('settings.playback.pauseOnLaunch')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-model="progressInTaskbar"
            type="checkbox"
            :name="t('settings.playback.progressInTaskbar')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-model="enableSpeakerFill"
            type="checkbox"
            restart-required
            :name="t('settings.playback.enableSpeakerFill')"
            @change="settingChangedRequiresRestart"
          />
          <YTMDSetting
            v-model="ratioVolume"
            type="checkbox"
            :name="t('settings.playback.ratioVolume')"
            @change="settingsChanged"
          />
        </div>

        <div v-if="currentTab === 4" class="integrations-tab">
          <YTMDSetting
            v-model="companionServerEnabled"
            type="checkbox"
            :name="t('settings.integrations.companionServer')"
            :disabled="!safeStorageAvailable"
            :disabled-message="
              t('settings.integrations.safeStorageUnavailable')
            "
            @change="settingsChanged"
          />
          <YTMDSetting
            v-if="companionServerEnabled && safeStorageAvailable"
            v-model="companionServerCORSWildcardEnabled"
            type="checkbox"
            indented
            :name="t('settings.integrations.allowBrowserComm')"
            :description="t('settings.integrations.allowBrowserCommDesc')"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-if="companionServerEnabled && safeStorageAvailable"
            v-model="companionServerAuthWindowEnabled"
            type="checkbox"
            indented
            :name="t('settings.integrations.enableCompanionAuth')"
            :description="t('settings.integrations.enableCompanionAuthDesc')"
            @change="memorySettingsChanged"
          />
          <YTMDSetting
            v-if="companionServerEnabled && safeStorageAvailable"
            type="custom"
            flex-column
            indented
            :name="t('settings.integrations.authorizedCompanions')"
            :description="t('settings.integrations.authorizedCompanionsDesc')"
            @change="settingsChanged"
          >
            <table class="authorized-companions-table">
              <thead>
                <tr>
                  <th class="companion">
                    {{ t("settings.integrations.companionCol") }}
                  </th>
                  <th class="version">
                    {{ t("settings.integrations.versionCol") }}
                  </th>
                  <th class="controls" />
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="authToken in companionServerAuthTokens"
                  :key="authToken.appId"
                >
                  <td class="companion">
                    <span class="name">{{ authToken.appName }}</span
                    ><br />
                    <span class="id">{{ authToken.appId }}</span>
                  </td>
                  <td class="version">
                    {{ authToken.appVersion }}
                  </td>
                  <td class="controls">
                    <button @click="deleteCompanionAuthToken(authToken.appId)">
                      <span class="material-symbols-outlined">delete</span>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
            <div
              v-if="companionServerAuthTokens.length === 0"
              class="no-authorized-companions"
            >
              <p>{{ t("settings.integrations.noAuthorizedCompanions") }}</p>
            </div>
          </YTMDSetting>
          <YTMDSetting
            v-model="discordPresenceEnabled"
            type="checkbox"
            :name="t('settings.integrations.discordPresence')"
            @change="settingsChanged"
          />
          <div
            v-if="discordPresenceEnabled && discordPresenceConnectionFailed"
            class="setting indented"
          >
            <p class="discord-failure">
              {{ t("settings.integrations.discordFailed") }}
            </p>
            <button @click="restartDiscordPresence">
              {{ t("common.retry") }}
            </button>
          </div>
          <YTMDSetting
            v-model="lastFMEnabled"
            type="checkbox"
            :name="t('settings.integrations.lastFM')"
            :disabled="!safeStorageAvailable"
            :disabled-message="
              t('settings.integrations.safeStorageUnavailable')
            "
            @change="settingsChanged"
          />
          <div v-if="lastFMEnabled" class="setting indented">
            <div class="name-with-description">
              <p class="description">
                {{ t("settings.integrations.lastFMAuthenticated") }}
                <span v-if="lastFMSessionKey" style="color: #4caf50">{{
                  t("common.yes")
                }}</span>
                <span v-else style="color: #ff1100">{{ t("common.no") }}</span>
              </p>
            </div>
            <button v-if="lastFMSessionKey" @click="logoutLastFM">
              {{ t("settings.integrations.lastFMLogout") }}
            </button>
          </div>
          <div
            v-if="lastFMEnabled && lastFMAuthenticationStep === 0"
            class="setting indented"
          >
            <p>
              {{ t("settings.integrations.lastFMAuthStep0") }}
            </p>
            <button @click="stepLastFMAuth">
              {{ t("settings.integrations.lastFMAuthStep0Btn") }}
            </button>
          </div>
          <div
            v-if="lastFMEnabled && lastFMAuthenticationStep === 1"
            class="setting indented"
          >
            <p>
              {{ t("settings.integrations.lastFMAuthStep1") }}
            </p>
            <button @click="stepLastFMAuth">
              {{ t("settings.integrations.lastFMAuthStep1Btn") }}
            </button>
          </div>
          <YTMDSetting
            v-if="lastFMEnabled"
            v-model="scrobblePercent"
            class="settings indented"
            type="range"
            :name="t('settings.integrations.scrobblePercent')"
            :description="t('settings.integrations.scrobblePercentDesc')"
            min="50"
            max="95"
            step="5"
            @change="settingsChanged"
          />
          <YTMDSetting
            v-model="enhancedMediaServiceEnabled"
            type="checkbox"
            restart-required
            :name="t('settings.integrations.enhancedMediaService')"
            :description="t('settings.integrations.enhancedMediaServiceDesc')"
            :disabled="isDarwin"
            :disabled-message="t('settings.integrations.platformUnavailable')"
            beta
            @change="settingChangedRequiresRestart"
          />
        </div>

        <div v-if="currentTab === 5" class="shortcuts-tab">
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.playPause")
              }}<span
                v-if="shortcutsPlayPauseRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutPlayPause"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.next")
              }}<span
                v-if="shortcutsNextRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput v-model="shortcutNext" @change="settingsChanged" />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.previous")
              }}<span
                v-if="shortcutsPreviousRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutPrevious"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.thumbsUp")
              }}<span
                v-if="shortcutsThumbsUpRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutThumbsUp"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.thumbsDown")
              }}<span
                v-if="shortcutsThumbsDownRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutThumbsDown"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.volumeUp")
              }}<span
                v-if="shortcutsVolumeUpRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutVolumeUp"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.volumeDown")
              }}<span
                v-if="shortcutsVolumeDownRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutVolumeDown"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.volumeMute")
              }}<span
                v-if="shortcutsVolumeMuteRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutVolumeMute"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.toggleShuffle")
              }}<span
                v-if="shortcutsToggleShuffleRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutToggleShuffle"
              @change="settingsChanged"
            />
          </div>
          <div class="setting">
            <p class="shortcut-title">
              {{ t("settings.shortcuts.toggleRepeat")
              }}<span
                v-if="shortcutsToggleRepeatRegisterFailed"
                class="material-symbols-outlined register-error"
                :title="t('settings.shortcuts.registerErrorTooltip')"
                >error</span
              >
            </p>
            <KeybindInput
              v-model="shortcutToggleRepeat"
              @change="settingsChanged"
            />
          </div>
        </div>

        <div v-if="currentTab === 99" class="about-tab">
          <img class="icon" :src="logo" />
          <h2 class="app-name">YTMDesktop</h2>
          <p class="made-by">
            {{ t("settings.about.madeBy") }}
          </p>
          <template v-if="!autoUpdaterDisabled">
            <button
              v-if="!updateDownloaded"
              :disabled="
                !(!checkingForUpdate && !updateAvailable && !updateDownloaded)
              "
              class="update-check-button"
              @click="checkForUpdates"
            >
              <span class="material-symbols-outlined">update</span
              >{{ t("settings.about.checkForUpdates") }}
            </button>
            <button
              v-if="updateDownloaded"
              class="update-button"
              @click="restartApplicationForUpdate"
            >
              <span class="material-symbols-outlined">upgrade</span
              >{{ t("settings.about.restartToUpdate") }}
            </button>
            <p
              v-if="checkingForUpdate && !updateAvailable && !updateDownloaded"
              class="updating"
            >
              <span class="material-symbols-outlined">progress_activity</span
              >{{ t("settings.about.checkingForUpdates") }}
            </p>
            <p v-if="updateAvailable && !updateDownloaded" class="updating">
              <span class="material-symbols-outlined">progress_activity</span
              >{{ t("settings.about.downloadingUpdate") }}
            </p>
            <p v-if="updateNotAvailable" class="no-update">
              {{ t("settings.about.updateNotAvailable") }}
            </p>
          </template>
          <template v-if="autoUpdaterDisabled">
            <button disabled class="update-check-button">
              <span class="material-symbols-outlined">update</span
              >{{ t("settings.about.checkForUpdates") }}
            </button>
            <p class="no-auto-updater">
              {{ t("settings.about.autoUpdaterDisabled") }}
            </p>
            <p class="no-auto-updater">
              {{ t("settings.about.autoUpdaterUnsupported") }}
            </p>
          </template>
          <span class="version-info">
            <p>{{ t("settings.about.version", { value: ytmdVersion }) }}</p>
            <p>
              {{
                t("settings.about.branch", {
                  value: ytmdBranch ?? t("common.none"),
                })
              }}
            </p>
            <p>
              {{
                t("settings.about.commit", {
                  value: ytmdCommitHash ?? t("common.none"),
                })
              }}
            </p>
            <div class="divider"></div>
            <p>
              {{
                t("settings.about.electron", {
                  value: processVersions.electron,
                })
              }}
            </p>
            <p>
              {{
                t("settings.about.chrome", { value: processVersions.chrome })
              }}
            </p>
          </span>
          <div class="links">
            <a
              href="https://github.com/ytmdesktop/ytmdesktop"
              target="_blank"
              >{{ t("settings.about.github") }}</a
            >
            <a href="https://ytmdesktop.github.io/" target="_blank">{{
              t("settings.about.website")
            }}</a>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-container {
  user-select: none;
}

.content-container {
  display: flex;
  height: 100%;
}

.content {
  overflow: auto;
  flex-grow: 1;
  padding: 4px 16px;
}

.content::-webkit-scrollbar {
  width: 12px;
}

.content::-webkit-scrollbar-track {
  background: #212121;
}

.content::-webkit-scrollbar-thumb {
  background-color: #414141;
}

.sidebar {
  width: 25%;
  min-width: 25%;
  list-style-type: none;
  margin: unset;
  padding: unset;
  height: 100%;
  border-right: 1px solid #212121;
  display: flex;
  flex-direction: column;
}

.sidebar li {
  display: flex;
  align-items: center;
  padding: 16px;
  cursor: pointer;
  color: #bbbbbb;
}

.sidebar li .material-symbols-outlined {
  font-size: 28px;
  font-variation-settings:
    "FILL" 0,
    "wght" 100,
    "GRAD" 0,
    "opsz" 28;
}

.sidebar li:hover {
  background-color: #111111;
}

.sidebar li.active {
  background-color: #212121;
  color: #eeeeee;
}

.sidebar li .material-symbols-outlined {
  margin-right: 8px;
}

.sidebar .push {
  flex-grow: 1;
}

.setting {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.setting.indented {
  margin-left: 12px;
  padding-left: 12px;
  border-left: 1px solid #212121;
}

.name-with-description .name {
  margin-bottom: unset;
}

.name-with-description .description {
  margin-top: 4px;
  color: #969696;
}

.about-tab {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  height: 100%;
}

.icon {
  width: 128px;
  height: 128px;
  margin-bottom: 16px;
}

.app-name {
  margin: 0;
}

.version-info p {
  margin: 4px 0;
  color: #bbbbbb;
}

.version-info .divider {
  background-color: #414141;
  height: 1px;
  margin: 8px 0;
}

.made-by {
  margin: 16px 0;
}

.links {
  margin-top: 32px;
  width: 100%;
  display: flex;
  justify-content: space-evenly;
}

.links a {
  color: #bbbbbb;
}

.restart-banner {
  background-color: #f44336;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.restart-banner .message {
  display: flex;
  align-items: center;
}

.restart-banner .message .material-symbols-outlined {
  margin: 0 8px;
}

.restart-banner .restart-button {
  margin: 0 8px;
  background-color: transparent;
  border: 1px solid #ffffff;
  border-radius: 4px;
  padding: 8px 16px;
  cursor: pointer;
}

.update-check-button {
  display: flex;
  align-items: center;
  background-color: transparent;
  border: 1px solid #ffffff;
  border-radius: 4px;
  padding: 4px 8px;
  margin-bottom: 8px;
  cursor: pointer;
}

.update-check-button:disabled {
  border: 1px solid #888888;
  cursor: not-allowed;
}

.updating,
.no-update {
  display: flex;
  align-items: center;
  color: #888888;
  margin: 0 0 8px 0;
}

.no-auto-updater {
  display: flex;
  align-items: center;
  color: #888888;
  margin: 0 0 8px 0;
}

.updating .material-symbols-outlined {
  animation: rotation 1s infinite linear;
}

@keyframes rotation {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(359deg);
  }
}

.update-button {
  display: flex;
  align-items: center;
  background-color: #f44336;
  border: none;
  border-radius: 4px;
  padding: 4px 8px;
  margin-bottom: 8px;
  cursor: pointer;
}

.update-check-button .material-symbols-outlined,
.updating .material-symbols-outlined,
.update-button .material-symbols-outlined {
  margin-right: 4px;
}

.version-info {
  user-select: text;
}

.setting.disabled {
  color: #c6c6c6;
}

.authorized-companions-table {
  width: 100%;
  table-layout: fixed;
}

.authorized-companions-table tr .companion {
  width: 70%;
  word-wrap: break-word;
}

.authorized-companions-table tr .companion .id {
  color: #969696;
  font-size: 14px;
}

.authorized-companions-table tbody tr .version {
  word-wrap: break-word;
}

.authorized-companions-table tr th,
.authorized-companions-table tr td {
  padding: 4px;
}

.authorized-companions-table th {
  text-align: left;
}

.authorized-companions-table thead tr th {
  border-bottom: 1px solid #212121;
}
.authorized-companions-table thead tr .controls {
  width: 48px;
}

.authorized-companions-table tbody button {
  border-radius: 4px;
  padding: 4px;
  display: flex;
  align-items: center;
  background-color: #212121;
  cursor: pointer;
  border: none;
}

.no-authorized-companions {
  color: #bbbbbb;
  padding: 4px;
}

.discord-failure {
  margin: 0;
  color: #969696;
}

button {
  margin: 3px 3px 3px 4px;
  border-radius: 4px;
  padding: 8px;
  display: flex;
  align-items: center;
  background-color: #212121;
  cursor: pointer;
  border: none;
}

.shortcuts-tab .shortcut-title {
  display: flex;
  justify-content: center;
  align-items: center;
}

.shortcuts-tab .shortcut-title .register-error {
  margin-left: 4px;
  color: #f44336;
}
</style>
