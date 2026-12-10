import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/components/feds/AuthForm";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create account — FEDS" },
      { name: "description", content: "Create a free account to save your favorite teams. An account is optional." },
    ],
  }),
  component: () => <AuthForm mode="signup" />,
});
