"use client";

import { useState, type ReactNode } from "react";
import type { Details, Site } from "@/lib/admin/data";
import { dayAt, int, pct, speed } from "@/lib/admin/format";
import { OPENS_ON } from "@/lib/admin/parts";
import type { PeriodKey } from "@/lib/admin/periods";
import { funnelSteps, SLOW } from "@/lib/admin/site";
import { Chart } from "../chart";
import { Periods } from "../periods";
import { OnboardingSteps } from "./onboarding-steps";
import { appear, card, Failure, list, Pending, pair, Row, Section, Title, Top, Trend } from "../ui";
import { usePart } from "../use-part";

export function SiteView() {
  const [period, setPeriod] = useState<PeriodKey>(OPENS_ON.site);
  const site = usePart<Site>("site", period);
  const details = usePart<Details>("details", period);
  const { data } = site;

  return (
    <>
      <Top title={<Title>Site</Title>}>
        <Periods
          value={period}
          onChange={setPeriod}
          loading={site.loading || details.loading}
          onReload={() => {
            site.reload();
            details.reload();
          }}
          only={["7d", "30d", "90d"]}
        />
      </Top>

      {site.error && <Failure what="Visites" why={site.error} />}
      {!data && !site.error && <Pending height={400} />}
      {!data && !site.error && <Pending height={330} />}
      {data && (
        <div key={period} className={`${pair} ${appear}`}>
          <section className={`mt-3 p-4 ${card}`}>
            <h2 className="text-[16px] font-semibold">Visiteurs</h2>
            <p className="text-[13px] text-[#6f5a64]">Par jour</p>
            <div className="mt-2 flex items-center gap-3">
              <p className="text-[32px] font-bold leading-tight tracking-tight tabular-nums">{int(data.funnel.visitors)}</p>
              <Trend now={data.funnel.visitors} before={data.visitorsBefore} />
            </div>
            <Chart values={data.line} slots={data.line.length} ticks={4} kind="line" name="Visiteurs" label={(i) => dayAt(data.start, i)} tick={(i) => dayAt(data.start, i)} format={int} />
          </section>

          <Section title="De la visite à l'achat">
            <Funnel steps={funnelSteps(data.funnel)} />
          </Section>

          {!details.data && !details.error && <Pending height={420} />}
          {details.data && details.data.onboarding.screens[0].people > 0 && (
            <div className={appear}>
              <Section title="Onboarding, écran par écran">
                <OnboardingSteps data={details.data.onboarding} />
              </Section>
            </div>
          )}

          {data.fixes.length > 0 && (
            <Section title="À corriger">
              <div className={list}>
                {data.fixes.map((f) => (
                  <Row key={f.label} label={f.label} value={f.value} />
                ))}
              </div>
            </Section>
          )}
        </div>
      )}

      {details.error && <Failure what="Onboarding, raisons et bugs" why={details.error} />}
      <div className={pair}>
        {(data || site.error) && details.data && (
          <div className="contents">
            {details.data.exits.reasons.length > 0 && (
              <Section title="Pourquoi ils ne paient pas">
                <Short>
                  {details.data.exits.reasons.map((r) => (
                    <Row key={r.label} label={r.label} value={int(r.people)} />
                  ))}
                </Short>
              </Section>
            )}
            {details.data.cancels.reasons.length > 0 && (
              <Section title="Pourquoi ils résilient">
                <Short>
                  {details.data.cancels.reasons.map((r) => (
                    <Row key={r.label} label={r.label} value={int(r.people)} />
                  ))}
                </Short>
              </Section>
            )}
            {details.data.problems.length > 0 && (
              <Section title="Bugs">
                <Short>
                  {details.data.problems.map((p) => (
                    <Row key={`${p.kind}${p.page}${p.label}`} label={p.label} sub={p.page} value={int(p.people)} side="pers." />
                  ))}
                </Short>
              </Section>
            )}
          </div>
        )}

        {data && data.pages.length > 0 && (
          <Section title="Pages">
            <Short>
              {data.pages.map((p) => (
                <Row
                  key={p.path}
                  label={p.name}
                  sub={p.lcp == null ? undefined : <span className={p.lcp > SLOW.lcp ? "text-[#b3382c]" : ""}>S&apos;affiche en {speed(p.lcp)}</span>}
                  value={int(p.people)}
                  side="visiteurs"
                />
              ))}
            </Short>
          </Section>
        )}
      </div>
    </>
  );
}

/** The first three lines, the rest on demand. */
function Short({ children }: { children: ReactNode[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={list}>
      {open ? children : children.slice(0, 3)}
      {children.length > 3 && (
        <button type="button" onClick={() => setOpen(!open)} className="h-12 w-full text-left text-[15px] font-medium text-[#b3245b]">
          {open ? "Réduire" : `Tout voir (${children.length})`}
        </button>
      )}
    </div>
  );
}

/** People at each step; the biggest losses in red. */
function Funnel({ steps }: { steps: { label: string; people: number }[] }) {
  const top = steps[0].people || 1;
  const lost = steps.map((s, i) => (i > 0 && steps[i - 1].people > 0 ? 1 - s.people / steps[i - 1].people : 0));
  const worst = Math.max(...lost);
  return (
    <ol className="mb-4 mt-3 space-y-4">
      {steps.map((s, i) => (
        <li key={s.label}>
          <div className="flex items-baseline gap-3 text-[15px]">
            <span className="flex-1">{s.label}</span>
            {lost[i] >= 0.05 && (
              <span className={`text-[13px] tabular-nums ${lost[i] > worst - 0.1 ? "font-medium text-[#b3382c]" : "text-[#6f5a64]"}`}>−{pct(lost[i])}</span>
            )}
            <span className="w-14 text-right font-semibold tabular-nums">{int(s.people)}</span>
          </div>
          <div className="mt-2 h-2.5 rounded-full bg-[#f6e9ee]">
            <div className="h-full rounded-full bg-[#d63a76]" style={{ width: `${Math.max((s.people / top) * 100, s.people ? 1.5 : 0)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
