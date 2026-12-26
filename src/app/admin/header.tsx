"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { House, Menu, MousePointerClick, Users, X } from "lucide-react";

const PAGES = [
  { href: "/admin", label: "Accueil", icon: House, active: (path: string) => path === "/admin" },
  { href: "/admin/site", label: "Site", icon: MousePointerClick, active: (path: string) => path.startsWith("/admin/site") },
  { href: "/admin/clients", label: "Clients", icon: Users, active: (path: string) => path.startsWith("/admin/client") },
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const Icon = open ? X : Menu;
  return (
    <header className="sticky top-0 z-20 border-b border-[#211f36] bg-[#0d0c18] pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 md:px-6">
        <button type="button" aria-expanded={open} aria-controls="admin-menu" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} onClick={() => setOpen(!open)} className="flex size-11 items-center justify-center rounded-full md:hidden">
          <Icon className="size-5" aria-hidden />
        </button>
        <p className="text-[16px] font-semibold">Espace admin</p>
      </div>
      <nav
        id="admin-menu"
        aria-label="Admin"
        className={`${open ? "block" : "hidden"} absolute inset-x-0 top-full border-b border-[#211f36] bg-[#0d0c18] p-3 shadow-2xl md:static md:mx-auto md:-mt-14 md:flex md:h-14 md:w-fit md:items-center md:gap-1 md:border-0 md:p-0 md:shadow-none`}
      >
        {PAGES.map(({ href, label, icon: PageIcon, active }) => (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={active(path) ? "page" : undefined}
            className={`flex h-12 items-center gap-3 rounded-full px-4 text-[15px] font-medium md:h-10 md:gap-2 md:text-[14px] ${active(path) ? "bg-[#5a45df] text-white" : "text-[#a5a2bd] hover:text-white"}`}
          >
            <PageIcon className="size-[18px]" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
