import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/lib/i18n";
import { PRIVACY } from "@/lib/privacy-content";

const deleteAccount = vi.fn(async () => null);
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { email: "fan@example.com" }, loading: false, signOut: vi.fn(), deleteAccount }) }));
vi.mock("@tanstack/react-router", async (orig) => ({
  ...(await orig<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
}));

const { Route } = await import("@/routes/account");
const Account = Route.options.component as () => JSX.Element;

describe("account page", () => {
  it("deletes the account only after the confirmation word is typed", async () => {
    window.localStorage.setItem("feds-lang", "en");
    render(<QueryClientProvider client={new QueryClient()}><I18nProvider><Account /></I18nProvider></QueryClientProvider>);
    expect(screen.getByText("fan@example.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Delete my account/ }));
    const confirm = await screen.findByRole("button", { name: "Delete forever" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Confirmation word"), { target: { value: "DELETE" } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(deleteAccount).toHaveBeenCalledTimes(1));
  });
});

describe("privacy content", () => {
  it("has the same sections in both languages and names the contact", () => {
    expect(PRIVACY.ar.sections).toHaveLength(PRIVACY.en.sections.length);
    for (const l of ["ar", "en"] as const) expect(PRIVACY[l].sections.some((s) => s.body.some((b) => b.includes("{contact}")))).toBe(true);
  });
});
