"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { House, MousePointerClick, Play, Users, Wallet } from "lucide-react";
import { parts } from "./use-part";

const PAGES = [
  { href: "/admin", label: "Accueil", icon: House, active: (path: string) => path === "/admin" },
  { href: "/admin/site", label: "Site", icon: MousePointerClick, active: (path: string) => path.startsWith("/admin/site") },
  { href: "/admin/tiktok", label: "TikTok", icon: Play, active: (path: string) => path.startsWith("/admin/tiktok") },
  { href: "/admin/clients", label: "Clients", icon: Users, active: (path: string) => path.startsWith("/admin/client") },
  { href: "/admin/depenses", label: "Dépenses", icon: Wallet, active: (path: string) => path.startsWith("/admin/depenses") },
];

/** On the left on a computer, floating at the bottom on a phone. */
export function Header() {
  const path = usePathname();
  // Once the first page has had time to ask for its own figures.
  useEffect(() => {
    const later = setTimeout(() => void parts.warm(), 1500);
    return () => clearTimeout(later);
  }, []);
  return (
    <header className="z-20 max-md:fixed max-md:inset-x-0 max-md:bottom-[max(12px,env(safe-area-inset-bottom))] max-md:flex max-md:justify-center md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:px-4 md:py-7">
      <div className="hidden items-center gap-2.5 px-2 md:flex">
        <Image src="/icon-192.png" alt="" width={32} height={32} className="rounded-lg" />
        <p className="text-[16px] font-semibold">Anyloc</p>
      </div>
      <nav
        aria-label="Admin"
        className="flex gap-1 max-md:rounded-[22px] max-md:border max-md:border-white max-md:bg-white/90 max-md:p-1.5 max-md:shadow-[0_8px_30px_rgba(120,30,70,0.2)] max-md:backdrop-blur-xl md:mt-8 md:flex-col"
      >
        {PAGES.map(({ href, label, icon: Icon, active }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(path) ? "page" : undefined}
            className={`flex h-12 min-w-[62px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 text-[12px] font-medium md:h-10 md:min-w-0 md:flex-row md:justify-start md:gap-3 md:text-[14px] md:rounded-lg md:px-3 ${active(path) ? "bg-[#cf2e6b] text-white md:bg-white md:text-[#23151c] md:shadow-sm" : "text-[#503d46] hover:text-[#23151c] md:hover:bg-white/40"}`}
          >
            <Icon className="size-[18px]" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
