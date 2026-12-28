import type { ReactNode } from "react";
import type { Viewport } from "next";
import { Figtree } from "next/font/google";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { signedInUser } from "@/lib/admin/guard";
import { isAdminEmail } from "@/lib/subscription";
import { noIndexMetadata } from "@/lib/seo";
import { Header } from "./header";

export const metadata = noIndexMetadata;
export const viewport: Viewport = { themeColor: "#f6c9d8", colorScheme: "light" };

const figtree = Figtree({ subsets: ["latin"] });

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/login?error=config");
  }

  const user = await signedInUser();

  if (!user) {
    redirect("/login?next=/admin");
  }

  if (!isAdminEmail(user.email)) {
    redirect("/dashboard");
  }

  return (
    // The visit recorders (Clarity, PostHog, Amplitude) do not load here (see third-party-off.ts), but they
    // keep running when coming from another page: these marks hide the clients' emails from them.
    <div data-clarity-mask="true" data-amp-mask="" className={`${figtree.className} ph-no-capture amp-block relative isolate min-h-dvh text-[#23151c]`}>
      {/* The site behind has its own background: it would show when scrolling past the end. */}
      <style>{"html,body{background:#f6c9d8}@keyframes admin-in{from{opacity:0;transform:translateY(6px)}}"}</style>
      <Backdrop />
      <div className="mx-auto max-w-[1320px] md:flex">
        <Header />
        <div className="min-w-0 flex-1 p-2 pt-[max(8px,env(safe-area-inset-top))] md:py-6 md:pl-0 md:pr-6">
          <div className="min-h-[calc(100dvh-16px)] rounded-[22px] border border-white/70 bg-[#fff8fa]/90 pb-28 md:backdrop-blur-2xl md:min-h-[calc(100dvh-48px)] md:rounded-2xl md:pb-12">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Pink shapes out of focus, drawn in CSS: no picture to load. Not on a phone: the page covers them, and blurs freeze iPhones. */
function Backdrop() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-[linear-gradient(172deg,#f9cfdd_0%,#fbdde6_38%,#eda9c1_72%,#c9688f_100%)]">
      <div className="absolute -bottom-1/4 -left-10 hidden md:block h-[90%] w-24 rotate-[24deg] bg-[#d9769c]/50 blur-3xl" />
      <div className="absolute -bottom-1/4 left-1/3 hidden md:block h-[80%] w-16 rotate-[-18deg] bg-[#ffe3ec]/50 blur-3xl" />
      <div className="absolute -bottom-1/4 right-0 hidden md:block h-[95%] w-28 rotate-[14deg] bg-[#b94f7d]/50 blur-3xl" />
      <div className="absolute -top-20 right-1/4 hidden md:block size-96 rounded-full bg-white/40 blur-3xl" />
    </div>
  );
}
