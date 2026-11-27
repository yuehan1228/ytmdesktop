import { computed, ref } from "vue";
import { I18nKey, resolveLocale, t as translate } from "~shared/i18n";
import { AppLanguage } from "~shared/store/schema";

const language = ref<AppLanguage>("auto");
const systemLocale = ref<string>(navigator.language || "en");

let initialized = false;

function initI18n() {
  if (initialized) return;
  initialized = true;

  const i18nApi = window.ytmd?.i18n;
  if (!i18nApi) return;

  i18nApi
    .getLocaleInfo()
    .then((info) => {
      if (info?.language) language.value = info.language;
      if (info?.systemLocale) systemLocale.value = info.systemLocale;
    })
    .catch(() => {
      /* fallback to defaults */
    });

  i18nApi.onLanguageChanged((newLanguage) => {
    language.value = newLanguage;
  });
}

export function useI18n() {
  initI18n();

  const locale = computed(() =>
    resolveLocale(language.value, systemLocale.value),
  );

  function t(key: I18nKey, params?: Record<string, string | number>): string {
    return translate(locale.value, key, params);
  }

  return {
    language,
    locale,
    t,
  };
}
