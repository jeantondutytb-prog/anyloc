import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { clientCharges, clientDevices, clientEvents, clientIosInstalls, clientLocation, clientProfile } from "@/lib/admin/clients";
import { eur } from "@/lib/admin/format";
import { currentAdmin } from "@/lib/admin/guard";
import {
  buildChecklist,
  claudeSummary,
  eventLabel,
  isErrorEvent,
  isUserId,
  pagePath,
  parisTime,
  shortError,
  type StepState,
} from "@/lib/admin/journey";
import { planName, statusLabel } from "@/lib/admin/labels";
import { Failure, list, Screen, Section } from "../../ui";
import { CopyButton } from "../../copy-button";

const MARK: Record<StepState, { mark: string; say: string; className: string }> = {
  done: { mark: "✓", say: "Fait", className: "bg-[#1f7a57] text-white" },
  todo: { mark: "", say: "Pas fait", className: "ring-1 ring-inset ring-[#4a4668]" },
  warn: { mark: "!", say: "À vérifier", className: "bg-[#ffd666] text-[#1a1f36]" },
  error: { mark: "×", say: "Bloqué", className: "bg-[#c0123c] text-white" },
};

const CHARGE: Record<string, string> = { succeeded: "Payé", failed: "Refusé", pending: "En attente" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  // The layout checks too, but it does not run again when moving between pages.
  if (!(await currentAdmin())) redirect("/login?next=/admin");
  const { id } = await params;
  if (!isUserId(id)) notFound();

  const failures: { what: string; why: string }[] = [];
  const failed = (what: string) => (error: unknown) => {
    console.error(`admin: client ${what}`, error);
    failures.push({ what, why: error instanceof Error ? error.message : "erreur inconnue" });
    return null;
  };

  const profile = await clientProfile(id).catch(failed("Compte"));
  if (!profile && failures.length === 0) notFound();
  if (!profile) {
    return (
      <Shell title="Client">
        <Failure {...failures[0]} />
      </Shell>
    );
  }

  const [events, devices, iosInstalls, location, charges] = await Promise.all([
    clientEvents(id).catch(failed("PostHog")),
    clientDevices(id).catch(failed("Appareils")),
    clientIosInstalls(id).catch(failed("Installations iPhone")),
    clientLocation(id).catch((error) => {
      failed("Position")(error);
      return undefined;
    }),
    profile.stripeCustomerId ? clientCharges(profile.stripeCustomerId).catch(failed("Paiements")) : [],
  ]);

  const paid = charges?.filter((c) => c.status === "succeeded" && c.paid);
  const firstPaidAt = !paid ? undefined : paid.length ? new Date(Math.min(...paid.map((c) => c.created)) * 1000) : null;
  const steps = buildChecklist({ profile, events, devices, iosInstalls, location, firstPaidAt, now: new Date() });
  const errors = events?.filter(isErrorEvent) ?? [];

  return (
    <Shell title={profile.email ?? "Sans email"} subtitle={[planName(profile.planId), statusLabel(profile.status)].filter(Boolean).join(" · ")}>
      {failures.length > 0 && (
        <div className="mb-6 space-y-2">
          {failures.map((f) => (
            <Failure key={f.what} {...f} />
          ))}
        </div>
      )}

      <Section title="Où il en est">
        <ol className={list}>
          {steps.map((s) => (
            <li key={s.label} className="flex gap-3 py-3.5">
              <span className={`mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${MARK[s.state].className}`}>
                <span aria-hidden>{MARK[s.state].mark}</span>
                <span className="sr-only">{MARK[s.state].say}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px] font-medium">{s.label}</span>
                  {s.at && <span className="shrink-0 text-[13px] tabular-nums text-[#a5a2bd]">{parisTime(s.at)}</span>}
                </span>
                {s.detail && <span className="mt-0.5 block break-words text-[13px] text-[#a5a2bd]">{s.detail}</span>}
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <div className="mt-5">
        <CopyButton text={claudeSummary(profile, steps, errors)}>Copier le résumé pour Claude</CopyButton>
        <p className="mt-2 text-[13px] text-[#a5a2bd]">Sans son email.</p>
      </div>

      <div className="mt-3 rounded-[20px] border border-[#211f36] bg-[#12111f] px-4 divide-y divide-[#211f36]">
        <Fold title="Erreurs" hint={events ? String(errors.length) : "?"}>
          {errors.length === 0 && <p className="text-[14px] text-[#a5a2bd]">{events ? "Aucune sur 60 jours." : "PostHog indisponible."}</p>}
          <ul className="divide-y divide-[#211f36]">
            {errors.slice(0, 15).map((e, i) => (
              <li key={i} className="py-3">
                <span className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span>{eventLabel(e.event)}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-[#a5a2bd]">{parisTime(e.at)}</span>
                </span>
                <span className="mt-0.5 block break-words text-[13px] text-[#a5a2bd]">
                  {shortError(e.error ?? e.details.map(([k, v]) => `${k} : ${v}`).join(" · "))}
                </span>
              </li>
            ))}
          </ul>
        </Fold>
        <Fold title="Paiements" hint={charges ? String(charges.length) : "?"}>
          {!charges?.length && <p className="text-[14px] text-[#a5a2bd]">{charges ? "Aucun paiement." : "Stripe indisponible."}</p>}
          <ul className="divide-y divide-[#211f36]">
            {charges?.map((c) => (
              <li key={c.id} className="flex items-baseline justify-between gap-3 py-3 text-[14px]">
                <span className="tabular-nums text-[#a5a2bd]">{parisTime(new Date(c.created * 1000))}</span>
                <span className={c.status === "failed" ? "text-[#ff8fa3]" : ""}>
                  {c.amount_refunded >= c.amount && c.amount > 0 ? "Remboursé" : c.amount_refunded > 0 ? "Remboursé en partie" : (CHARGE[c.status] ?? c.status)}
                </span>
                <span className="font-medium tabular-nums">{eur(c.amount / 100, true)}</span>
              </li>
            ))}
          </ul>
        </Fold>
        <Fold title="Tout ce qu'il a fait" hint={events ? `${events.length} actions` : "?"}>
          {!events?.length && <p className="text-[14px] text-[#a5a2bd]">{events ? "Rien sur 60 jours." : "PostHog indisponible."}</p>}
          <ol className="divide-y divide-[#211f36]">
            {events?.slice(0, 100).map((e, i) => (
              <li key={i} className="flex gap-3 py-2.5 text-[13px]">
                <span className="w-22 shrink-0 tabular-nums text-[#a5a2bd]">{parisTime(e.at)}</span>
                <span className="min-w-0 flex-1">
                  <span className={isErrorEvent(e) ? "text-[#ff8fa3]" : ""}>{eventLabel(e.event)}</span>
                  {e.url && <span className="block truncate text-[#a5a2bd]">{pagePath(e.url)?.split("?")[0]}</span>}
                </span>
              </li>
            ))}
          </ol>
        </Fold>
      </div>
    </Shell>
  );
}

function Fold({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex h-14 cursor-pointer list-none items-center gap-3 text-[15px] [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{title}</span>
        <span className="text-[13px] tabular-nums text-[#a5a2bd]">{hint}</span>
        <ChevronRight className="size-5 text-[#a5a2bd] transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden />
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

function Shell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Screen>
      <Link href="/admin/clients" className="-ml-1.5 -mt-2 inline-flex h-11 items-center text-[15px] font-medium text-[#a99dff]">
        <ChevronLeft className="size-5" aria-hidden /> Clients
      </Link>
      <h1 className="mt-1 break-words text-[24px] font-semibold leading-tight tracking-tight">{title}</h1>
      <p className="mt-1 text-[15px] text-[#a5a2bd]">{subtitle}</p>
      {children}
    </Screen>
  );
}
