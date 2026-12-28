"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, ChartColumn, ChartLine } from "lucide-react";
import type { Money, Profit, Site, Visits } from "@/lib/admin/data";
import { spent } from "@/lib/admin/expenses";
import { dayAt, daysAt, eur, int, parisClock, parisTimeOfDay, pct } from "@/lib/admin/format";
import { OPENS_ON } from "@/lib/admin/parts";
import { isOneDay, type PeriodKey } from "@/lib/admin/periods";
import type { Priority } from "@/lib/admin/priority";
import { covered, coveredRange, perThousand } from "@/lib/admin/recap";
import type { TikTok } from "@/lib/admin/tiktok";
import { Chart, Spark } from "./chart";
import { Periods } from "./periods";
import { appear, card, Choice, Failure, list, Pending, PendingFigures, Row, Section, Title, Top, Trend } from "./ui";
import { usePart } from "./use-part";

type Shown = "revenue" | "payments" | "views";
const NAMES: Record<Shown, string> = { revenue: "Revenu", payments: "Ventes", views: "Vues" };
const KINDS = [
  { key: "line", label: <ChartLine className="size-4" aria-hidden />, name: "Courbe" },
  { key: "bars", label: <ChartColumn className="size-4" aria-hidden />, name: "Barres" },
] as const;
const BEFORE: Record<PeriodKey, string> = {
  today: "Comparé à hier à la même heure",
  yesterday: "Comparé à la veille",
  "7d": "Comparé aux 7 jours d'avant",
  "30d": "Comparé aux 30 jours d'avant",
  "90d": "Comparé aux 90 jours d'avant",
};

const NONE = "–";
const hour = (h: number) => `${String(h).padStart(2, "0")}h`;
const lower = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);
const many = (n: number, one: string, more: string) => `${int(n)} ${n > 1 ? more : one}`;
const each = (total: number, by: number) => (by ? total / by : 0);

export function Home({ hello }: { hello: string }) {
  const [period, setPeriod] = useState<PeriodKey>(OPENS_ON.money);
  const money = usePart<Money>("money", period);
  const tiktok = usePart<TikTok>("tiktok", period);
  const profit = usePart<Profit>("profit", period);
  const visits = usePart<Visits>("visits", period);
  // Always over 7 days: a single day has too few people to judge a step.
  const site = usePart<Site>("site", "7d");
  const all = [money, tiktok, profit, visits, site];
  const { data } = money;

  return (
    <>
      <Top
        title={
          <>
            <Title>{hello}</Title>
            <p className="mt-1 px-1 text-[13px] text-[#6f5a64] md:px-0">{BEFORE[period]}</p>
          </>
        }
      >
        <Periods value={period} onChange={setPeriod} loading={all.some((p) => p.loading)} onReload={() => all.forEach((p) => p.reload())} />
      </Top>

      {money.error && <Failure what="Argent" why={money.error} />}
      {tiktok.error && <Failure what="Vues TikTok" why={tiktok.error} />}
      {profit.error && <Failure what="Rentabilité" why={profit.error} />}
      {visits.error && <Failure what="Visites" why={visits.error} />}

      {!data && !money.error && <PendingFigures line />}
      {(data || money.error) && <Essentials key={`top ${period}`} period={period} money={data} tiktok={tiktok.data} waiting={tiktok.loading} />}

      <div className="grid gap-x-3 lg:grid-cols-3">
        {!money.data || !profit.data ? (
          !(money.error || profit.error) && <Pending height={290} />
        ) : (
          <Profitability money={money.data} profit={profit.data} tiktok={tiktok.data} oneDay={isOneDay(period)} />
        )}
        {visits.data ? <Visitors data={visits.data} /> : !visits.error && <Pending height={290} />}
        {data ? <Subscribers data={data} /> : !money.error && <Pending height={290} />}
      </div>

      {site.data?.priority && <Focus priority={site.data.priority} />}

      {!data && !money.error && <Pending height={400} />}
      {data && (
        <div key={`more ${period}`} className={`grid gap-x-3 md:grid-cols-2 xl:grid-cols-4 ${appear}`}>
          <Curve period={period} data={data} tiktok={tiktok.data} />
          {tiktok.data && tiktok.data.gainedBy.length > 0 && <ByAccount data={tiktok.data} />}
          {data.latest.length > 0 && <Latest data={data} />}
        </div>
      )}
    </>
  );
}

/** The four figures to read first. */
function Essentials({ period, money, tiktok, waiting }: { period: PeriodKey; money: Money | null; tiktok: TikTok | null; waiting: boolean }) {
  const oneDay = isOneDay(period);
  const days = tiktok && covered(tiktok.gainedLine);
  const rpm = money && perThousand(revenueByDay(money, oneDay), days);
  const views = days ? tiktok.gainedLine.slice(days.from, days.to + 1).map((v) => v ?? 0) : [];
  // The readings started after the period did: say from when.
  const late = tiktok?.gainedSince ? `Depuis le ${dayAt(Date.parse(tiktok.gainedSince) / 1000, 0)}` : null;
  const guess = tiktok?.estimated && (oneDay ? "Estimation, pas de relevé ce jour-là" : `Estimées ${daysAt(tiktok.start, tiktok.estimated)}`);
  const none = waiting ? "Chargement…" : period === "today" ? "Pas encore de relevé aujourd'hui" : "Pas de relevé sur la période";

  return (
    <div className={`mt-3 grid grid-cols-2 overflow-hidden md:grid-cols-4 ${card} ${appear}`}>
      <Big
        label="Revenu"
        value={money ? eur(money.now.revenue) : NONE}
        trend={money && <Trend now={money.now.revenue} before={money.before.revenue} />}
        note={money ? `Panier moyen ${eur(each(money.now.revenue, money.now.payments), true)}` : ""}
        line={money?.line.map((p) => p.revenue)}
        color="#d63a76"
      />
      <Big
        label="Ventes"
        value={money ? int(money.now.payments) : NONE}
        trend={money && <Trend now={money.now.payments} before={money.before.payments} />}
        note={money ? `Dont ${many(money.now.started, "nouvel abonné", "nouveaux abonnés")}` : ""}
        line={money?.line.map((p) => p.payments)}
        color="#a4527a"
      />
      <Big
        label="Vues TikTok"
        value={days ? int(days.views) : NONE}
        note={!days ? none : (guess ?? late ?? (period === "today" && tiktok?.readAt ? `Relevé de ${parisTimeOfDay(new Date(tiktok.readAt))}` : oneDay ? "Toutes vidéos" : `${int(days.views / (days.to - days.from + 1))} par jour`))}
        line={views}
        color="#e57fa6"
      />
      <Big label="RPM" value={rpm == null ? NONE : eur(rpm, true)} note={rpm == null ? none : guess ? `Pour 1 000 vues${oneDay ? "" : ", en partie"} estimées` : late ? `Pour 1 000 vues, ${lower(late)}` : "Revenu pour 1 000 vues"} />
    </div>
  );
}

/** One amount per day, as the views are counted: a single day is cut in slices of 2 hours in the money. */
const revenueByDay = (money: Money, oneDay: boolean) => (oneDay ? [money.now.revenue] : money.line.map((p) => p.revenue));

function Big({ label, value, trend, note, line = [], color }: { label: string; value: string; trend?: ReactNode; note: string; line?: number[]; color?: string }) {
  return (
    <div className="flex min-w-0 flex-col border-[#f1e0e7] p-4 max-md:odd:border-r max-md:[&:nth-child(n+3)]:border-t md:border-l md:first:border-l-0">
      <p className="text-[13px] text-[#6f5a64]">{label}</p>
      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[28px] font-semibold leading-tight tracking-[-0.02em] tabular-nums md:text-[32px]">
        {value} {trend}
      </p>
      <p className="mt-0.5 text-[13px] leading-snug text-[#6f5a64]">{note}</p>
      {color && line.length > 1 && (
        <div className="mt-auto pt-2">
          <Spark values={line} color={color} />
        </div>
      )}
    </div>
  );
}

/** One line of a block: what it is, how it is counted, the figure. */
function Line({ label, note, value, trend, color = "" }: { label: string; note?: ReactNode; value: string; trend?: ReactNode; color?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="min-w-0">
        <span className="block text-[14px]">{label}</span>
        {note && <span className="block text-[13px] leading-snug text-[#6f5a64]">{note}</span>}
      </dt>
      <dd className="shrink-0 text-right">
        <span className={`block text-[18px] font-semibold tabular-nums ${color}`}>{value}</span>
        {trend}
      </dd>
    </div>
  );
}

function Profitability({ money, profit, tiktok, oneDay }: { money: Money; profit: Profit; tiktok: TikTok | null; oneDay: boolean }) {
  const { total, clients } = spent(profit.expenses, profit.range);
  const left = profit.revenue - profit.stripe - total;
  const days = tiktok && covered(tiktok.gainedLine);
  const perDay = days && (oneDay ? spent(profit.expenses, profit.range).clients : spent(profit.expenses, coveredRange(money.start, days)).clients);
  const cpm = days?.views && perDay ? (perDay / days.views) * 1000 : null;
  const empty = profit.expenses.length === 0;
  const noAds = empty ? "Aucune dépense saisie" : "Ni pub ni clippeur sur la période";
  return (
    <Section title="Rentabilité">
      <dl className={`${list} ${appear}`}>
        <Line
          label="Bénéfice"
          note={empty ? <Link href="/admin/depenses" className="font-medium text-[#b3245b]">Saisis tes dépenses pour le vrai chiffre</Link> : `Après ${eur(total)} de dépenses et ${eur(profit.stripe)} de frais Stripe`}
          value={eur(left)}
          color={left < 0 ? "text-[#b3382c]" : "text-[#1c7350]"}
        />
        <Line label="ROAS" note={clients ? `${eur(profit.revenue)} pour ${eur(clients)} de pub et clippeurs` : noAds} value={clients ? `${(profit.revenue / clients).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}×` : NONE} />
        <Line label="Coût par nouveau client" note={clients ? many(profit.started, "nouveau client", "nouveaux clients") : noAds} value={clients && profit.started ? eur(clients / profit.started, true) : NONE} />
        <Line label="CPM" note={cpm != null ? `Pub et clippeurs pour 1 000 vues${tiktok?.estimated ? `${oneDay ? "" : ", en partie"} estimées` : ""}` : clients ? "Pas de vues relevées" : noAds} value={cpm == null ? NONE : eur(cpm, true)} />
      </dl>
    </Section>
  );
}

function Visitors({ data: { now, before } }: { data: Visits }) {
  const share = (n: number, of: number, what: string) => (of ? `${pct(n / of, 1)} ${what}` : undefined);
  return (
    <Section title="Site">
      <dl className={`${list} ${appear}`}>
        <Line label="Visiteurs" value={int(now.visitors)} trend={<Trend now={now.visitors} before={before.visitors} />} />
        <Line label="Inscriptions" note={share(now.signups, now.visitors, "des visiteurs")} value={int(now.signups)} trend={<Trend now={now.signups} before={before.signups} />} />
        <Line label="Voient les prix" note={share(now.prices, now.visitors, "des visiteurs")} value={int(now.prices)} trend={<Trend now={now.prices} before={before.prices} />} />
        <Line
          label="Taux de closing"
          note={`${many(now.paid, "achat", "achats")} sur ${int(now.prices)} qui voient les prix`}
          value={now.prices ? pct(now.paid / now.prices, 1) : NONE}
          trend={now.prices > 0 && before.prices > 0 && <Trend now={now.paid / now.prices} before={before.paid / before.prices} />}
        />
      </dl>
    </Section>
  );
}

function Subscribers({ data }: { data: Money }) {
  const { week, month } = data.renewals;
  return (
    <Section title="Abonnements">
      <dl className={`${list} ${appear}`}>
        <Line label="Revenu par mois (MRR)" note={data.leaving ? "Sans ceux qui vont partir" : undefined} value={eur(data.perMonth)} />
        <Line
          label="Abonnés actifs"
          note={[data.leaving && `${int(data.leaving)} vont partir`, data.late && `${int(data.late)} en retard de paiement en plus`].filter(Boolean).join(", ")}
          value={int(data.active)}
        />
        <Line label="Arrivés et partis" note="Sur la période" value={`+${int(data.now.started)} / −${int(data.now.ended)}`} />
        <Line label="Renouvellements à venir" note={`${eur(week.amount)} sous 7 jours. Avant échecs de paiement`} value={eur(month.amount)} trend={<span className="text-[13px] text-[#6f5a64]">sous 30 jours</span>} />
      </dl>
    </Section>
  );
}

/** The one thing to work on. */
function Focus({ priority }: { priority: Priority }) {
  const { kind, from, to, rate, before, people, action } = priority;
  return (
    <section className={`${appear} mt-3 rounded-2xl border border-[#f5c6d8] bg-[#fde8f0] px-4 py-3 md:flex md:items-center md:justify-between md:gap-6`}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold leading-snug">
          <span className="text-[#b3245b]">{kind === "drop" ? "Priorité, en baisse :" : "Priorité :"}</span> {pct(rate)} de ceux qui {lower(from)} {lower(to)}
          {before != null && <span className="font-normal text-[#6f5a64]">, contre {pct(before)} avant</span>}
        </h2>
        <p className="mt-0.5 text-[13px] leading-relaxed text-[#503d46]">
          {kind === "drop" ? `Environ ${many(people, "personne perdue", "personnes perdues")} en 7 jours. ` : `${many(people, "personne s'arrête", "personnes s'arrêtent")} là en 7 jours. `}
          {action}
        </p>
      </div>
      <Link href="/admin/site" className="inline-flex h-11 shrink-0 items-center gap-1.5 text-[14px] font-semibold text-[#b3245b] md:h-9">
        Voir le détail <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

function Curve({ period, data, tiktok }: { period: PeriodKey; data: Money; tiktok: TikTok | null }) {
  const [wanted, setShow] = useState<Shown>("revenue");
  const [kind, setKind] = useState<"line" | "bars">("line");
  const oneDay = isOneDay(period);
  // The views are known per day, not per hour.
  const known = tiktok && !oneDay ? covered(tiktok.gainedLine) : null;
  // A single day is not a curve.
  const days = known && known.to > known.from ? known : null;
  const show = wanted === "views" && !days ? "revenue" : wanted;
  const options = (["revenue", "payments", ...(days ? ["views" as const] : [])] as const).map((key) => ({ key, label: NAMES[key] }));

  const first = show === "views" && days ? days.from : 0;
  const read = days && tiktok ? tiktok.gainedLine.slice(days.from, days.to + 1) : [];
  // By index on the axis, which starts at the first day read.
  const guess = show === "views" && days && tiktok?.estimated ? { from: tiktok.estimated.from - days.from, to: tiktok.estimated.to - days.from } : null;
  const values = show === "views" ? read.map((v) => v ?? 0) : data.line.map((p) => p[show]);
  const label = (i: number) => {
    if (oneDay) return `${hour(i * 2)} à ${hour(i * 2 + 2)}`;
    return `${dayAt(data.start, first + i)}${show === "views" && read[i] == null ? ", pas de relevé" : guess && i >= guess.from && i <= guess.to ? ", estimé" : ""}`;
  };
  return (
    <section className={`mt-3 p-4 md:col-span-2 ${card}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold">{NAMES[show]}</h2>
          <p className="text-[13px] text-[#6f5a64]">
            {oneDay ? "Par tranche de 2 h" : "Par jour"}
            {show === "revenue" && ", avant frais Stripe"}
            {show === "views" && ", toutes vidéos"}
          </p>
          {guess && (
            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#6f5a64]">
              <span className="size-3 shrink-0 rounded-[3px] border border-[#e8cfd9] bg-[#fcf3f6]" aria-hidden />
              Zone rosée : jours estimés, aucun relevé {daysAt(data.start, { from: days!.from + guess.from, to: days!.from + guess.to })}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Choice label="Chiffre affiché" options={options} value={show} onChange={setShow} />
          <Choice label="Forme du graphique" options={KINDS} value={kind} onChange={setKind} />
        </div>
      </div>
      <Chart
        key={show}
        values={values}
        slots={oneDay ? 12 : values.length}
        ticks={oneDay ? 12 : 4}
        kind={kind}
        tall
        estimated={guess}
        name={NAMES[show]}
        label={label}
        tick={(i) => (oneDay ? (i % 2 ? "" : hour(i * 2)) : dayAt(data.start, first + i))}
        format={show === "revenue" ? (n) => eur(n, true) : int}
      />
    </section>
  );
}

function ByAccount({ data }: { data: TikTok }) {
  return (
    <Section title="Vues par compte">
      <div className={list}>
        {data.gainedBy.map((a) => {
          const read = data.accounts.find((x) => x.account === a.account);
          const posted = read?.posted ?? 0;
          return <Row key={a.account} label={a.account} sub={posted ? `${many(posted, "vidéo postée", "vidéos postées")}` : read ? "Rien posté" : "Plus relevé"} value={int(a.views)} />;
        })}
      </div>
    </Section>
  );
}

function Latest({ data }: { data: Money }) {
  return (
    <Section title="Derniers paiements">
      <div className={list}>
        {data.latest.map((p) => (
          <Row key={p.id} label={p.who ?? "Sans email"} sub={parisClock(p.at)} value={eur(p.amount, true)} side={p.refunded ? "Remboursé" : undefined} />
        ))}
      </div>
    </Section>
  );
}
