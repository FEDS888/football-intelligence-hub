import { createFileRoute, redirect } from "@tanstack/react-router";

// "My Team" now lives as a tab on the Fantasy page; keep old links working.
export const Route = createFileRoute("/my-team")({
  beforeLoad: () => {
    throw redirect({ to: "/fantasy", search: { tab: "mine" }, statusCode: 301 });
  },
});
