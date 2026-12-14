"use client";

import { useEffect, useState } from "react";
import type { AdminMetrics } from "@/lib/admin-metrics";
import { MetricCard } from "./metric-card";
import { RevenueChart } from "./revenue-chart";
import { FunnelBars } from "./funnel-bars";

const PERIODS = [
  { key: "today", label: "Aujourd'hui" },
  { key: "yesterday", label: "Hier" },
  { key: "week", label: "Semaine" },
  { key: "30d", label: "30j" },
  { key: "90d", label: "90j" },
] as const;

function formatEur(n: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(n);
}

function formatNum(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n);
}

function SkeletonCard() {
  return <div className="h-[120px] animate-pulse rounded-2xl bg-zinc-800" />;
}

export function AdminDashboard() {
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
          new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
        );
        setError(null);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Erreur inconnue");
        setLoading(false);
      });

    return () => { cancelled = true; };
  }, [period, fetchKey]);

  return (
    <div className="mx-auto max-w-lg px-4 py-6 sm:max-w-2xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Bienvenue 👋</h1>
        <div className="mt-3 flex items-center gap-2">
          {lastUpdated && (
            <span className="text-xs text-zinc-500">
              Mis à jour {lastUpdated}
            </span>
          )}
          <button
            onClick={() => { setLoading(true); setFetchKey((k) => k + 1); }}
            className="ml-auto text-zinc-400 transition-colors hover:text-white"
            aria-label="Rafraîchir"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 12a9 9 0 1 1-2.63-6.37" strokeLinecap="round" />
              <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* Period pills */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {PERIODS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => { setLoading(true); setPeriod(key); }}
            className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              period === key
                ? "bg-purple-600 text-white"
                : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 rounded-xl bg-red-900/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && !metrics ? (
        <div className="space-y-4">
          <div className="h-[200px] animate-pulse rounded-2xl bg-zinc-800" />
          <div className="grid grid-cols-2 gap-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        </div>
      ) : metrics ? (
        <div className="space-y-6">
          {/* Revenue big number */}
          <div className="rounded-2xl bg-zinc-900 p-5">
            <p className="text-sm text-zinc-400">Revenu sur la période</p>
            <p className="mt-1 text-4xl font-bold text-white">
              {formatEur(metrics.revenue.total)}
            </p>
            <div className="mt-4">
              <RevenueChart data={metrics.revenue.byDay} label="Revenu par jour" />
            </div>
          </div>

          {/* KPI grid */}
          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="MRR"
              value={formatEur(metrics.mrr)}
              icon="💰"
              color="#a855f7"
            />
            <MetricCard
              label="Abos actifs"
              value={formatNum(metrics.subscriptions.active)}
              icon="✅"
              color="#22c55e"
            />
            <MetricCard
              label="Nouveaux abos"
              value={formatNum(metrics.subscriptions.new)}
              icon="🆕"
              color="#3b82f6"
            />
            <MetricCard
              label="Résiliations"
              value={formatNum(metrics.subscriptions.churned)}
              icon="❌"
              color="#ef4444"
            />
          </div>

          {/* Users grid */}
          <div>
            <h2 className="mb-3 text-lg font-semibold text-zinc-300">Utilisateurs</h2>
            <div className="grid grid-cols-2 gap-3">
              <MetricCard
                label="Total"
                value={formatNum(metrics.users.total)}
                icon="👥"
                color="#a855f7"
              />
              <MetricCard
                label="Nouveaux"
                value={formatNum(metrics.users.new)}
                icon="➕"
                color="#3b82f6"
              />
              <MetricCard
                label="iOS"
                value={formatNum(metrics.users.ios)}
                icon="🍎"
                color="#6366f1"
              />
              <MetricCard
                label="Android"
                value={formatNum(metrics.users.android)}
                icon="🤖"
                color="#22c55e"
              />
            </div>
          </div>

          {/* Funnel */}
          {metrics.funnel.length > 0 && (
            <div>
              <h2 className="mb-3 text-lg font-semibold text-zinc-300">
                Entonnoir de conversion
              </h2>
              <FunnelBars steps={metrics.funnel} />
            </div>
          )}

          {/* Visitors */}
          {metrics.visitors.byDay.length > 0 && (
            <div className="rounded-2xl bg-zinc-900 p-5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm text-zinc-400">Visiteurs</p>
                <p className="text-2xl font-bold text-white">
                  {formatNum(metrics.visitors.total)}
                </p>
              </div>
              <RevenueChart data={metrics.visitors.byDay.map((d) => ({ date: d.date, amount: d.count }))} label="Visiteurs par jour" />
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
