import { useEffect, useState, type ReactNode } from "react";

import { installGlobalErrorLogging } from "@/lib/log";
import { Link } from "@tanstack/react-router";
import {
  UserPlus,
  CalendarClock,
  FileCode,
  FileSearch,
  ShieldCheck,
  BookOpen,
  FileCheck,
  FileText,
  KeyRound,
  ChartColumn,
  ClipboardCheck,
  History,
  Hourglass,
  Home,
  Loader2,
  LogOut,
  Menu,
  Network,
  SlidersHorizontal,
  TriangleAlert,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

import { BrandName } from "@/components/brand";
import { PermissionDenied } from "@/components/states";
import { NotificationBell } from "@/components/notification-bell";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useSignOut } from "@/lib/auth-context";
import { usePermissions, type Action, type Resource } from "@/lib/permissions";
import { useCurrentUser, type AppRole } from "@/lib/roles";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/language-switcher";

type NavItem = {
  to:
    | "/accueil"
    | "/mon-profil"
    | "/demandes-coordonnees"
    | "/demandes-acces"
    | "/demandes-attestations"
    | "/tableau-de-bord"
    | "/permissions"
    | "/acces-documents"
    | "/employes"
    | "/organigramme"
    | "/contrats/echeances"
    | "/contrats/retraites"
    | "/contrats/a-regulariser"
    | "/parametres"
    | "/utilisateurs"
    | "/journal"
    | "/aide"
    | "/api-cles"
    | "/api-docs"
    | "/documentation";
  labelKey: MessageKey;
  group: NavGroup;
  icon: LucideIcon;
  roles?: AppRole[];
  /** Visible seulement si le compte est rattaché à une fiche employé. */
  selfService?: boolean;
  /** Visible seulement si la base accorde cette permission sur d'autres personnes que soi (le libre-service passe par « Mon profil »). */
  permission?: [Resource, Action];
};

type NavGroup = "general" | "people" | "contracts" | "admin" | "help";
const GROUP_ORDER: NavGroup[] = ["general", "people", "contracts", "admin", "help"];

const NAV: NavItem[] = [
  { to: "/accueil", labelKey: "nav.home", group: "general", icon: Home },
  {
    to: "/mon-profil",
    labelKey: "nav.profile",
    group: "general",
    icon: UserRound,
    selfService: true,
  },
  {
    to: "/tableau-de-bord",
    labelKey: "nav.dashboards",
    group: "general",
    icon: ChartColumn,
    permission: ["dashboards", "view"],
  },
  {
    to: "/employes",
    labelKey: "nav.employees",
    group: "people",
    icon: Users,
    permission: ["employees", "view"],
  },
  {
    to: "/demandes-coordonnees",
    labelKey: "nav.contactRequests",
    group: "people",
    icon: ClipboardCheck,
    permission: ["employees", "edit"],
  },
  {
    to: "/demandes-attestations",
    labelKey: "nav.docRequests",
    group: "people",
    icon: FileCheck,
    permission: ["employees", "edit"],
  },
  {
    to: "/demandes-acces",
    labelKey: "nav.accessRequests",
    group: "people",
    icon: UserPlus,
    permission: ["users", "create"],
  },
  {
    to: "/organigramme",
    labelKey: "nav.orgChart",
    group: "people",
    icon: Network,
    permission: ["employees", "view"],
  },
  {
    to: "/contrats/echeances",
    labelKey: "nav.contractEnds",
    group: "contracts",
    icon: CalendarClock,
    permission: ["contracts", "view"],
  },
  {
    to: "/contrats/retraites",
    labelKey: "nav.retirements",
    group: "contracts",
    icon: Hourglass,
    permission: ["contracts", "view"],
  },
  {
    to: "/contrats/a-regulariser",
    labelKey: "nav.toRegularize",
    group: "contracts",
    icon: TriangleAlert,
    permission: ["contracts", "view"],
  },
  {
    to: "/parametres",
    labelKey: "nav.hrSettings",
    group: "admin",
    icon: SlidersHorizontal,
    roles: ["admin_it", "drh"],
  },
  {
    to: "/utilisateurs",
    labelKey: "nav.users",
    group: "admin",
    icon: Users,
    permission: ["users", "view"],
  },
  {
    to: "/permissions",
    labelKey: "nav.permissions",
    group: "admin",
    icon: ShieldCheck,
    permission: ["users", "view"],
  },
  {
    to: "/journal",
    labelKey: "nav.auditLog",
    group: "admin",
    icon: History,
    permission: ["audit", "view"],
  },
  {
    to: "/acces-documents",
    labelKey: "nav.documentAccess",
    group: "admin",
    icon: FileSearch,
    permission: ["audit", "view"],
  },
  { to: "/api-cles", labelKey: "nav.apiKeys", group: "admin", icon: KeyRound, roles: ["admin_it"] },
  { to: "/api-docs", labelKey: "nav.apiDocs", group: "admin", icon: FileCode, roles: ["admin_it"] },
  {
    to: "/documentation",
    labelKey: "nav.documentation",
    group: "admin",
    icon: FileText,
    roles: ["admin_it"],
  },
  { to: "/aide", labelKey: "nav.guide", group: "help", icon: BookOpen },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const { data: user } = useCurrentUser();
  const signOut = useSignOut();
  const { canBeyondSelf } = usePermissions();
  const items = NAV.filter(
    (item) =>
      (!item.roles || (user?.role && item.roles.includes(user.role))) &&
      (!item.selfService || !!user?.employeeId) &&
      (!item.permission || canBeyondSelf(...item.permission)),
  );

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="border-b border-sidebar-border px-5 py-5">
        <BrandName inverted />
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-5" aria-label={t("nav.main")}>
        {GROUP_ORDER.map((group) => {
          const groupItems = items.filter((item) => item.group === group);
          if (groupItems.length === 0) return null;
          return (
            <div key={group}>
              <p className="eyebrow mb-1.5 px-3 text-sidebar-muted/70">{t(`nav.group.${group}`)}</p>
              <div className="space-y-0.5">
                {groupItems.map(({ to, labelKey, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    onClick={onNavigate}
                    className="group flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    activeProps={{
                      className:
                        "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]",
                    }}
                  >
                    <Icon className="size-4" />
                    {t(labelKey)}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-4">
        {user && (
          <div className="mb-3 px-1">
            <p className="truncate text-sm font-medium">{user.fullName || user.email}</p>
            <p className="eyebrow mt-1 text-sidebar-muted">
              {user.role ? t(`role.${user.role}`) : t("role.none")}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="size-4" /> {t("shell.signOut")}
        </button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const { data: user, isLoading } = useCurrentUser();
  const signOut = useSignOut();
  useEffect(installGlobalErrorLogging, []);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[16rem_1fr]">
      <a
        href="#contenu"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("contenu")?.focus();
        }}
        className="sr-only z-50 rounded bg-background px-3 py-2 text-sm font-medium shadow focus:not-sr-only focus:fixed focus:left-2 focus:top-2"
      >
        {t("shell.skipToContent")}
      </a>
      <aside className="sticky top-0 hidden h-screen lg:block">
        <SidebarContent />
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-sidebar px-4 py-3 text-sidebar-foreground lg:hidden">
          <BrandName inverted />
          <div className="flex items-center gap-1">
            <LanguageSwitcher inverted />
            <Link to="/demandes" className="text-sm font-semibold hover:underline">{lang==="fr"?"Demandes":"Requests"}</Link>
            <NotificationBell inverted />
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label={t("shell.openMenu")}
                  className="rounded-md p-2 hover:bg-sidebar-accent"
                >
                  <Menu className="size-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 border-sidebar-border p-0">
                <SheetTitle className="sr-only">{t("shell.menu")}</SheetTitle>
                <SidebarContent onNavigate={() => setOpen(false)} />
              </SheetContent>
            </Sheet>
          </div>
        </header>
        <div className="sticky top-0 z-20 hidden items-center justify-end border-b bg-background px-8 py-2 lg:flex">
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link to="/demandes" className="text-sm font-semibold hover:underline">{lang==="fr"?"Demandes":"Requests"}</Link>
            <NotificationBell />
          </div>
        </div>

        <main id="contenu" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-8 sm:py-10">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {t("shell.loading")}
            </div>
          ) : !user?.role ? (
            <div className="mx-auto max-w-md rounded-lg border bg-card p-8 text-center">
              <h1 className="text-xl font-bold">{t("shell.noRole.title")}</h1>
              <p className="mt-3 text-sm text-muted-foreground">{t("shell.noRole.body")}</p>
              <Button variant="outline" className="mt-6" onClick={signOut}>
                <LogOut /> {t("shell.signOut")}
              </Button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="eyebrow text-muted-foreground">{eyebrow}</p>}
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions}
    </div>
  );
}

export function RequirePermission({
  resource,
  action,
  message,
  children,
}: {
  resource: Resource;
  action: Action;
  message?: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const { ready, can } = usePermissions();
  if (!ready) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> {t("shell.loading")}
      </p>
    );
  }
  if (!can(resource, action)) {
    return <PermissionDenied reason={message ?? t("guard.noPermission")} />;
  }
  return <>{children}</>;
}

export function RequireRole({
  roles,
  message,
  children,
}: {
  roles: AppRole[];
  message?: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const { data: user } = useCurrentUser();
  if (!user?.role || !roles.includes(user.role)) {
    return <PermissionDenied reason={message ?? t("guard.adminOnly")} />;
  }
  return <>{children}</>;
}
