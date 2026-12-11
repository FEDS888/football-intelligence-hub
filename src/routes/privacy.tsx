import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment } from "react";
import { useI18n } from "@/lib/i18n";
import { PRIVACY, PRIVACY_CONTACT, PRIVACY_UPDATED } from "@/lib/privacy-content";
import { PageHeader, Panel } from "@/components/feds/ui-bits";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy | FEDS" },
      { name: "description", content: "What FEDS collects, why, and how to delete your account." },
    ],
  }),
  component: PrivacyPage,
});

function withContact(text: string) {
  const parts = text.split("{contact}");
  return parts.map((p, i) => (
    <Fragment key={i}>
      {p}
      {i < parts.length - 1 && <a href={`mailto:${PRIVACY_CONTACT}`} className="text-primary hover:underline" dir="ltr">{PRIVACY_CONTACT}</a>}
    </Fragment>
  ));
}

function PrivacyPage() {
  const { t, lang } = useI18n();
  const doc = PRIVACY[lang];
  return (
    <>
      <PageHeader eyebrow="FEDS" title={doc.title} sub={`${t("lastUpdated")}: ${PRIVACY_UPDATED}`} />
      <Panel className="max-w-3xl">
        <p className="mb-6 leading-relaxed">{doc.intro}</p>
        <div className="space-y-6">
          {doc.sections.map((s) => (
            <section key={s.title}>
              <h2 className="mb-2 font-display text-lg font-bold">{s.title}</h2>
              <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed text-muted-foreground">
                {s.body.map((b) => <li key={b}>{withContact(b)}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-8 text-sm">
          <Link to="/account" className="text-primary hover:underline">{t("myAccount")}</Link>
        </p>
      </Panel>
    </>
  );
}
