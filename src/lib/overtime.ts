import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { parseCsv } from "./import/read";
import { foldKey } from "./import/normalize";
export type Option = { id: string; name: string };
export type Staff = Option & { code: string };
export type Line = Staff & { start: string; end: string };
export type Punch = { date: string; code: string; start: string; end: string };
export type Actual = Punch & {
  minutes: number;
  kind: "weekend" | "holiday" | "weekday" | "absent";
};
export type Proposal = {
  hod: string;
  department: string;
  starts: string;
  ends: string;
  reason: string;
  shift: string;
  plan: Line[];
};
export type Ticket = Proposal & {
  id: string;
  rev: number;
  created: string;
  owner_id: string;
  requester: string;
  reviewer: string;
  unit_name: string;
  stage: string;
  history: { actor: string; action: string; note: string; at: string; proposal?: Proposal }[];
  actual?: { base: number; rows: Actual[] };
  settlement?: { amount: number; rate: number | null }[];
};
export type Board = {
  me: string;
  manager: boolean;
  admin: boolean;
  hr: boolean;
  payroll: boolean;
  heads: Option[];
  departments: Option[];
  config: { minutes: number | null; shifts: string[]; holidays: string[] };
  draft?: Record<string, string>;
  rows: Ticket[];
};
export async function overtime<T>(op: string, body: Json = {}) {
  const { data, error } = await supabase.rpc("overtime", { op, body });
  if (error) throw error;
  return data as T;
}
export function useOvertime(page = 0, focus?: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ["hs", session?.user.id, page, focus],
    enabled: !!session,
    queryFn: () => overtime<Board>("list", { page, focus }),
    staleTime: 15000,
    refetchInterval: 60000,
    retry: false,
  });
}
export function useAction(row?: Ticket) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ op, body = {} }: { op: string; body?: Record<string, Json> }) =>
      overtime<string>(op, { ...body, ...(row ? { id: row.id, rev: row.rev } : {}) }),
    onSettled: async () => {
      await cache.invalidateQueries({ queryKey: ["hs"] });
    },
  });
}
export function duration(start: string, end: string) {
  const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  return (minutes(end) - minutes(start) + 1440) % 1440;
}
export function cleanPunches(grid: unknown[][]): Punch[] {
  const headers = (grid[0] ?? []).map((x) => foldKey(String(x)).replace(/heure (de )?/g, ""));
  const columns = ["matricule", "date", "debut", "fin"].map((h) => headers.indexOf(h));
  if (columns.includes(-1)) throw Error("header");
  const rows = grid
    .slice(1)
    .filter((r) => r.some((v) => String(v ?? "").trim()))
    .map((r) => {
      const value = (i: number) => r[columns[i]!];
      const text = (i: number) =>
        String(value(i) ?? "")
          .trim()
          .toUpperCase();
      const clock = (i: number) => {
        const t = value(i);
        if (t instanceof Date) return t.toISOString().slice(11, 16);
        if (typeof t === "number" && t >= 0 && t < 1)
          return new Date(Math.round(t * 1440) * 60000).toISOString().slice(11, 16);
        return text(i)
          .replace(/^(\d):/, "0$1:")
          .replace(/^(\d\d:\d\d):00$/, "$1");
      };
      const dt = value(1);
      const date =
        dt instanceof Date
          ? dt.toISOString().slice(0, 10)
          : text(1).replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$2-$1");
      const code = text(0).replace(/^\d{1,3}$/, (v) => v.padStart(4, "0"));
      const start = clock(2),
        end = clock(3);
      if (
        !code ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !(
          (start === "ABS" && end === "ABS") ||
          (start !== end && [start, end].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
        )
      )
        throw Error("row");
      return { code, date, start, end };
    });
  if (!rows.length || new Set(rows.map((x) => x.code + "|" + x.date)).size !== rows.length)
    throw Error("duplicate");
  return rows;
}
export async function readPunches(file: File) {
  if (file.size > 10 * 1024 * 1024) throw Error("size");
  if (/\.csv$/i.test(file.name)) return cleanPunches(parseCsv(await file.text()));
  const { default: read } = await import("read-excel-file/browser");
  const sheets = (await read(file)) as unknown as { data: unknown[][] }[];
  return cleanPunches(sheets[0]?.data ?? []);
}
