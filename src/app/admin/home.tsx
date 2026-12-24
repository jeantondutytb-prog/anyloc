"use client";

import { useState, type ReactNode } from "react";
import { ChartColumn, ChartLine, CircleHelp, CreditCard, ShoppingCart, UserCheck, UserMinus, UserPlus, Users, Wallet, type LucideIcon } from "lucide-react";
import type { Money } from "@/lib/admin/data";
import { dayAt, eur, int, parisClock } from "@/lib/admin/format";
import { isOneDay, type PeriodKey } from "@/lib/admin/periods";
import { Chart } from "./chart";
import { Periods } from "./periods";
import { card, Choice, Failure, list, Pending, Row, Section, Title, Trend } from "./ui";
import { usePart } from "./use-part";

const SHOW = [
  { key: "revenue", label: "Revenu" },
  { key: "payments", label: "Ventes" },
] as const;
const KINDS = [
  { key: "line", label: <ChartLine className="size-4" aria-hidden />, name: "Courbe" },
  { key: "bars", label: <ChartColumn className="size-4" aria-hidden />, name: "Barres" },
] as const;

const hour = (h: number) => `${String(h).padStart(2, "0")}h`;
const each = (total: number, by: number) => (by ? total / by : 0);

export function Home({ hello }: { hello: string }) {
  const [period, setPeriod] = useState<PeriodKey>("today");
  const [show, setShow] = useState<"revenue" | "payments">("revenue");
  const [kind, setKind] = useState<"line" | "bars">("line");
  const { data, error, reload } = usePart<Money>("money", period);
  const day = isOneDay(period);

  return (
    <>
      <Title>
        {hello} <span className="ml-1">👋</span>
      </Title>
      <Periods value={period} onChange={setPeriod} onReload={reload} />

      {error && <Failure what="Argent" why={error} />}
      {!data && !error && <Pending height={430} />}
      {data && (
        <>
          <section className={`mt-3 p-4 md:p-6 ${card}`}>
            <span className="flex size-10 items-center justify-center rounded-full bg-[#5a45df] text-white">
              <CreditCard className="size-5" aria-hidden />
            </span>
            <h2 className="mt-3 text-[16px] font-semibold">{show === "revenue" ? "Revenu" : "Ventes"}</h2>
            <p className="text-[13px] text-[#a5a2bd]">{day ? "Par tranche de 2 h" : "Par jour"}, avant frais Stripe</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-[32px] font-bold leading-tight tracking-tight tabular-nums">{show === "revenue" ? eur(data.now.revenue, true) : int(data.now.payments)}</p>
              <Trend now={data.now[show]} before={data.before[show]} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <Choice label="Chiffre affiché" options={SHOW} value={show} onChange={setShow} />
              <Choice label="Forme du graphique" options={KINDS} value={kind} onChange={setKind} />
            </div>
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

          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
            <Tile
              label="Revenu / client"
              help="Le revenu divisé par le nombre de clients qui ont payé."
              icon={Wallet}
              color="bg-[#4fae6a]"
              value={eur(each(data.now.revenue, data.now.payers), true)}
              trend={<Trend now={each(data.now.revenue, data.now.payers)} before={each(data.before.revenue, data.before.payers)} />}
            />
            <Tile
              label="Panier moyen"
              help="Le revenu divisé par le nombre de paiements."
              icon={ShoppingCart}
              color="bg-[#5a45df]"
              value={eur(each(data.now.revenue, data.now.payments), true)}
              trend={<Trend now={each(data.now.revenue, data.now.payments)} before={each(data.before.revenue, data.before.payments)} />}
            />
            <Tile
              label="Clients payants"
              help="Chaque client compte une seule fois, renouvellements compris."
              icon={UserCheck}
              color="bg-[#e08a3c]"
              value={int(data.now.payers)}
              trend={<Trend now={data.now.payers} before={data.before.payers} />}
            />
            <Tile
              label="Nouveaux abonnés"
              help="Les abonnements commencés sur la période."
              icon={UserPlus}
              color="bg-[#a04fd8]"
              value={int(data.now.started)}
              trend={<Trend now={data.now.started} before={data.before.started} />}
            />
            <Tile
              label="Abonnés actifs"
              help="En ce moment, quelle que soit la période choisie."
              icon={Users}
              color="bg-[#2f86d6]"
              value={int(data.active)}
              trend={<span className="text-[13px] tabular-nums text-[#a5a2bd]">{eur(data.perMonth)} par mois</span>}
            />
            <Tile
              label="Abonnés partis"
              help="Les abonnements annulés sur la période."
              icon={UserMinus}
              color="bg-[#d4506c]"
              value={int(data.now.ended)}
              trend={<Trend now={data.now.ended} before={data.before.ended} good="down" />}
            />
          </div>

          {data.latest.length > 0 && (
            <Section title="Derniers paiements">
              <div className={list}>
                {data.latest.map((p) => (
                  <Row key={p.id} label={p.who ?? "Sans email"} sub={parisClock(p.at)} value={eur(p.amount, true)} side={p.refunded ? "Remboursé" : undefined} />
                ))}
              </div>
            </Section>
          )}
        </>
      )}
    </>
  );
}

function Tile({ label, help, icon: Icon, color, value, trend }: { label: string; help: string; icon: LucideIcon; color: string; value: string; trend: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`flex min-w-0 flex-col p-4 ${card}`}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 min-w-0 items-start gap-1.5 text-left text-[14px] font-medium leading-snug">
          <span>{label}</span>
          <CircleHelp className="mt-0.5 size-3.5 shrink-0 text-[#a5a2bd]" aria-label="Explication" />
        </button>
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-white ${color}`}>
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-[24px] font-bold tracking-tight tabular-nums">{value}</p>
      <div className="mt-2 min-h-6">{trend}</div>
      {open && <p className="mt-2 text-[13px] leading-snug text-[#a5a2bd]">{help}</p>}
    </section>
  );
}
