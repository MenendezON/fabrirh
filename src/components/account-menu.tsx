import { ChevronDown, LogOut, UserRound } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/lib/i18n";
import type { CurrentUser } from "@/lib/roles";
import { cn } from "@/lib/utils";

function accountInitials(user: CurrentUser | null | undefined) {
  const words = user?.fullName.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length > 1) {
    return `${Array.from(words[0]!)[0]}${Array.from(words.at(-1)!)[0]}`.toUpperCase();
  }
  return Array.from(words[0] || user?.email.split("@")[0] || "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Menu du compte de la session courante, commun aux en-têtes mobile et bureau. */
export function AccountMenu({
  user,
  onSignOut,
  inverted = false,
}: {
  user?: CurrentUser | null | undefined;
  onSignOut: () => void | Promise<void>;
  inverted?: boolean;
}) {
  const { t } = useI18n();
  const initials = accountInitials(user);
  const fullName = user?.fullName.trim();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("shell.accountMenu")}
          title={t("shell.accountMenu")}
          className={cn(
            "flex shrink-0 items-center gap-1 rounded-md p-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            inverted
              ? "hover:bg-sidebar-accent data-[state=open]:bg-sidebar-accent"
              : "hover:bg-muted data-[state=open]:bg-muted",
          )}
        >
          <Avatar className="size-8" aria-hidden="true">
            <AvatarFallback
              className={cn(
                "text-xs font-semibold",
                inverted
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "bg-primary/10 text-primary",
              )}
            >
              {initials || <UserRound className="size-4" />}
            </AvatarFallback>
          </Avatar>
          <ChevronDown className="hidden size-4 lg:block" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        collisionPadding={12}
        className="w-72 max-w-[var(--radix-dropdown-menu-content-available-width)]"
      >
        <DropdownMenuLabel className="space-y-2 px-3 py-3 font-normal">
          <div className="space-y-1">
            {fullName && <p className="break-words text-sm font-semibold">{fullName}</p>}
            <p className="break-all text-sm text-muted-foreground">
              {user?.email || t("shell.accountMenu")}
            </p>
          </div>
          <Badge variant="secondary" className="whitespace-normal">
            {user?.role ? t(`role.${user.role}`) : t("role.none")}
          </Badge>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="cursor-pointer px-3 py-2 text-destructive focus:bg-destructive/10 focus:text-destructive"
          onSelect={() => void onSignOut()}
        >
          <LogOut aria-hidden="true" /> {t("shell.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
