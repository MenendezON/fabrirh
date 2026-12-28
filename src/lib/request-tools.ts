import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
export async function tools(op: string, body: Json) {
  const { data, error } = await supabase.rpc("request_tools", { op, body });
  if (error) throw error;
  return data;
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
