import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ExportButtons } from "@/components/export-buttons";
import type { ExportTable } from "@/lib/table-export";

const state = vi.hoisted(() => ({ allowed: true }));
const downloads = vi.hoisted(() => ({ csv: vi.fn(), xlsx: vi.fn() }));

vi.mock("@/lib/permissions", () => ({ usePermission: () => state.allowed }));
vi.mock("@/lib/table-export", () => ({
  downloadTableCsv: downloads.csv,
  downloadTableXlsx: downloads.xlsx,
}));

const table: ExportTable = {
  name: "utilisateurs",
  headers: ["Nom", "E-mail"],
  rows: [["Awa Diop", "awa@fabrimetal.sn"]],
};

describe("ExportButtons", () => {
  beforeEach(() => {
    state.allowed = true;
    downloads.csv.mockClear();
    downloads.xlsx.mockClear();
  });

  it("propose CSV et Excel et exporte la liste affichée", () => {
    render(<ExportButtons table={table} />);
    fireEvent.click(screen.getByRole("button", { name: "Exporter la liste en CSV" }));
    fireEvent.click(screen.getByRole("button", { name: "Exporter la liste en Excel" }));
    expect(downloads.csv).toHaveBeenCalledWith(table);
    expect(downloads.xlsx).toHaveBeenCalledWith(table);
  });

  it("ne s'affiche pas sans droit d'export", () => {
    state.allowed = false;
    render(<ExportButtons table={table} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("ne s'affiche pas pour une liste vide ou en cours de chargement", () => {
    const { rerender } = render(<ExportButtons table={{ ...table, rows: [] }} />);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<ExportButtons table={null} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
