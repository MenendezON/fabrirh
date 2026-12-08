import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { usePermission } from "@/lib/permissions";
import { downloadTableCsv, downloadTableXlsx, type ExportTable } from "@/lib/table-export";

/**
 * Boutons « CSV » et « Excel » d'une liste. Réservés aux rôles qui ont le droit d'exporter
 * (`import_export:export`, accordé par la base) ; rien ne s'affiche si la liste est vide.
 * `pageOnly` : la liste est paginée, l'export contient la page affichée.
 */
export function ExportButtons({
  table,
  pageOnly = false,
}: {
  table: ExportTable | null;
  pageOnly?: boolean;
}) {
  const { t } = useI18n();
  const canExport = usePermission("import_export", "export");
  if (!canExport || !table || table.rows.length === 0) return null;
  return (
    <span className="flex gap-1" title={pageOnly ? t("export.pageOnly") : undefined}>
      <Button
        variant="outline"
        size="sm"
        aria-label={t("export.csvLabel")}
        onClick={() => downloadTableCsv(table)}
      >
        <Download /> {t("export.csv")}
      </Button>
      <Button
        variant="outline"
        size="sm"
        aria-label={t("export.excelLabel")}
        onClick={() => void downloadTableXlsx(table)}
      >
        <Download /> {t("export.excel")}
      </Button>
    </span>
  );
}
