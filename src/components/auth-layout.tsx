import type { ReactNode } from "react";

import { BrandName } from "@/components/brand";
import { LegalFooter } from "@/components/legal-layout";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useI18n } from "@/lib/i18n";

const SITES = ["Sébikotane", "Sindia", "Dakar"];

export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden flex-col justify-between bg-forge p-12 text-sidebar-foreground lg:flex">
        <BrandName inverted />
        <div className="max-w-md">
          <p className="eyebrow text-sidebar-muted">{t("auth.side.eyebrow")}</p>
          <h1 className="mt-4 text-4xl font-extrabold leading-[1.05]">{t("auth.side.title")}</h1>
          <p className="mt-5 text-sidebar-muted">{t("auth.side.body")}</p>
        </div>
        <ul className="flex flex-wrap gap-2">
          {SITES.map((site) => (
            <li
              key={site}
              className="eyebrow rounded-sm border border-sidebar-border px-3 py-1.5 text-sidebar-foreground"
            >
              {site}
            </li>
          ))}
        </ul>
      </aside>
      <div className="flex min-h-screen flex-col">
        <div className="flex justify-end px-5 pt-5">
          <LanguageSwitcher />
        </div>
        <main id="contenu" className="flex flex-1 items-center justify-center px-5 py-12">
          <div className="w-full max-w-sm">
            <div className="mb-10 lg:hidden">
              <BrandName />
            </div>
            {children}
          </div>
        </main>
        <LegalFooter />
      </div>
    </div>
  );
}
