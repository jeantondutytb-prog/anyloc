import type { ReactNode } from "react";
import type { Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { getAuthenticatedUser, isAdminEmail } from "@/lib/subscription";
import { noIndexMetadata } from "@/lib/seo";
import { Header } from "./header";

export const metadata = noIndexMetadata;
export const viewport: Viewport = { themeColor: "#0d0c18", colorScheme: "dark" };

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"] });

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/login?error=config");
  }

  const user = await getAuthenticatedUser();

  if (!user) {
    redirect("/login?next=/admin");
  }

  if (!isAdminEmail(user.email)) {
    redirect("/dashboard");
  }

  return (
    // The visit recorders (Clarity, PostHog, Amplitude) do not load here (see third-party-off.ts), but they
    // keep running when coming from another page: these marks hide the clients' emails from them.
    <div data-clarity-mask="true" data-amp-mask="" className={`${jakarta.className} ph-no-capture amp-block min-h-dvh bg-[#0a0912] pb-16 text-[#f4f3fa]`}>
      {/* The site behind is light: it would show when scrolling past the end. */}
      <style>{"html,body{background:#0a0912}"}</style>
      <Header />
      {children}
    </div>
  );
}
