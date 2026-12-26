import type { ReactNode } from "react";
import { AuthContext, useAuthValue } from "./auth-context-logic";
export function AuthProvider({ children }: { children: ReactNode }) {
  const value = useAuthValue();
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
