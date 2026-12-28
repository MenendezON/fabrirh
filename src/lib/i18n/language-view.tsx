import type { ReactNode } from "react";
import { I18nContext, useLanguageValue } from "./language-logic";
export function LanguageProvider({ children }: { children: ReactNode }) {
  const value = useLanguageValue();
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
