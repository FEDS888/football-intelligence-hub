import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each(["/login", "/signup", "/privacy", "/account", "/insights"])("matches the optional account page %s", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    expect(router.matchRoutes(path).at(-1)?.routeId).toBe(path);
  });

  it("sends the old /my-team link to the My Team tab of the Fantasy page", async () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const match = router.matchRoutes("/my-team").at(-1);
    expect(match?.routeId).toBe("/my-team");
    const route = router.routesById["/my-team"];
    let thrown: unknown;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (route.options as any).beforeLoad({});
    } catch (e) {
      thrown = e;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((thrown as any)?.options).toMatchObject({ to: "/fantasy", search: { tab: "mine" } });
  });

  it("matches the leagues pages", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/leagues").at(-1)?.routeId).toBe("/leagues/");
    expect(router.matchRoutes("/leagues/laliga").at(-1)?.routeId).toBe("/leagues/$league");
  });
});
