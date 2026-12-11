import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { PageHeader, Panel } from "@/components/feds/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: "My account | FEDS" }, { name: "robots", content: "noindex" }] }),
  component: AccountPage,
});

/** The word the user types to confirm deletion, in their language. */
const CONFIRM_WORD = { ar: "امسح", en: "DELETE" } as const;

function AccountPage() {
  const { t, lang } = useI18n();
  const { user, loading, signOut, deleteAccount } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  if (loading) return null;
  if (!user) {
    return (
      <>
        <PageHeader eyebrow="FEDS" title={t("myAccount")} />
        <Panel className="max-w-xl">
          <p className="text-sm text-muted-foreground">{t("accountSignedOut")}</p>
          <Button asChild className="mt-4"><Link to="/login">{t("signIn")}</Link></Button>
        </Panel>
      </>
    );
  }

  const word = CONFIRM_WORD[lang];
  const onDelete = async () => {
    setBusy(true);
    setError(false);
    const err = await deleteAccount();
    setBusy(false);
    if (err) {
      console.error("[account] delete failed", err);
      setError(true);
      return;
    }
    qc.clear();
    void navigate({ to: "/", search: {} as never });
  };

  return (
    <>
      <PageHeader eyebrow="FEDS" title={t("myAccount")} />
      <div className="max-w-xl space-y-6">
        <Panel>
          <div className="text-xs text-muted-foreground">{t("emailLabel")}</div>
          <div className="mt-1 font-semibold" dir="ltr">{user.email}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void signOut()}>{t("signOut")}</Button>
            <Button asChild variant="ghost" size="sm"><Link to="/privacy">{t("privacyPolicy")}</Link></Button>
          </div>
        </Panel>

        <Panel className="border-destructive/40">
          <h2 className="font-display text-lg font-bold text-destructive">{t("deleteAccount")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("deleteAccountExplain")}</p>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{t("deleteAccountFailed")}</p>}
          <AlertDialog onOpenChange={(open) => { if (!open) setTyped(""); }}>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" className="mt-4"><Trash2 />{t("deleteAccount")}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("deleteAccountConfirmTitle")}</AlertDialogTitle>
                <AlertDialogDescription>{t("deleteAccountConfirmBody").replace("{word}", word)}</AlertDialogDescription>
              </AlertDialogHeader>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={word} aria-label={t("deleteAccountTypeLabel")} />
              <AlertDialogFooter>
                <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                <Button variant="destructive" disabled={typed.trim() !== word || busy} onClick={() => void onDelete()}>
                  {busy ? t("deleting") : t("deleteAccountForever")}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Panel>
      </div>
    </>
  );
}
