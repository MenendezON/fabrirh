import { cn } from "@/lib/utils";
import { LANGS, useI18n } from "@/lib/i18n";

/** Bascule français / anglais. `inverted` : sur fond sombre (menu latéral). */
export function LanguageSwitcher({
  inverted = false,
  className,
}: {
  inverted?: boolean;
  className?: string;
}) {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t("lang.label")}
      className={cn(
        "inline-flex overflow-hidden rounded-md border text-xs font-medium",
        inverted ? "border-sidebar-border" : "border-input",
        className,
      )}
    >
      {LANGS.map((code) => {
        const active = code === lang;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={active}
            title={t(code === "fr" ? "lang.fr" : "lang.en")}
            onClick={() => setLang(code)}
            className={cn(
              "px-2.5 py-1 uppercase transition-colors",
              active
                ? inverted
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "bg-primary text-primary-foreground"
                : inverted
                  ? "text-sidebar-muted hover:bg-sidebar-accent/60"
                  : "text-muted-foreground hover:bg-accent",
            )}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}
