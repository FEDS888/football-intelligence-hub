import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/lib/i18n";

vi.mock("@/lib/team", () => ({ useIsTeamMember: () => ({ isMember: false, loading: false }) }));
const { Route } = await import("@/routes/studio");
const Studio = Route.options.component as () => JSX.Element;

describe("studio", () => {
  it("shows nothing but a notice to people who are not on the team", () => {
    window.localStorage.setItem("feds-lang", "en");
    render(<QueryClientProvider client={new QueryClient()}><I18nProvider><Studio /></I18nProvider></QueryClientProvider>);
    expect(screen.getByText("This page is for the FEDS team only.")).toBeInTheDocument();
    expect(screen.queryByText(/Download selected/)).toBeNull();
  });
});
