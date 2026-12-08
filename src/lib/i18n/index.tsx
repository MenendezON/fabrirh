import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { en } from "./en";
import { fr, type MessageKey } from "./fr";

export type Lang = "fr" | "en";
export type { MessageKey };

/** Français par défaut ; l'anglais s'active par le sélecteur de langue. */
export const DEFAULT_LANG: Lang = "fr";
export const LANGS: readonly Lang[] = ["fr", "en"];
export const LANG_STORAGE_KEY = "fabrirh.lang";

const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { fr, en };

export const isLang = (v: unknown): v is Lang => v === "fr" || v === "en";

type Params = Record<string, string | number>;

/** Traduit une clé ; remplace `{nom}` par la valeur fournie. Une clé inconnue renvoie la clé elle-même. */
export function translate(lang: Lang, key: MessageKey, params?: Params): string {
  const text = DICTIONARIES[lang][key] ?? DICTIONARIES[DEFAULT_LANG][key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}

/** Langue courante, pour les textes produits hors composant (messages d'erreur, libellés, notifications). */
let currentLang: Lang = DEFAULT_LANG;
export const getLang = () => currentLang;
/** Traduction hors composant : suit la langue choisie. Dans un composant, préférez `useI18n().t`. */
export const tr = (key: MessageKey, params?: Params) => translate(currentLang, key, params);

/** Pluriel : lit `clé` pour 0 ou 1 (français) / 1 (anglais) et `clé.other` sinon ; `{n}` reçoit le nombre. */
export function plural(lang: Lang, key: string, n: number, params?: Params): string {
  const one = lang === "fr" ? Math.abs(n) < 2 : n === 1;
  const k = (one ? key : `${key}.other`) as MessageKey;
  return translate(lang, k, { n, ...params });
}
export const trn = (key: string, n: number, params?: Params) => plural(currentLang, key, n, params);

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, params?: Params) => string;
  tn: (key: string, n: number, params?: Params) => string;
};

const I18nContext = createContext<I18n>({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: (key, params) => translate(DEFAULT_LANG, key, params),
  tn: (key, n, params) => plural(DEFAULT_LANG, key, n, params),
});

export function readStoredLang(): Lang | null {
  try {
    const v = window.localStorage.getItem(LANG_STORAGE_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null; // stockage indisponible : langue par défaut
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  // Le serveur et le premier rendu sont toujours en français (pas d'écart à l'hydratation) ;
  // le choix mémorisé du navigateur est appliqué juste après.
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);

  useEffect(() => {
    const stored = readStoredLang();
    if (stored) setLangState(stored);
  }, []);

  useEffect(() => {
    currentLang = lang;
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // stockage indisponible : le choix ne sera pas mémorisé
    }
  }, []);

  currentLang = lang;
  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: (key, params) => translate(lang, key, params),
      tn: (key, n, params) => plural(lang, key, n, params),
    }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);

/** Table de libellés qui suit la langue : `LABELS[clé]` lit `prefix.clé` au moment de l'accès. */
export function labelMap<K extends string>(prefix: string, keys: readonly K[]): Record<K, string> {
  const map = {} as Record<K, string>;
  for (const k of keys) {
    Object.defineProperty(map, k, {
      enumerable: true,
      get: () => tr(`${prefix}.${k}` as MessageKey),
    });
  }
  return map;
}

let reverseEn: Map<string, string> | null = null;

/** Messages composés (avec un nombre ou un libellé) : on les retrouve par leur forme française. */
const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^(.+) : (\d+) caractères au plus\.$/, (m) => `${trText(m[1])}: ${m[2]} characters at most.`],
  [/^(.+) : date non valide\.$/, (m) => `${trText(m[1])}: invalid date.`],
  [
    /^(.+) : numéro non valide \(8 à 15 chiffres, par exemple (.+)\)\.$/,
    (m) => `${trText(m[1])}: invalid number (8 to 15 digits, e.g. ${m[2]}).`,
  ],
  [/^Au moins (\d+) caractères\.$/, (m) => `At least ${m[1]} characters.`],
  [/^(\d+) caractères au plus\.$/, (m) => `${m[1]} characters at most.`],
  [/^La valeur doit être d'au moins (.+)\.$/, (m) => `The value must be at least ${m[1]}.`],
  [/^La valeur ne doit pas dépasser (.+)\.$/, (m) => `The value must not exceed ${m[1]}.`],
  [
    /^Durée maximale dépassée : (\d+) mois au plus\.$/,
    (m) => `Maximum duration exceeded: ${m[1]} months at most.`,
  ],
  [
    /^La nouvelle affectation doit commencer après le (.+)\.$/,
    (m) => `The new assignment must start after ${m[1]}.`,
  ],
];

/**
 * Traduit un texte français déjà composé (message de validation, libellé venu d'un schéma) :
 * en anglais, on retrouve la clé par son texte français ; sinon le texte est rendu tel quel.
 */
export function trText(text: string | undefined): string {
  if (!text || currentLang === "fr") return text ?? "";
  if (!reverseEn) {
    reverseEn = new Map();
    for (const k of Object.keys(fr) as MessageKey[]) {
      if (!reverseEn.has(fr[k])) reverseEn.set(fr[k], en[k]);
    }
  }
  const direct = reverseEn.get(text);
  if (direct) return direct;
  for (const [re, build] of PATTERNS) {
    const m = text.match(re);
    if (m) return build(m);
  }
  return text;
}

/** Table de libellés français dont chaque valeur est traduite à la lecture (voir `trText`). */
export function translated<T extends Record<string, string>>(table: T): T {
  const out = {} as Record<string, string>;
  for (const k of Object.keys(table)) {
    Object.defineProperty(out, k, { enumerable: true, get: () => trText(table[k]) });
  }
  return out as T;
}
