import Image from "next/image";
import { ArrowRight, Folder, Laptop, Smartphone } from "lucide-react";
import type { InstallStep, Phone, Screen } from "@/lib/install-flow";
import type { DesktopOs } from "@/lib/platform";

/** Real captures of the desktop app (apps/setup, preview mode), 2x. */
const CAPTURES = {
  plug: {
    src: "/install/app-branche.webp",
    width: 1080,
    height: 1160,
    alt: "Écran « Branche ton iPhone » de l'app Anyloc",
  },
  devmode: {
    src: "/install/app-mode-dev.webp",
    width: 1080,
    height: 1360,
    alt: "Écran « Dernier réglage sur l'iPhone » de l'app Anyloc",
  },
  city: {
    src: "/install/app-ville.webp",
    width: 1500,
    height: 1140,
    alt: "Carte de l'app Anyloc avec le bouton « Appliquer la position »",
  },
} as const;

export function AppCapture({ name }: { name: keyof typeof CAPTURES }) {
  const { alt, ...image } = CAPTURES[name];
  return (
    <Image
      {...image}
      alt={alt}
      unoptimized
      className="mx-auto h-auto max-h-[440px] w-auto max-w-full rounded-2xl border border-zinc-200 shadow-xl shadow-zinc-900/10"
    />
  );
}

type PhoneCaptureStep = "register" | "profile" | "app" | "devmode" | "pair" | "city";

/**
 * Real captures of the iPhone, per step of the install without a computer.
 * A step without its capture shows none.
 */
const PHONE_CAPTURES: Partial<
  Record<PhoneCaptureStep, { src: string; width: number; height: number; alt: string }>
> = {
  register: {
    src: "/install/iphone-autoriser.webp",
    width: 1042,
    height: 416,
    alt: "Fenêtre de l'iPhone avec le bouton « Autoriser »",
  },
  profile: {
    src: "/install/iphone-profil.webp",
    width: 1170,
    height: 560,
    alt: "Réglages de l'iPhone, ligne « Profil téléchargé »",
  },
  app: {
    src: "/install/iphone-installer.webp",
    width: 1002,
    height: 613,
    alt: "Fenêtre de l'iPhone avec le bouton « Installer »",
  },
  devmode: {
    src: "/install/iphone-securite.webp",
    width: 1170,
    height: 420,
    alt: "Réglages de l'iPhone, ligne « Mode développeur » sous « Sécurité »",
  },
  pair: {
    src: "/install/iphone-mode-dev.webp",
    width: 1170,
    height: 560,
    alt: "Page Mode développeur avec la ligne « Pair with Anyloc »",
  },
  city: {
    src: "/install/iphone-carte.webp",
    width: 1170,
    height: 1808,
    alt: "Carte de l'app Anyloc avec New York en position active",
  },
};

function PhoneCapture({ step }: { step: PhoneCaptureStep }) {
  const capture = PHONE_CAPTURES[step];
  if (!capture) return null;
  const { alt, ...image } = capture;
  return (
    <Image
      {...image}
      alt={alt}
      unoptimized
      className="mx-auto h-auto max-h-[520px] w-auto max-w-full rounded-3xl border border-zinc-200 shadow-xl shadow-zinc-900/10"
    />
  );
}

function AppIcon() {
  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <Image
        src="/logo-mark.png"
        alt=""
        width={40}
        height={40}
        unoptimized
        className="h-10 w-10 object-contain"
      />
    </span>
  );
}

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl shadow-zinc-900/10"
    >
      <p className="border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 text-center text-xs font-medium text-zinc-500">
        {title}
      </p>
      {children}
    </div>
  );
}

function ComputerToPhone() {
  return (
    <div aria-hidden="true" className="flex items-end justify-center gap-3 py-6 text-zinc-800">
      <div className="text-center">
        <Laptop className="mx-auto h-28 w-28" strokeWidth={1} />
        <p className="text-sm font-medium">Anyloc est ici</p>
      </div>
      <span className="mb-16 h-1 w-10 shrink-0 rounded-full bg-pink-500" />
      <div className="text-center">
        <Smartphone className="mx-auto h-20 w-20" strokeWidth={1} />
        <p className="mt-2 text-sm font-medium">Ta position change ici</p>
      </div>
    </div>
  );
}

function MacDragWindow() {
  return (
    <Frame title="Anyloc">
      <div className="flex items-start justify-center gap-6 px-4 py-12 text-center text-sm text-zinc-700">
        <div className="flex w-24 flex-col items-center gap-2">
          <AppIcon />
          Anyloc
        </div>
        <ArrowRight className="mt-4 h-8 w-8 shrink-0 text-pink-500" />
        <div className="flex w-24 flex-col items-center gap-2">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-100 text-sky-600">
            <Folder className="h-9 w-9" />
          </span>
          Applications
        </div>
      </div>
    </Frame>
  );
}

function BrowserPrompt() {
  return (
    <Frame title="Ton navigateur">
      <div className="px-6 py-8 text-sm text-zinc-700">
        <p className="text-base font-semibold text-zinc-900">Ouvrir Anyloc ?</p>
        <p className="mt-1">anyloc.io souhaite ouvrir cette application.</p>
        <div className="mt-6 flex items-center justify-end gap-2">
          <span className="px-4 py-2 text-zinc-500">Annuler</span>
          <span className="rounded-full bg-zinc-900 px-4 py-2 font-medium text-white ring-4 ring-pink-300">
            Ouvrir Anyloc
          </span>
        </div>
      </div>
    </Frame>
  );
}

function AndroidInstall() {
  return (
    <Frame title="Téléchargements">
      <div className="flex items-center gap-4 px-5 py-6 text-sm">
        <AppIcon />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-zinc-900">Anyloc.apk</p>
          <p className="text-zinc-500">Appuie dessus</p>
        </div>
        <span className="rounded-full bg-zinc-900 px-4 py-2 font-medium text-white ring-4 ring-pink-300">
          Installer
        </span>
      </div>
    </Frame>
  );
}

const WINDOWS_CLICKS = [
  ["Chrome", "Conserver"],
  ["Écran bleu", "Plus d'infos"],
  ["Écran bleu", "Exécuter quand même"],
] as const;

function WindowsClicks() {
  return (
    <Frame title="Clique dans cet ordre">
      <ol className="divide-y divide-zinc-200">
        {WINDOWS_CLICKS.map(([where, label], index) => (
          <li key={label} className="flex items-center gap-4 px-5 py-4 text-sm">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pink-500 font-semibold text-white">
              {index + 1}
            </span>
            <span className="text-zinc-500">{where}</span>
            <span className="ml-auto rounded-md border-2 border-pink-500 bg-pink-50 px-3 py-1.5 font-semibold text-zinc-900">
              {label}
            </span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

/** What the customer should be looking at during this step, or null. */
export function getStepVisual(
  step: InstallStep,
  phone: Phone,
  os: DesktopOs,
  screen: Screen
): React.ReactNode {
  switch (step) {
    case "download":
      return phone === "iphone" ? <ComputerToPhone /> : null;
    case "open":
      if (phone === "android") return <AndroidInstall />;
      return os === "mac" ? <MacDragWindow /> : <WindowsClicks />;
    case "connect":
      return <BrowserPrompt />;
    case "plug":
      return <AppCapture name="plug" />;
    case "allow":
    case "start":
      return null;
    case "register":
    case "profile":
    case "app":
    case "devmode":
    case "pair":
      return PHONE_CAPTURES[step] ? <PhoneCapture step={step} /> : null;
    case "city":
      if (phone === "iphone" && screen === "iphone") {
        return PHONE_CAPTURES.city ? <PhoneCapture step="city" /> : null;
      }
      return phone === "iphone" ? <AppCapture name="city" /> : null;
  }
}
