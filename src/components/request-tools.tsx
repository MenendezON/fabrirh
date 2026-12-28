import { tools, download } from "@/lib/request-tools";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
type Attachment = { id: string; name: string; mine: boolean };
export function RequestFiles({
  kind,
  id,
  edit = false,
  compact = false,
  picker = false,
}: {
  kind: string;
  id?: string;
  edit?: boolean;
  compact?: boolean;
  picker?: boolean;
}) {
  const fr = useI18n().lang === "fr";
  const [items, set] = useState<Attachment[]>([]);
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const bucket = () => supabase.storage.from("request-files");
  async function load() {
    set((await tools("files", { kind, id })) as unknown as Attachment[]);
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    fail(false);
    try {
      await fn();
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  async function upload(file: File) {
    if (items.length >= 5 || file.size > 10485760 || !file.size) throw Error();
    const key = (await tools("reserve", { kind, id, name: file.name })) as string;
    const { error } = await bucket().upload(key, file, { contentType: file.type, upsert: false });
    if (error) {
      await tools("remove", { kind, id, file: key });
      throw error;
    }
    await load();
  }
  return (
    <details
      className={
        picker
          ? "rounded-lg border border-dashed border-muted-foreground/60 bg-muted/50 p-4 text-sm"
          : compact
            ? "text-sm"
            : "rounded-md border p-3 text-sm"
      }
      onToggle={(e) => {
        if (e.currentTarget.open) void run(load);
      }}
    >
      <summary className={picker ? "cursor-pointer list-none py-2 text-center" : "cursor-pointer"}>
        {picker
          ? fr
            ? "Ajouter des pièces jointes"
            : "Add attachments"
          : fr
            ? "Pièces jointes"
            : "Attachments"}{" "}
        {busy ? "…" : ""}
      </summary>
      {items.map((f) => (
        <div key={f.id} className="flex items-center gap-2">
          <button
            type="button"
            className="break-all underline"
            onClick={() =>
              void run(async () => {
                const { data, error } = await bucket().download(f.id);
                if (error) throw error;
                download(data, f.name);
              })
            }
          >
            {f.name}
          </button>
          {edit && f.mine && (
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                void run(async () => {
                  const { error } = await bucket().remove([f.id]);
                  if (error) throw error;
                  await tools("remove", { kind, id, file: f.id });
                  await load();
                })
              }
            >
              {fr ? "Retirer" : "Remove"}
            </Button>
          )}
        </div>
      ))}
      {edit && (
        <label className="mt-2 block">
          {fr
            ? "Facultatif · 5 fichiers de 10 Mo maximum chacun"
            : "Optional · up to 5 files, 10 MB each"}{" "}
          · PDF, Word, Excel, JPG, PNG
          <input
            className="block w-full py-2"
            type="file"
            data-loading={busy}
            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
            disabled={busy || items.length >= 5}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void run(() => upload(file));
            }}
          />
        </label>
      )}
      {error && (
        <p role="alert">
          {fr
            ? "Opération impossible. Vérifiez les droits, le format et la taille."
            : "Check access, file type and size."}
        </p>
      )}
    </details>
  );
}
export function DraftTools({
  kind,
  restore,
  children,
  existing = false,
}: {
  kind: string;
  children?: ReactNode;
  restore?: (doc: Record<string, string>) => void;
  existing?: boolean;
}) {
  const fr = useI18n().lang === "fr";
  const panel = useRef<HTMLDivElement>(null);
  const [status, set] = useState(existing ? "saved" : "");
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = useCallback(
    async function writeDraft() {
      clearTimeout(timer.current);
      const form = panel.current?.closest("form");
      if (!form) return;
      const data = new FormData(form);
      const doc: Record<string, Json> = {};
      for (const k of data.keys()) {
        if (k.startsWith("passport")) continue;
        doc[k] = ["team", "people"].includes(k) ? data.getAll(k).map(String) : String(data.get(k));
      }
      if (pending.current) {
        timer.current = setTimeout(writeDraft, 500);
        return;
      }
      pending.current = true;
      set("saving");
      try {
        await tools("draft", { kind, data: doc });
        set("saved");
        window.dispatchEvent(new CustomEvent("request-draft-saved", { detail: kind }));
      } catch {
        set("error");
      } finally {
        pending.current = false;
      }
    },
    [kind],
  );
  useEffect(() => {
    const form = panel.current?.closest("form");
    if (!form) return;
    function schedule() {
      set("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(save, 850);
    }
    function stop(e: Event) {
      clearTimeout(timer.current);
      if (
        e.type === "submit" &&
        (pending.current || form?.querySelector('input[type=file][data-loading="true"]'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        set("busy");
      }
      if (e.type === "reset") set("");
    }
    form.addEventListener("input", schedule);
    form.addEventListener("change", schedule);
    form.addEventListener("submit", stop, true);
    form.addEventListener("reset", stop);
    return () => {
      clearTimeout(timer.current);
      form.removeEventListener("input", schedule);
      form.removeEventListener("change", schedule);
      form.removeEventListener("submit", stop, true);
      form.removeEventListener("reset", stop);
    };
  }, [save]);
  return (
    <div ref={panel} className="space-y-2 sm:col-span-2">
      <RequestFiles kind={kind} edit picker={!!children} />
      <div
        className={
          children
            ? "mt-5 flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-end [&_button]:h-11 [&_button]:px-5 [&_button]:font-semibold"
            : "space-x-2"
        }
      >
        {restore && (
          <Button
            type="button"
            variant="ghost"
            onClick={async () => {
              try {
                const doc = await tools("read", { kind });
                if (doc) {
                  restore(doc as Record<string, string>);
                  set("saved");
                } else set("empty");
              } catch {
                set("error");
              }
            }}
          >
            {fr ? "Reprendre le brouillon" : "Resume draft"}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => void save()}>
          {fr ? "Enregistrer le brouillon" : "Save draft"}
        </Button>
        <span
          role="status"
          className={
            children
              ? "order-first text-xs text-muted-foreground empty:hidden sm:mr-auto"
              : "ml-2 text-sm"
          }
        >
          {status === "empty"
            ? fr
              ? "Aucun brouillon"
              : "No draft"
            : status === "saved"
              ? fr
                ? "Brouillon enregistré"
                : "Draft saved"
              : status === "error"
                ? fr
                  ? "Échec de sauvegarde"
                  : "Save failed"
                : status === "busy"
                  ? fr
                    ? "Enregistrement en cours, réessayez."
                    : "Saving, please retry."
                  : status === "saving"
                    ? "…"
                    : ""}
        </span>
        {children}
      </div>
    </div>
  );
}
