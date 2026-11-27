import { ipcRenderer } from "electron";
import { AppLanguage, StoreSchema } from "~shared/store/schema";

export function createI18nBridge() {
  return {
    getLocaleInfo: async (): Promise<{
      language: AppLanguage;
      systemLocale: string;
    }> => await ipcRenderer.invoke("i18n:getLocaleInfo"),
    onLanguageChanged: (callback: (language: AppLanguage) => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        newState: StoreSchema,
      ) => {
        if (newState?.general?.language) {
          callback(newState.general.language);
        }
      };
      ipcRenderer.on("configStore:stateChanged", listener);
      return () => {
        ipcRenderer.off("configStore:stateChanged", listener);
      };
    },
  };
}
