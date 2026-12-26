import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";

export function NewRequest({
  travel,
  daily,
  extra,
}: {
  travel: ReactNode;
  daily: ReactNode;
  extra: ReactNode;
}) {
  const fr = useI18n().lang === "fr";
  const options = [
    { id: "travel", title: fr ? "Voyage" : "Travel", content: travel },
    { id: "daily", title: fr ? "Journaliers" : "Daily workers", content: daily },
    { id: "extra", title: fr ? "Heures supp." : "Overtime", content: extra },
  ].filter((x) => x.content);
  return (
    <section className="mx-auto w-full max-w-[840px] space-y-6 rounded-2xl border bg-card p-4 text-card-foreground shadow-sm sm:p-7">
      <header>
        <h2 className="text-2xl font-bold tracking-tight">
          {fr ? "Nouvelle demande" : "New request"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {fr
            ? "Demandeur et date enregistrés automatiquement"
            : "Requester and date recorded automatically"}
        </p>
      </header>
      <Tabs defaultValue="travel">
        <TabsList
          aria-label={fr ? "Type de demande" : "Request type"}
          className="flex h-auto w-full gap-1 rounded-xl bg-muted p-1"
        >
          {options.map((x) => (
            <TabsTrigger
              key={x.id}
              value={x.id}
              className="min-h-11 min-w-0 flex-1 rounded-lg px-1 py-2 text-xs font-semibold whitespace-normal text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:text-sm"
            >
              {x.title}
            </TabsTrigger>
          ))}
        </TabsList>
        {options.map((x) => (
          <TabsContent
            key={x.id}
            forceMount
            value={x.id}
            className="mt-5 border-t pt-5 data-[state=inactive]:hidden [&_form_label]:text-sm [&_form_label]:font-medium [&_input:not([type=checkbox],[type=radio],[type=file])]:h-11 [&_select]:h-11 [&_textarea]:min-h-22 [&_input]:font-normal [&_textarea]:font-normal [&_select]:font-normal [&_input]:min-w-0 [&_select]:min-w-0 [&_h3]:text-base [&_h3]:font-bold"
          >
            {x.content}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
