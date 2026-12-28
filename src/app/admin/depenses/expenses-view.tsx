"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { Profit } from "@/lib/admin/data";
import { CATEGORIES, spent, type Category, type Expense } from "@/lib/admin/expenses";
import { dayAt, eur, int } from "@/lib/admin/format";
import { OPENS_ON } from "@/lib/admin/parts";
import { parisDay, type PeriodKey } from "@/lib/admin/periods";
import { Periods } from "../periods";
import { appear, card, Choice, Failure, Figure, list, PendingFigures, PendingLine, pair, Section, Title, Top } from "../ui";
import { parts, usePart } from "../use-part";
import { add, remove, stop, type Outcome } from "./actions";

const RHYTHMS = [
  { key: "once", label: "Une fois" },
  { key: "monthly", label: "Tous les mois" },
] as const;
const SHOWN = 8;

const euros = (e: Expense) => eur(e.cents / 100, true);
const day = (iso: string) => dayAt(Date.parse(iso) / 1000, 0);
const running = (e: Expense) => e.monthly && !e.endsOn;

export function ExpensesView() {
  const [period, setPeriod] = useState<PeriodKey>(OPENS_ON.profit);
  const { data, error, loading, reload } = usePart<Profit>("profit", period);
  const expenses = data?.expenses ?? [];
  const setChanged = (list: Expense[]) => parts.change<Profit>("profit", (p) => ({ ...p, expenses: list }));

  return (
    <>
      <Top
        title={
          <>
            <Title>Dépenses</Title>
            {!data && !error && <PendingLine />}
            {data && <Summary data={data} expenses={expenses} />}
          </>
        }
      >
        <Periods
          value={period}
          onChange={setPeriod}
          onReload={reload}
          loading={loading}
          only={["7d", "30d", "90d"]}
        />
      </Top>

      {error && <Failure what="Bénéfice" why={error} />}
      {!data && !error && <PendingFigures />}
      {data && (
        <div key={period} className={appear}>
          <Figures data={data} expenses={expenses} />
        </div>
      )}
      {/* Kept while the figures reload, so that nothing typed is lost. */}
      <div className={`${pair} xl:items-start`}>
        {(data || !error) && <AddForm onDone={setChanged} />}
        {expenses.length > 0 && (
          <div className={appear}>
            <ExpenseList expenses={expenses} onDone={setChanged} />
          </div>
        )}
      </div>
    </>
  );
}

type Shown = { data: Profit; expenses: Expense[] };

function Summary({ data, expenses }: Shown) {
  return (
    <p className={`${appear} mt-2.5 max-w-2xl px-1 text-[15px] leading-relaxed text-[#503d46] md:px-0`}>
      <strong className="font-semibold tabular-nums text-[#23151c]">{eur(data.revenue, true)}</strong> encaissés, moins {eur(data.stripe, true)} de frais Stripe et {eur(spent(expenses, data.range).total, true)} de dépenses.
      {expenses.length === 0 && " Rien n'est encore saisi : le vrai bénéfice est plus bas."}
    </p>
  );
}

function Figures({ data, expenses }: Shown) {
  const { total, clients } = spent(expenses, data.range);
  const profit = data.revenue - data.stripe - total;
  const each = data.started > 0 && clients > 0 ? clients / data.started : null;
  return (
    <div className={`mt-3 grid grid-cols-2 overflow-hidden md:grid-cols-4 ${card}`}>
      <Figure label="Bénéfice" value={eur(profit)} color={profit < 0 ? "text-[#b3382c]" : "text-[#1c7350]"} note="Avant impôts et cotisations" />
      <Figure label="Dépenses" value={eur(total)} />
      <Figure label="Frais Stripe" value={eur(data.stripe)} />
      <Figure
        label="Coût par nouveau client"
        value={each == null ? "–" : eur(each, true)}
        note={
          each != null
            ? `Pub et clippeurs, ${int(data.started)} ${data.started > 1 ? "nouveaux" : "nouveau"}`
            : data.started === 0
              ? "Aucun nouveau client"
              : "Ni pub ni clippeur sur la période"
        }
      />
    </div>
  );
}

// 16 px: under that, an iPhone zooms in when the field is touched.
const field = "mt-1 h-11 w-full min-w-0 rounded-xl border border-[#e8cfd9] bg-white px-3 text-[16px] text-[#23151c] placeholder:text-[#8c7581]";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 text-[13px] text-[#6f5a64]">
      {label}
      {children}
    </label>
  );
}

function AddForm({ onDone }: { onDone: (expenses: Expense[]) => void }) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => parisDay(new Date()));
  const [category, setCategory] = useState<Category>("ads");
  const [rhythm, setRhythm] = useState<"once" | "monthly">("once");
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [pending, start] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    const form = new FormData();
    for (const [key, value] of Object.entries({ label, amount, date, category, rhythm })) form.set(key, value);
    start(async () => {
      const outcome = await add(form).catch(offline);
      if ("error" in outcome) return setMessage({ text: outcome.error, bad: true });
      setMessage({ text: `${label.trim()} ajouté.`, bad: false });
      // The type, the rhythm and the date stay: several expenses are often typed in a row.
      setLabel("");
      setAmount("");
      onDone(outcome.expenses);
    });
  }

  return (
    <section className={`mt-3 p-4 ${card}`}>
      <h2 className="text-[16px] font-semibold">Ajouter une dépense</h2>
      <form onSubmit={submit} className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <div className="max-md:col-span-2">
          <Field label="Nom">
            <input className={field} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Pub TikTok" autoComplete="off" />
          </Field>
        </div>
        <Field label="Montant en euros">
          <input className={field} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="12,50" autoComplete="off" />
        </Field>
        <Field label={rhythm === "monthly" ? "Depuis le" : "Date"}>
          <input className={`${field} appearance-none`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="col-span-full flex flex-wrap items-center gap-2">
          <Choice label="Type" options={CATEGORIES} value={category} onChange={setCategory} />
          <Choice label="Rythme" options={RHYTHMS} value={rhythm} onChange={setRhythm} />
          <button type="submit" disabled={pending} className="h-11 rounded-xl bg-[#cf2e6b] px-5 text-[14px] font-semibold text-white disabled:opacity-60 max-md:w-full md:ml-auto">
            {pending ? "Ajout…" : "Ajouter"}
          </button>
        </div>
      </form>
      <p role="status" className={`text-[14px] ${message ? "mt-3" : ""} ${message?.bad ? "text-[#b3382c]" : "text-[#1c7350]"}`}>
        {message?.text}
      </p>
    </section>
  );
}

const offline = (): Outcome => ({ error: "Pas enregistré : connexion perdue ou page trop vieille. Recharge la page." });

function ExpenseList({ expenses, onDone }: { expenses: Expense[]; onDone: (expenses: Expense[]) => void }) {
  const [open, setOpen] = useState(false);
  const sorted = [...expenses.filter(running), ...expenses.filter((e) => !running(e))];
  const monthly = expenses.filter(running).reduce((sum, e) => sum + e.cents, 0) / 100;
  return (
    <Section title="Tes dépenses">
      {monthly > 0 && <p className="text-[13px] text-[#6f5a64]">{eur(monthly, true)} tous les mois, répartis jour par jour</p>}
      <div className={list}>
        {(open ? sorted : sorted.slice(0, SHOWN)).map((e) => (
          <Line key={e.id} expense={e} onDone={onDone} />
        ))}
        {sorted.length > SHOWN && (
          <button type="button" onClick={() => setOpen(!open)} className="h-12 w-full text-left text-[15px] font-medium text-[#b3245b]">
            {open ? "Réduire" : `Tout voir (${sorted.length})`}
          </button>
        )}
      </div>
    </Section>
  );
}

function when(e: Expense): string {
  if (!e.monthly) return day(e.startsOn);
  return e.endsOn ? `tous les mois, du ${day(e.startsOn)} au ${day(e.endsOn)}` : `tous les mois depuis le ${day(e.startsOn)}`;
}

function Line({ expense, onDone }: { expense: Expense; onDone: (expenses: Expense[]) => void }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (action: (id: string) => Promise<Outcome>) =>
    start(async () => {
      const outcome = await action(expense.id).catch(offline);
      if ("error" in outcome) return setError(outcome.error);
      setError(null);
      setAsking(false);
      onDone(outcome.expenses);
    });
  const type = CATEGORIES.find((c) => c.key === expense.category)?.label;

  return (
    <div className="py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-[14px]">{expense.label}</p>
          <p className="text-[13px] text-[#6f5a64]">
            {type}, {when(expense)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[14px] font-semibold tabular-nums">{euros(expense)}</p>
          <button type="button" aria-expanded={asking} onClick={() => setAsking(!asking)} className="-my-2 py-2 text-[13px] font-medium text-[#b3245b]">
            {asking ? "Annuler" : "Retirer"}
            <span className="sr-only"> {expense.label}</span>
          </button>
        </div>
      </div>
      {asking && (
        <div className="mt-2 flex flex-wrap gap-2">
          {running(expense) && <Small onClick={() => act(stop)} disabled={pending}>Arrêter aujourd&apos;hui, garder le passé</Small>}
          <Small onClick={() => act(remove)} disabled={pending} danger>Supprimer partout</Small>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-[13px] text-[#b3382c]">{error}</p>}
    </div>
  );
}

function Small({ children, onClick, disabled, danger }: { children: ReactNode; onClick: () => void; disabled: boolean; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`h-10 rounded-lg border px-3 text-[13px] font-medium disabled:opacity-60 ${danger ? "border-[#ecc4bf] text-[#b3382c]" : "border-[#e8cfd9] text-[#23151c]"}`}>
      {children}
    </button>
  );
}
