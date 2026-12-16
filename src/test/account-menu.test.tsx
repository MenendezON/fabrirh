import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AccountMenu } from "@/components/account-menu";
import type { CurrentUser } from "@/lib/roles";

const user: CurrentUser = {
  id: "user-demo",
  fullName: "Awa Ndiaye",
  email: "awa@example.test",
  role: "admin_it",
  employeeId: null,
};

function openMenu() {
  const trigger = screen.getByRole("button", { name: "Mon compte" });
  fireEvent.keyDown(trigger, { key: "Enter" });
  return trigger;
}

describe("AccountMenu", () => {
  it("affiche les initiales et masque les données du compte avant l'ouverture", () => {
    render(<AccountMenu user={user} onSignOut={() => {}} />);
    expect(screen.getByRole("button", { name: "Mon compte" })).toHaveTextContent("AN");
    expect(screen.queryByText(user.email)).not.toBeInTheDocument();
    openMenu();
    expect(screen.getByText(user.fullName)).toBeInTheDocument();
    expect(screen.getByText(user.email)).toBeInTheDocument();
    expect(screen.getByText(/administrateur it/i)).toBeInTheDocument();
  });

  it("déclenche la déconnexion existante depuis le menu mobile", async () => {
    const signOut = vi.fn();
    render(<AccountMenu user={user} onSignOut={signOut} inverted />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Se déconnecter" }));
    expect(signOut).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  it("reste utilisable pour un compte sans nom ni rôle attribué", () => {
    render(<AccountMenu user={{ ...user, fullName: "", role: null }} onSignOut={() => {}} />);
    expect(screen.getByRole("button", { name: "Mon compte" })).toHaveTextContent("AW");
    openMenu();
    expect(screen.getByText(user.email)).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Se déconnecter" })).toBeInTheDocument();
  });
});
