"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ChevronDown, Download, Loader2 } from "lucide-react";
import { CrispContactLink } from "@/components/crisp/crisp-contact-link";
import { AppCapture, getStepVisual } from "@/components/dashboard/install-visuals";
import { IphoneInstallView } from "@/components/dashboard/iphone-install-view";
import { CopyPageLink } from "@/components/dashboard/setup-open-help";
import { SetupQrCode } from "@/components/dashboard/setup-qr-code";
import { Button } from "@/components/ui/button";
import type { DownloadAssetInfo } from "@/hooks/use-downloads";
import { track } from "@/lib/analytics/track";
import {
  getInstallRoute,
  readInstallProgress,
  writeInstallProgress,
  type InstallProgress,
  type InstallStep,
  type Phone,
  type Screen,
} from "@/lib/install-flow";
import type { DesktopOs } from "@/lib/platform";
import { cn } from "@/lib/utils";

const LINK = "font-medium text-pink-700 underline-offset-4 hover:underline";
const BIG_LINK =
  "btn-gradient inline-flex h-13 items-center justify-center gap-2 rounded-full px-8 text-base font-medium";

function Title({ children, text }: { children: React.ReactNode; text?: React.ReactNode }) {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-balance text-zinc-900 sm:text-4xl">
        {children}
      </h1>
      {text ? <p className="mt-3 text-base text-pretty text-zinc-600">{text}</p> : null}
    </>
  );
}

function Help({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-zinc-200 last:border-b">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-medium text-zinc-800 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 pb-4 text-sm text-zinc-600">{children}</div>
    </details>
  );
}

/** Every answer of a screen behind one line, so the screen itself stays bare. */
function Stuck({ children }: { children?: React.ReactNode }) {
  return (
    <details className="group/stuck">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900 [&::-webkit-details-marker]:hidden">
        Ça bloque ?
        <ChevronDown className="h-4 w-4 transition-transform group-open/stuck:rotate-180" />
      </summary>
      <div className="mt-2 text-left">
        {children}
        <p className="py-3 text-sm">
          <CrispContactLink className={LINK}>Écris-nous sur le chat</CrispContactLink>
        </p>
      </div>
    </details>
  );
}

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="list-decimal space-y-1.5 pl-5">{children}</ol>;
}

function TextButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} className={cn("min-h-11 text-sm", LINK)}>
      {children}
    </button>
  );
}

function PositionHelp({ phone }: { phone: Phone }) {
  const maps = phone === "iphone" ? "Plans" : "Google Maps";
  return (
    <>
      <Help title="Ma position ne change pas dans Snap">
        <p>
          Ouvre d&apos;abord <strong>{maps}</strong>. Si la carte montre la nouvelle ville,
          Anyloc marche : ferme complètement Snap et rouvre-le.
        </p>
      </Help>
      <Help title={`Ma position ne change pas non plus dans ${maps}`}>
        {phone === "iphone" ? (
          <p>
            Déverrouille ton iPhone, rebranche-le à ton ordi, vérifie qu&apos;Anyloc est
            ouvert, puis réessaie.
          </p>
        ) : (
          <p>
            Paramètres → Options pour les développeurs → Application de position fictive :
            vérifie que <strong>Anyloc</strong> est bien choisie.
          </p>
        )}
      </Help>
    </>
  );
}

const PHONES = [
  { id: "iphone", label: "iPhone", icon: "/quiz-apps/apple.png" },
  { id: "android", label: "Android", icon: "/quiz-apps/android.png" },
] as const;

function PhoneChoice({ onChoose }: { onChoose: (phone: Phone) => void }) {
  return (
    <div className="mx-auto max-w-lg text-center">
      <Title>Tu as quel téléphone ?</Title>
      <div className="mt-8 grid grid-cols-2 gap-3">
        {PHONES.map((phone) => (
          <button
            key={phone.id}
            type="button"
            onClick={() => onChoose(phone.id)}
            className="flex flex-col items-center gap-4 rounded-2xl border border-zinc-200 bg-white px-4 py-8 text-lg font-semibold text-zinc-900 shadow-sm transition-colors hover:border-pink-400 focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:outline-none"
          >
            <Image
              src={phone.icon}
              alt=""
              width={56}
              height={56}
              unoptimized
              className="h-14 w-14 object-contain"
            />
            {phone.label}
          </button>
        ))}
      </div>
    </div>
  );
}

type StepContent = {
  title: string;
  text?: React.ReactNode;
  action: React.ReactNode;
  help: React.ReactNode;
};

type InstallFlowProps = {
  assets: DownloadAssetInfo[];
  hasAccess: boolean;
  /** The plan includes the iPhone app (1 year). */
  hasIphoneApp: boolean;
  screen: Screen;
  detectedOs: DesktopOs;
  accountHref: string;
  preview: boolean;
  onConnectAndroid: () => Promise<void>;
};

/** One install step per screen, next to what the customer should be seeing. */
export function InstallFlow({
  assets,
  hasAccess,
  hasIphoneApp,
  screen,
  detectedOs,
  accountHref,
  preview,
  onConnectAndroid,
}: InstallFlowProps) {
  // Mounted in the browser only (see PaidDashboardView), so storage is readable.
  const [progress, setProgress] = useState<InstallProgress>(
    () =>
      readInstallProgress() ?? {
        phone: screen === "computer" ? null : screen,
        step: "download",
        done: false,
      }
  );
  const [os, setOs] = useState<DesktopOs>(detectedOs);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const { phone, done } = progress;
  const route = phone ? getInstallRoute(phone, screen, hasIphoneApp) : null;
  const steps = route?.kind === "steps" ? route.steps : [];
  // A step saved on another route (the phone was changed) restarts at the first.
  const index = Math.max(0, steps.indexOf(progress.step));
  const step = steps[index] as InstallStep | undefined;
  const view = done ? "done" : (step ?? route?.kind ?? "choose-phone");

  // Shows at which screen customers stop.
  useEffect(() => {
    track("install_step_viewed", { step: view, phone, screen });
  }, [view, phone, screen]);

  function update(change: Partial<InstallProgress>) {
    const value = { ...progress, ...change };
    setProgress(value);
    writeInstallProgress(value);
    setConnectError(null);
    window.scrollTo({ top: 0 });
  }

  const goTo = (target: InstallStep) => update({ step: target });
  const finish = () => update({ done: true });
  const next = () => {
    const following = steps[index + 1];
    if (following) goTo(following);
    else finish();
  };
  // Lets the browser follow the clicked link before it leaves the page.
  const nextAfterLink = () => window.setTimeout(next, 300);

  const asset = (id: string) => assets.find((item) => item.id === id && item.available);
  const pageUrl = `${window.location.origin}/dashboard`;

  async function connectAndroid() {
    if (preview) {
      next();
      return;
    }
    setConnecting(true);
    setConnectError(null);
    try {
      await onConnectAndroid();
      next();
    } catch (error) {
      setConnectError(
        error instanceof Error ? error.message : "Impossible de connecter l'app."
      );
    } finally {
      setConnecting(false);
    }
  }

  if (!phone || !route) {
    return (
      <PhoneChoice
        onChoose={(chosen) => update({ phone: chosen, step: "download", done: false })}
      />
    );
  }

  const footer = (
    <p className="mt-12 flex flex-wrap items-center justify-center gap-x-6 text-sm">
      <button
        type="button"
        onClick={() => update({ phone: null, step: "download", done: false })}
        className="min-h-11 text-zinc-500 underline-offset-4 hover:underline"
      >
        Changer de téléphone
      </button>
      <Link href={accountHref} className="text-zinc-500 underline-offset-4 hover:underline">
        Gérer mon abonnement
      </Link>
    </p>
  );
  const alreadyInstalled = (
    <TextButton onClick={finish}>Déjà installé</TextButton>
  );

  if (done) {
    const needsComputer = phone === "iphone" && !hasIphoneApp;
    return (
      <div className="mx-auto max-w-lg">
        <div className="text-center">
          <Title
            text={needsComputer ? "Laisse Anyloc ouvert sur ton ordi." : undefined}
          >
            Pour changer de ville
          </Title>
        </div>
        <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-5 text-base text-zinc-700 shadow-sm text-center sm:p-6">
          {phone === "android" ? (
            <p>
              Ouvre l&apos;app <strong>Anyloc</strong>.
            </p>
          ) : hasIphoneApp ? (
            <p>
              Allume <strong>LocalDevVPN</strong>, puis ouvre l&apos;app <strong>Anyloc</strong>.
            </p>
          ) : screen === "iphone" ? (
            <Link href="/app" className={cn(BIG_LINK, "w-full")}>
              Choisir une ville
            </Link>
          ) : (
            <p>
              Sur ton iPhone, ouvre <strong>anyloc.io/app</strong> dans Safari.
            </p>
          )}
        </div>

        <div className="mt-6 text-center">
          <Stuck>
          {needsComputer ? (
            <Help title="Je ne trouve pas l'app Anyloc sur mon iPhone">
              <p>
                C&apos;est normal : avec ta formule, il n&apos;y a pas d&apos;app à chercher.
                Tout se passe sur <strong>anyloc.io/app</strong>, dans Safari.
              </p>
              <p>
                L&apos;app iPhone, qui marche sans ordi, est dans la formule 1 an.{" "}
                <Link href={accountHref} className={LINK}>
                  Voir ma formule
                </Link>
              </p>
            </Help>
          ) : null}
          <PositionHelp phone={phone} />
          <TextButton onClick={() => update({ done: false, step: "download" })}>
            Refaire l&apos;installation
          </TextButton>
          </Stuck>
        </div>
        {footer}
      </div>
    );
  }

  if (route.kind === "iphone-app") {
    return (
      <div className="mx-auto max-w-lg">
        <div className="text-center">
          <Title>
            Installe Anyloc sur ton iPhone
          </Title>
        </div>
        <div className="mt-8">
          <IphoneInstallView embedded />
        </div>
        <p className="mt-4 text-center">{alreadyInstalled}</p>
        <div className="mt-2 text-center">
          <Stuck>
          <Help title="Je préfère passer par mon ordi">
            <p>Ouvre cette page sur ton Mac ou ton PC et suis les étapes.</p>
            <CopyPageLink href={pageUrl} label="Copier le lien" preview={preview} />
          </Help>
          </Stuck>
        </div>
        {footer}
      </div>
    );
  }

  if (route.kind === "use-computer") {
    return (
      <div className="mx-auto max-w-lg">
        <div className="text-center">
          <Title text="Et prends le câble de ton iPhone.">
            Continue sur ton ordi
          </Title>
        </div>
        <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
          <CopyPageLink href={pageUrl} label="Copier le lien" preview={preview} />
        </div>
        <div className="mt-6 text-center">
          <Stuck>
          <Help title="Je n'ai pas d'ordi">
            <p>
              Emprunte celui d&apos;un proche le temps de l&apos;installation.{" "}
              {hasIphoneApp
                ? "Ou ouvre cette page sur ton iPhone : ta formule permet de l'installer sans ordi."
                : "Pour te passer complètement d'ordi, il faut la formule 1 an."}
            </p>
          </Help>
          </Stuck>
        </div>
        <p className="mt-4 text-center">{alreadyInstalled}</p>
        {footer}
      </div>
    );
  }

  if (route.kind === "use-phone") {
    return (
      <div className="mx-auto max-w-lg text-center">
        <Title>Scanne avec ton Android</Title>
        <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <SetupQrCode value={pageUrl} />
          <p className="text-sm text-zinc-600">
            ou ouvre <strong>anyloc.io/dashboard</strong> dessus
          </p>
        </div>
        <p className="mt-4">{alreadyInstalled}</p>
        {footer}
      </div>
    );
  }

  const isAndroid = phone === "android";
  const isMac = os === "mac";

  function trackDownload(id: string) {
    track("app_downloaded", { platform: id, source: "dashboard" });
  }

  function downloadStep(): StepContent {
    const main = asset(isAndroid ? "apk" : isMac ? "setup-mac" : "setup-win");
    return {
      title: isAndroid
        ? "Télécharge Anyloc"
        : `Installe Anyloc sur ton ${isMac ? "Mac" : "PC"}`,
      action:
        hasAccess && main ? (
          <a
            href={preview ? "#" : main.downloadPath}
            onClick={() => {
              trackDownload(main.id);
              nextAfterLink();
            }}
            className={BIG_LINK}
          >
            <Download className="h-5 w-5" />
            {isAndroid ? "Télécharger Anyloc" : `Télécharger pour ${isMac ? "Mac" : "Windows"}`}
          </a>
        ) : (
          <p className="text-sm text-red-600">
            Le téléchargement est indisponible pour l&apos;instant.
          </p>
        ),
      help: (
        <div className="flex flex-wrap gap-x-6">
          {isAndroid ? null : (
            <TextButton onClick={() => setOs(isMac ? "win" : "mac")}>
              J&apos;ai un {isMac ? "PC Windows" : "Mac"}
            </TextButton>
          )}
          {alreadyInstalled}
        </div>
      ),
    };
  }

  function openStep(): StepContent {
    if (isAndroid) {
      return {
        title: "Installe le fichier",
        text: "Il est dans tes Téléchargements.",
        action: (
          <Button size="lg" onClick={next}>
            C&apos;est installé
          </Button>
        ),
        help: (
          <Help title="Mon téléphone bloque l'installation">
            <p>
              Autorise ton navigateur à <strong>installer des apps inconnues</strong>, reviens
              en arrière, puis appuie à nouveau sur le fichier.
            </p>
          </Help>
        ),
      };
    }

    const action = (
      <Button size="lg" onClick={next}>
        Anyloc est ouvert
      </Button>
    );

    if (isMac) {
      const intel = asset("setup-mac-intel");
      return {
        title: "Glisse Anyloc dans Applications",
        text: "Ouvre le fichier téléchargé, glisse, puis lance Anyloc.",
        action,
        help: (
          <>
            <Help title="Mon Mac refuse d'ouvrir Anyloc">
              <Steps>
                <li>
                  Clique sur <strong>Terminé</strong>
                </li>
                <li>
                  Pomme en haut à gauche → <strong>Réglages Système</strong> →{" "}
                  <strong>Confidentialité et sécurité</strong>
                </li>
                <li>
                  Tout en bas : <strong>Ouvrir quand même</strong>
                </li>
                <li>Tape le mot de passe de ton Mac</li>
              </Steps>
            </Help>
            {intel ? (
              <Help title="« Application non prise en charge par ce Mac »">
                <p>
                  Ton Mac a un processeur Intel, il lui faut une autre version.{" "}
                  <a
                    href={intel.downloadPath}
                    onClick={() => trackDownload(intel.id)}
                    className={LINK}
                  >
                    Télécharger la version Intel
                  </a>
                </p>
              </Help>
            ) : null}
          </>
        ),
      };
    }

    const zip = asset("setup-win-zip");
    return {
      title: "Ouvre le fichier téléchargé",
      text: "Windows va hésiter, c'est normal.",
      action,
      help: (
        <Help title="Rien ne se passe quand j'ouvre le fichier">
          <Steps>
            <li>
              Clic droit sur le fichier → <strong>Propriétés</strong> → coche{" "}
              <strong>Débloquer</strong> → OK
            </li>
            <li>
              Clic droit → <strong>Exécuter en tant qu&apos;administrateur</strong>
            </li>
          </Steps>
          {zip ? (
            <p>
              Toujours rien ?{" "}
              <a href={zip.downloadPath} onClick={() => trackDownload(zip.id)} className={LINK}>
                Télécharger la version ZIP
              </a>
            </p>
          ) : null}
        </Help>
      ),
    };
  }

  function connectStep(): StepContent {
    return {
      title: "Connecte ton compte",
      action: isAndroid ? (
        <Button
          size="lg"
          disabled={connecting || !hasAccess}
          onClick={() => void connectAndroid()}
        >
          {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Connecter mon compte
        </Button>
      ) : (
        // Route handler, not a page: a <Link> would prefetch it. New tab, so the
        // next step is waiting here when the customer comes back.
        <a
          href={preview ? "#" : "/desktop/connect"}
          target={preview ? undefined : "_blank"}
          onClick={nextAfterLink}
          className={BIG_LINK}
        >
          Connecter mon compte
        </a>
      ),
      help: (
        <Help title="Anyloc ne s'ouvre pas">
          <p>
            L&apos;app n&apos;est sans doute pas encore installée.{" "}
            <button type="button" onClick={() => goTo("open")} className={LINK}>
              Revoir l&apos;étape d&apos;avant
            </button>
          </p>
        </Help>
      ),
    };
  }

  function plugStep(): StepContent {
    return {
      title: "Branche ton iPhone",
      text: (
        <>
          Déverrouille-le et touche <strong>Faire confiance</strong>.
        </>
      ),
      action: (
        <Button size="lg" onClick={next}>
          Mon iPhone est connecté
        </Button>
      ),
      help: (
        <>
          <Help title="Mon iPhone n'est pas détecté">
            <Steps>
              <li>Déverrouille-le et garde l&apos;écran allumé</li>
              <li>Change de câble : certains ne font que charger</li>
              <li>Branche-le directement sur l&apos;ordi, sans multiprise USB</li>
              <li>Ferme Anyloc et rouvre-le</li>
            </Steps>
          </Help>
          <Help title="On me demande le mode développeur">
            <p>
              C&apos;est normal, Apple le demande une seule fois. Suis cet écran dans Anyloc :
            </p>
            <AppCapture name="devmode" />
          </Help>
          {hasIphoneApp ? null : (
            <Help title="L'app n'apparaît pas sur mon iPhone">
              <p>
                C&apos;est normal : avec ta formule, rien ne s&apos;installe sur l&apos;iPhone.
                Tu choisis ta ville sur l&apos;ordi, ou sur <strong>anyloc.io/app</strong> dans
                Safari.
              </p>
            </Help>
          )}
          <Help title="Anyloc n'est pas connecté à mon compte">
            <button type="button" onClick={() => goTo("connect")} className={LINK}>
              Recommencer la connexion
            </button>
          </Help>
        </>
      ),
    };
  }

  function allowStep(): StepContent {
    return {
      title: "Autorise Anyloc",
      text: "Dans les Paramètres de ton téléphone :",
      action: (
        <Button size="lg" onClick={next}>
          C&apos;est autorisé
        </Button>
      ),
      help: null,
    };
  }

  function cityStep(): StepContent {
    return {
      title: "Choisis ta ville",
      text: isAndroid ? "Dans l'app Anyloc." : "Puis clique sur « Appliquer la position ».",
      action: (
        <Button size="lg" onClick={next}>
          Ma position a changé
        </Button>
      ),
      help: <PositionHelp phone={phone!} />,
    };
  }

  const current = step ?? "download";
  const content = {
    download: downloadStep,
    open: openStep,
    connect: connectStep,
    plug: plugStep,
    allow: allowStep,
    city: cityStep,
  }[current]();
  const visual = getStepVisual(current, phone, os);

  return (
    <div className={visual ? "mx-auto max-w-4xl" : "mx-auto max-w-lg"}>
      <div className={cn("grid items-start gap-10", visual && "lg:grid-cols-2 lg:gap-14")}>
        <div className="min-w-0">
          <div className="mb-6 flex min-h-11 items-center gap-3">
            {index > 0 ? (
              <button
                type="button"
                onClick={() => goTo(steps[index - 1])}
                aria-label="Étape précédente"
                className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : null}
            <p className="shrink-0 text-sm font-medium text-zinc-600">
              Étape {index + 1} sur {steps.length}
            </p>
            <div aria-hidden="true" className="flex flex-1 gap-1.5">
              {steps.map((item, position) => (
                <span
                  key={item}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    position <= index ? "bg-pink-500" : "bg-zinc-200"
                  )}
                />
              ))}
            </div>
          </div>

          <Title text={content.text}>{content.title}</Title>
          {current === "allow" ? (
            <div className="mt-5 text-base text-zinc-700">
              <Steps>
                <li>
                  <strong>À propos du téléphone</strong> : tape 7 fois sur{" "}
                  <strong>Numéro de build</strong>
                </li>
                <li>
                  <strong>Options pour les développeurs</strong> :{" "}
                  <strong>Application de position fictive</strong>
                </li>
                <li>
                  Choisis <strong>Anyloc</strong>
                </li>
              </Steps>
            </div>
          ) : null}
          <div className="mt-7 [&>a]:w-full [&>button]:w-full sm:[&>a]:w-auto sm:[&>button]:w-auto">
            {content.action}
          </div>
          {connectError ? <p className="mt-3 text-sm text-red-600">{connectError}</p> : null}
          {/* On a phone the picture comes before the help. */}
          {visual ? <div className="mt-8 lg:hidden">{visual}</div> : null}
          <div className="mt-6">
            {current === "download" ? content.help : <Stuck>{content.help}</Stuck>}
          </div>
        </div>
        {visual ? <div className="hidden lg:block lg:pt-14">{visual}</div> : null}
      </div>
      {footer}
    </div>
  );
}
