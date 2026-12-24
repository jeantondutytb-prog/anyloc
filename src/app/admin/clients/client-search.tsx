"use client";

import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { FoundClient } from "@/lib/admin/clients";
import { planName, statusLabel } from "@/lib/admin/labels";
import { list, Section } from "../ui";

export function ClientSearch({ latest }: { latest: FoundClient[] }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<FoundClient[] | null>(null);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (email.trim().length < 3) return setError("Tape au moins 3 lettres.");
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setFound(body.clients);
    } catch (e) {
      setFound(null);
      setError(e instanceof Error && e.message ? e.message : "Recherche impossible");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={search} role="search" className="relative mt-5">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-[#a5a2bd]" aria-hidden />
        <input
          type="search"
          enterKeyHint="search"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          aria-label="Chercher un email"
          placeholder="Chercher un email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (!e.target.value) setFound(null);
          }}
          className="h-12 w-full rounded-lg bg-[#1c1a2e] pl-11 pr-4 text-[16px] outline-none placeholder:text-[#a5a2bd] focus-visible:ring-2 focus-visible:ring-[#7d6cf5]"
        />
      </form>
      {error && <p role="alert" className="mt-3 text-[14px] text-[#ffb3c0]">{error}</p>}
      {busy ? (
        <p className="mt-6 text-[15px] text-[#a5a2bd]">Recherche…</p>
      ) : found ? (
        <Section title="Résultats">{found.length ? <People clients={found} /> : <p className="py-3 text-[15px] text-[#a5a2bd]">Aucun compte avec cet email.</p>}</Section>
      ) : (
        latest.length > 0 && (
          <Section title="Derniers inscrits">
            <People clients={latest} />
          </Section>
        )
      )}
    </>
  );
}

function People({ clients }: { clients: FoundClient[] }) {
  return (
    <ul className={list}>
      {clients.map((c) => (
        <li key={c.id}>
          <Link href={`/admin/client/${c.id}`} prefetch={false} className="flex items-center gap-3 py-3.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{c.email ?? "Sans email"}</span>
              <span className="block text-[13px] text-[#a5a2bd]">{[planName(c.planId), statusLabel(c.status)].filter(Boolean).join(" · ")}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-[#a5a2bd]" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
