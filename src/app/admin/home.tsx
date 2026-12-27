"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, ChartColumn, ChartLine } from "lucide-react";
import type { Money, Site } from "@/lib/admin/data";
import { dayAt, eur, int, parisClock, pct, signedPct } from "@/lib/admin/format";
import { OPENS_ON } from "@/lib/admin/parts";
import { isOneDay, type PeriodKey } from "@/lib/admin/periods";
import type { Priority } from "@/lib/admin/priority";
import { Chart, Spark } from "./chart";
import { Periods } from "./periods";
import { appear, card, Choice, Failure, list, Pending, PendingFigures, PendingLine, Row, Section, Title, Trend } from "./ui";
import { usePart } from "./use-part";

const SHOW = [
  { key: "revenue", label: "Revenu" },
  { key: "payments", label: "Ventes" },
] as const;
const KINDS = [
  { key: "line", label: <ChartLine className="size-4" aria-hidden />, name: "Courbe" },
  { key: "bars", label: <ChartColumn className="size-4" aria-hidden />, name: "Barres" },
] as const;
const WORDS: Record<PeriodKey, { title: string; before: string }> = {
  today: { title: "Ta journée en revenus", before: "à hier à la même heure" },
  yesterday: { title: "Hier en revenus", before: "à la veille" },
  "7d": { title: "Ta semaine en revenus", before: "aux 7 jours d'avant" },
  "30d": { title: "Ton mois en revenus", before: "aux 30 jours d'avant" },
  "90d": { title: "Tes 3 mois en revenus", before: "aux 90 jours d'avant" },
};

const hour = (h: number) => `${String(h).padStart(2, "0")}h`;
const each = (total: number, by: number) => (by ? total / by : 0);
const lower = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);
const many = (n: number, one: string, more: string) => `${int(n)} ${n > 1 ? more : one}`;

/** What the curve says, in words. */
function headline(name: string, now: number, before: number) {
  if (!before) return `${name} de la période`;
  const change = now / before - 1;
  return Math.abs(change) < 0.005 ? `${name} : stable` : `${name} : ${change > 0 ? "en hausse" : "en baisse"} de ${pct(Math.abs(change))}`;
}

export function Home({ hello }: { hello: string }) {
  const [period, setPeriod] = useState<PeriodKey>(OPENS_ON.money);
  const [show, setShow] = useState<"revenue" | "payments">("revenue");
  const [kind, setKind] = useState<"line" | "bars">("line");
  const { data, error, loading, reload } = usePart<Money>("money", period);
  // Always over 7 days: a single day has too few people to judge a step.
  const site = usePart<Site>("site", "7d");
  const day = isOneDay(period);
  const words = WORDS[period];

  return (
    <>
      <p className="px-1 text-[15px] text-[#6f5a64] md:px-0">{hello}</p>
      <Title>{words.title}</Title>
      {!data && !error && <PendingLine />}
      {data && (
        <p className={`${appear} mt-2.5 max-w-2xl px-1 text-[15px] leading-relaxed text-[#503d46] md:px-0`}>
          <strong className="font-semibold tabular-nums text-[#23151c]">{eur(data.now.revenue, true)}</strong> encaissés
          {data.before.revenue > 0 && (
            <>
              , <Change now={data.now.revenue} before={data.before.revenue} /> par rapport {words.before}
            </>
          )}
          . {many(data.now.started, "nouvel abonné", "nouveaux abonnés")}, {many(data.now.ended, "parti", "partis")}.
        </p>
      )}
      <Periods
        value={period}
        onChange={setPeriod}
        loading={loading}
        onReload={() => {
          reload();
          site.reload();
        }}
      />

      {site.error && <Failure what="Priorité" why={site.error} />}
      {!site.data && !site.error && <Pending height={140} phone={270} />}
      {site.data && <Focus priority={site.data.priority} />}

      {error && <Failure what="Argent" why={error} />}
      {!data && !error && <PendingFigures line />}
      {!data && !error && <Pending height={520} />}
      {data && (
        <div key={period} className={appear}>
          <div className={`mt-3 grid grid-cols-2 overflow-hidden md:grid-cols-4 ${card}`}>
            <Figure label="Revenu" value={eur(data.now.revenue)} trend={<Trend now={data.now.revenue} before={data.before.revenue} />} line={data.line.map((p) => p.revenue)} color="#d63a76" />
            <Figure label="Ventes" value={int(data.now.payments)} trend={<Trend now={data.now.payments} before={data.before.payments} />} line={data.line.map((p) => p.payments)} color="#a4527a" />
            <Figure label="Nouveaux abonnés" value={int(data.now.started)} trend={<Trend now={data.now.started} before={data.before.started} />} line={data.startedLine} color="#e57fa6" />
            <Figure label="Abonnés partis" value={int(data.now.ended)} trend={<Trend now={data.now.ended} before={data.before.ended} good="down" />} line={data.endedLine} color="#9d6fb0" />
          </div>

          <section className={`mt-3 p-4 md:p-6 ${card}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[21px] font-medium leading-tight tracking-[-0.015em] md:text-[25px]">
                  {show === "revenue" ? headline("Revenu", data.now.revenue, data.before.revenue) : headline("Ventes", data.now.payments, data.before.payments)}
                </h2>
                <p className="mt-1 text-[13px] text-[#6f5a64]">{day ? "Par tranche de 2 h" : "Par jour"}, avant frais Stripe</p>
              </div>
              <div className="flex gap-2">
                <Choice label="Chiffre affiché" options={SHOW} value={show} onChange={setShow} />
                <Choice label="Forme du graphique" options={KINDS} value={kind} onChange={setKind} />
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-[#f1e0e7] py-3.5 md:grid-cols-4">
              <Fact label="Abonnés actifs" value={int(data.active)} note={[data.leaving && `${int(data.leaving)} vont partir`, data.late && `${int(data.late)} en retard de paiement en plus`].filter(Boolean).join(", ")} />
              <Fact label="Revenu par mois" value={eur(data.perMonth)} note={data.leaving ? "Sans ceux qui vont partir" : ""} />
              <Fact label="Panier moyen" value={eur(each(data.now.revenue, data.now.payments), true)} />
              <Fact label="Revenu par client" value={eur(each(data.now.revenue, data.now.payers), true)} />
            </dl>
            <Chart
              values={data.line.map((p) => p[show])}
              slots={day ? 12 : data.line.length}
              ticks={day ? 12 : 4}
              kind={kind}
              name={show === "revenue" ? "Revenu" : "Ventes"}
              label={(i) => (day ? `${hour(i * 2)} à ${hour(i * 2 + 2)}` : dayAt(data.start, i))}
              tick={(i) => (day ? (i % 2 ? "" : hour(i * 2)) : dayAt(data.start, i))}
              format={show === "revenue" ? (n) => eur(n, true) : int}
            />
          </section>

          {data.latest.length > 0 && (
            <Section title="Derniers paiements">
              <div className={list}>
                {data.latest.map((p) => (
                  <Row key={p.id} label={p.who ?? "Sans email"} sub={parisClock(p.at)} value={eur(p.amount, true)} side={p.refunded ? "Remboursé" : undefined} />
                ))}
              </div>
            </Section>
          )}
        </div>
      )}
    </>
  );
}

function Change({ now, before }: { now: number; before: number }) {
  const change = now / before - 1;
  if (Math.abs(change) < 0.005) return <>stable</>;
  return <span className={`font-semibold tabular-nums ${change > 0 ? "text-[#1c7350]" : "text-[#b3382c]"}`}>{signedPct(change)}</span>;
}

/** The one thing to work on, before any figure. */
function Focus({ priority }: { priority: Priority | null }) {
  if (!priority) {
    return <p className={`mt-3 p-4 text-[14px] text-[#6f5a64] md:px-6 ${card}`}>Priorité : pas assez de visiteurs sur 7 jours pour en choisir une.</p>;
  }
  const { kind, from, to, rate, before, people, action } = priority;
  return (
    <section className={`${appear} mt-3 rounded-2xl border border-[#f5c6d8] bg-[#fde8f0] p-4 md:flex md:items-center md:justify-between md:gap-8 md:p-6`}>
      <div>
        <h2 className="text-[13px] font-semibold text-[#b3245b]">{kind === "drop" ? "Ta priorité : cette étape a baissé" : "Ta priorité : rien n'a baissé, voici la plus grosse perte"}</h2>
        <p className="mt-1.5 text-[19px] font-medium leading-snug tracking-[-0.01em] md:text-[22px]">
          {pct(rate)} de ceux qui {lower(from)} {lower(to)}
          {before != null && <span className="text-[#6f5a64]">, contre {pct(before)} avant</span>}
        </p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-[#503d46]">
          {kind === "drop" ? `Environ ${many(people, "personne perdue", "personnes perdues")} en 7 jours. ` : `${many(people, "personne s'arrête", "personnes s'arrêtent")} là en 7 jours. `}
          {action}
        </p>
      </div>
      <Link href="/admin/site" className="mt-3.5 inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#cf2e6b] px-4 text-[14px] font-semibold text-white md:mt-0">
        Voir le détail <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

function Figure({ label, value, trend, line, color }: { label: string; value: string; trend: ReactNode; line: number[]; color: string }) {
  return (
    <div className="flex min-w-0 flex-col border-[#f1e0e7] p-4 max-md:odd:border-r max-md:[&:nth-child(n+3)]:border-t md:border-l md:first:border-l-0">
      <p className="text-[13px] text-[#6f5a64]">{label}</p>
      <p className="mb-2 mt-1 flex flex-wrap items-baseline gap-x-2 text-[27px] font-medium leading-tight tracking-[-0.02em] tabular-nums">
        {value} {trend}
      </p>
      <div className="mt-auto">
        <Spark values={line} color={color} />
      </div>
    </div>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-[13px] text-[#6f5a64]">{label}</dt>
      <dd className="mt-0.5 text-[16px] font-semibold tabular-nums">{value}</dd>
      {note && <dd className="mt-0.5 text-[13px] leading-snug text-[#6f5a64]">{note}</dd>}
    </div>
  );
}
