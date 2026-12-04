import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";

// English is the only shipped language. Arabic is planned, not started. To add
// a language: add its JSON file here, list it in `resources`, add a language
// picker back to Settings, and add it to REQUIRED_COMPLETE in
// scripts/check-i18n.mjs so it must match en.json key for key.
//
// A language saved by an older build (Chinese, Spanish, Korean) is ignored:
// the app always starts in English.
export const i18nReady = (async () => {
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: en } },
    lng: "en",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });
})();

export default i18n;
