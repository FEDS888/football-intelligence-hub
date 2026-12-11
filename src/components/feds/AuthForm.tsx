import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { validateLogin, validateSignup } from "@/lib/auth-validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Panel } from "@/components/feds/ui-bits";

// One form for both pages. Raw provider errors are never shown (they can leak details); the user
// gets a generic message and the real one goes to the console.
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { t } = useI18n();
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const invalid = isSignup ? validateSignup(email, password, confirm, consent) : validateLogin(email, password);
    if (invalid) {
      setError(t(invalid));
      return;
    }
    setBusy(true);
    try {
      if (isSignup) {
        const res = await signUp(email, password);
        if (res.error) {
          console.error("[auth] sign up failed:", res.error);
          setError(t("authFailed"));
        } else if (res.needsConfirm) {
          setNotice(t("checkEmail"));
        } else {
          await navigate({ to: "/" });
        }
      } else {
        const err = await signIn(email, password);
        if (err) {
          console.error("[auth] sign in failed:", err);
          setError(t("authFailed"));
        } else {
          await navigate({ to: "/" });
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <Panel title={t(isSignup ? "signUp" : "signIn")}>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="auth-email">{t("emailLabel")}</Label>
            <Input id="auth-email" type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="auth-password">{t("passwordLabel")}</Label>
            <Input id="auth-password" type="password" dir="ltr" autoComplete={isSignup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {isSignup && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-confirm">{t("confirmPasswordLabel")}</Label>
              <Input id="auth-confirm" type="password" dir="ltr" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </div>
          )}
          {isSignup && (
            <div className="flex items-start gap-2">
              <Checkbox id="auth-consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <Label htmlFor="auth-consent" className="text-xs font-normal leading-relaxed text-muted-foreground">
                {t("consentText")}{" "}
                <Link to="/privacy" target="_blank" className="text-primary hover:underline">{t("privacyPolicy")}</Link>
              </Label>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{t(isSignup ? "signUp" : "signIn")}</Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {t(isSignup ? "haveAccount" : "noAccountYet")}{" "}
          <Link to={isSignup ? "/login" : "/signup"} className="font-semibold text-primary">{t(isSignup ? "signIn" : "signUp")}</Link>
        </p>
        <p className="mt-3 text-center text-xs text-muted-foreground">{t("authOptionalNote")}</p>
      </Panel>
    </div>
  );
}
