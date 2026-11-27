import { AppLanguage } from "~shared/store/schema";
import { en, I18nDictionary, I18nKey } from "./en";
import { zhCN } from "./zh-CN";

export type SupportedLocale = "en" | "zh-CN";
export type { I18nKey, I18nDictionary };

const dictionaries: Record<SupportedLocale, I18nDictionary> = {
  en,
  "zh-CN": zhCN,
};

export function resolveLocale(
  language: AppLanguage | undefined,
  systemLocale?: string,
): SupportedLocale {
  if (language === "zh-CN" || language === "en") {
    return language;
  }

  if (systemLocale?.toLowerCase().startsWith("zh")) {
    return "zh-CN";
  }

  return "en";
}

export function t(
  locale: SupportedLocale,
  key: I18nKey,
  params?: Record<string, string | number>,
): string {
  let text = dictionaries[locale]?.[key] ?? en[key] ?? key;

  if (params) {
    for (const [paramKey, paramValue] of Object.entries(params)) {
      text = text.replaceAll(`{${paramKey}}`, String(paramValue));
    }
  }

  return text;
}
