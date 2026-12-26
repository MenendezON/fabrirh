export {
  type Lang,
  type MessageKey,
  LANGS,
  isLang,
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  translate,
  getLang,
  tr,
  plural,
  trn,
  readStoredLang,
  useI18n,
  labelMap,
  trText,
  translated,
} from "./language-logic";
export * from "./language-view";
