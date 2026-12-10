import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/components/feds/AuthForm";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — FEDS" },
      { name: "description", content: "Sign in to save your favorite teams. An account is optional." },
    ],
  }),
  component: () => <AuthForm mode="login" />,
});
