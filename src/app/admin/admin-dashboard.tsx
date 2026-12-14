"use client";

import { useEffect, useState } from "react";
import type { AdminMetrics } from "@/lib/admin-metrics";
import { MetricCard } from "./metric-card";
import { RevenueChart } from "./revenue-chart";
import { FunnelBars } from "./funnel-bars";

const PERIODS = [
  { key: "today", label: "Auj." },
  { key: "yesterday", label: "Hier" },
  { key: "week", label: "7j" },
  { key: "30d", label: "30j" },
  { key: "90d", label: "90j" },
] as const;

function formatEur(n: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

function formatEurDecimal(n: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(n);
}

function formatNum(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n);
}

function Skeleton({ h }: { h: string }) {
  return (
    <div
      className="animate-pulse rounded-xl bg-zinc-900/60"
      style={{ height: h }}
    />
  );
}

export function AdminDashboard({ userName }: { userName?: string }) {
  const [period, setPeriod] = useState("today");
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [fetchKey, setFetchKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetch(`/api/admin/metrics?period=${period}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setMetrics(data);
        setLastUpdated(
          new Date().toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
        setError(null);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Erreur inconnue");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [period, fetchKey]);

  return (
    <div className="mx-auto max-w-lg px-4 pb-12 pt-[env(safe-area-inset-top,20px)] sm:max-w-xl">
      {/* Header row */}
      <div className="mb-5 flex items-center justify-between">
        <h1 className="text-lg font-semibold text-white">
          {userName ? `Bonjour ${userName}` : "Anyloc"}
        </h1>
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-[11px] tabular-nums text-zinc-600">
              {lastUpdated}
            </span>
          )}
          <button
            onClick={() => {
              setLoading(true);
              setFetchKey((k) => k + 1);
            }}
            className="text-zinc-500 transition-colors active:text-white"
            aria-label="Rafraichir"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M21 12a9 9 0 1 1-2.63-6.37" strokeLinecap="round" />
              <path
                d="M21 3v6h-6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Period selector */}
      <div className="mb-5 flex gap-1">
        {PERIODS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => {
              setLoading(true);
              setPeriod(key);
            }}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
              period === key
                ? "bg-white text-black"
                : "text-zinc-500 active:text-zinc-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-950/40 px-3 py-2.5 text-[13px] text-red-400">
          {error}
        </div>
      )}

      {loading && !metrics ? (
        <div className="space-y-3">
          <Skeleton h="180px" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton h="72px" />
            <Skeleton h="72px" />
            <Skeleton h="72px" />
            <Skeleton h="72px" />
          </div>
        </div>
      ) : metrics ? (
        <div className="space-y-3">
          {/* Revenue hero */}
          <div className="rounded-xl bg-zinc-900/80 px-4 py-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-zinc-500">
                Revenu
              </span>
              <span className="text-[11px] tabular-nums text-zinc-600">
                MRR {formatEurDecimal(metrics.mrr)}
              </span>
            </div>
            <p className="mt-1 text-[32px] font-semibold tracking-tight text-white">
              {formatEur(metrics.revenue.total)}
            </p>
            <div className="mt-3">
              <RevenueChart data={metrics.revenue.byDay} />
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-2">
            <MetricCard
              label="Abos actifs"
              value={formatNum(metrics.subscriptions.active)}
            />
            <MetricCard
              label="Nouveaux"
              value={formatNum(metrics.subscriptions.new)}
            />
            <MetricCard
              label="Resiliations"
              value={formatNum(metrics.subscriptions.churned)}
            />
            <MetricCard
              label="Utilisateurs"
              value={formatNum(metrics.users.total)}
              sub={`${formatNum(metrics.users.new)} nouveaux`}
            />
          </div>

          {/* Devices */}
          <div className="grid grid-cols-2 gap-2">
            <MetricCard
              label="iOS"
              value={formatNum(metrics.users.ios)}
            />
            <MetricCard
              label="Android"
              value={formatNum(metrics.users.android)}
            />
          </div>

          {/* Funnel */}
          {metrics.funnel.length > 0 && (
            <FunnelBars steps={metrics.funnel} />
          )}

          {/* Visitors */}
          {metrics.visitors.byDay.length > 0 && (
            <div className="rounded-xl bg-zinc-900/80 px-4 py-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[13px] font-medium text-zinc-500">
                  Visiteurs
                </span>
                <span className="text-2xl font-semibold tracking-tight text-white">
                  {formatNum(metrics.visitors.total)}
                </span>
              </div>
              <div className="mt-3">
                <RevenueChart
                  data={metrics.visitors.byDay.map((d) => ({
                    date: d.date,
                    amount: d.count,
                  }))}
                />
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
