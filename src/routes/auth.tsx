import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Loader2 } from "lucide-react";

import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { Honeypot } from "@/components/honeypot";
import { useAntispam } from "@/lib/antispam";
import { IDLE_NOTICE_KEY } from "@/lib/idle";
import { safeRedirect } from "@/lib/safe-redirect";
import { pageHead } from "@/lib/seo";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } =>
    typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {},
  head: () =>
    pageHead({
      title: "Connexion",
      description: "Connectez-vous à l'outil de gestion du personnel Fabrimétal.",
      noindex: true,
    }),
  component: AuthPage,
});

// Les messages d'erreur suivent la langue choisie : les schémas sont construits avec `t`.
const makeSignInSchema = (t: ReturnType<typeof useI18n>["t"]) =>
  z.object({
    email: z.string().trim().email(t("auth.invalidEmail")),
    password: z.string().min(1, t("auth.passwordRequired")),
  });
const makeResetSchema = (t: ReturnType<typeof useI18n>["t"]) =>
  z.object({
    email: z.string().trim().email(t("auth.invalidEmail")),
  });
type SignInValues = z.infer<ReturnType<typeof makeSignInSchema>>;
type ResetValues = z.infer<ReturnType<typeof makeResetSchema>>;

function AuthPage() {
  const { t } = useI18n();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const search = Route.useSearch();
  const navigate = useNavigate();
  const target = safeRedirect(search.redirect);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(IDLE_NOTICE_KEY)) {
        window.sessionStorage.removeItem(IDLE_NOTICE_KEY);
        toast.info(t("auth.idleNotice"));
      }
    } catch {
      // stockage indisponible : pas de message
    }
  }, [t]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: target, replace: true });
    });
  }, [navigate, target]);

  return (
    <AuthLayout>
      {mode === "signin" ? (
        <SignInForm
          onForgot={() => setMode("forgot")}
          onSuccess={() => navigate({ to: target, replace: true })}
        />
      ) : (
        <ForgotForm onBack={() => setMode("signin")} />
      )}
    </AuthLayout>
  );
}

function SignInForm({ onForgot, onSuccess }: { onForgot: () => void; onSuccess: () => void }) {
  const { t } = useI18n();
  const signInSchema = useMemo(() => makeSignInSchema(t), [t]);
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const spam = useAntispam();

  async function onSubmit(values: SignInValues) {
    if (!spam.verify()) return;
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      spam.recordFailure();
      toast.error(
        error.message.includes("Invalid login")
          ? t("auth.badCredentials")
          : error.message.includes("Email not confirmed")
            ? t("auth.notActivated")
            : t("auth.signInFailed"),
      );
      return;
    }
    spam.recordSuccess();
    onSuccess();
  }

  return (
    <div>
      <p className="eyebrow text-muted-foreground">{t("auth.eyebrow")}</p>
      <h2 className="mt-2 text-2xl font-bold">{t("auth.title")}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{t("auth.accountsCreatedByAdmin")}</p>
      <form onSubmit={form.handleSubmit(onSubmit)} className="relative mt-8 space-y-5" noValidate>
        <Honeypot inputRef={spam.honeypotRef} />
        <div className="space-y-2">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
          {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <button
              type="button"
              onClick={onForgot}
              className="text-sm text-primary underline-offset-4 hover:underline"
            >
              {t("auth.forgot")}
            </button>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            {...form.register("password")}
          />
          {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
        </div>
        <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          {t("auth.signIn")}
        </Button>
        {spam.message && (
          <p role="alert" className="text-sm text-destructive">
            {spam.message}
          </p>
        )}
      </form>
    </div>
  );
}

function ForgotForm({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const resetSchema = useMemo(() => makeResetSchema(t), [t]);
  const [sent, setSent] = useState(false);
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const spam = useAntispam();

  async function onSubmit({ email }: ResetValues) {
    if (!spam.verify()) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      spam.recordFailure();
      toast.error(t("auth.resetFailed"));
      return;
    }
    setSent(true);
  }

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> {t("auth.backToSignIn")}
      </button>
      <h2 className="mt-6 text-2xl font-bold">{t("auth.forgotTitle")}</h2>
      {sent ? (
        <p className="mt-4 rounded-md border bg-card p-4 text-sm">{t("auth.resetSent")}</p>
      ) : (
        <form onSubmit={form.handleSubmit(onSubmit)} className="relative mt-8 space-y-5" noValidate>
          <Honeypot inputRef={spam.honeypotRef} />
          <div className="space-y-2">
            <Label htmlFor="reset-email">{t("auth.email")}</Label>
            <Input id="reset-email" type="email" autoComplete="email" {...form.register("email")} />
            {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" />}
            {t("auth.sendLink")}
          </Button>
          {spam.message && (
            <p role="alert" className="text-sm text-destructive">
              {spam.message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
