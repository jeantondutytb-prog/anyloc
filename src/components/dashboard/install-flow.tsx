"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ChevronDown, Download, Loader2 } from "lucide-react";
import { CrispContactLink } from "@/components/crisp/crisp-contact-link";
import { AppCapture, getStepVisual } from "@/components/dashboard/install-visuals";
import { CopyPageLink } from "@/components/dashboard/setup-open-help";
import { SetupQrCode } from "@/components/dashboard/setup-qr-code";
import { Button } from "@/components/ui/button";
import type { DownloadAssetInfo } from "@/hooks/use-downloads";
import { useIosInstall } from "@/hooks/use-ios-install";
import { track } from "@/lib/analytics/track";
import {
  getInstallRoute,
  getIphoneStep,
  isAfterIphoneApp,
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

function PositionHelp({ phone, hasIphoneApp }: { phone: Phone; hasIphoneApp: boolean }) {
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
        {phone === "iphone" && hasIphoneApp ? (
          <Steps>
            <li>Allume le Wi-Fi et coupe tes autres VPN</li>
            <li>
              Dans l&apos;app Anyloc, ouvre les réglages, puis{" "}
              <strong>Reconnecter cet iPhone</strong>
            </li>
          </Steps>
        ) : phone === "iphone" ? (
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

/** Customers from before the app had its own VPN: LocalDevVPN left the App Store. */
function UpdateCard({
  onIphone,
  canInstall,
  onInstall,
  onUpdated,
}: {
  onIphone: boolean;
  canInstall: boolean;
  onInstall: () => void;
  onUpdated: () => void;
}) {
  return (
    <div className="mt-4 rounded-2xl border border-pink-200 bg-pink-50 p-5 text-center sm:p-6">
      <p className="font-semibold text-zinc-900">Nouvelle version d&apos;Anyloc</p>
      <p className="mt-1 text-sm text-zinc-700">
        Plus besoin de LocalDevVPN. Elle remplace l&apos;ancienne app.
      </p>
      {canInstall ? (
        <Button size="lg" className="mt-4 w-full" onClick={onInstall}>
          Mettre à jour Anyloc
        </Button>
      ) : (
        <p className="mt-3 text-sm text-zinc-700">
          Ouvre <strong>anyloc.io/dashboard</strong> dans Safari
          {onIphone ? null : ", sur ton iPhone,"} pour la mettre à jour.
        </p>
      )}
      <TextButton onClick={onUpdated}>C&apos;est à jour</TextButton>
    </div>
  );
}

type StepContent = {
  title: string;
  text?: React.ReactNode;
  /** What to do, when one sentence isn't enough. */
  body?: React.ReactNode;
  error?: string | null;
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
  /** null when unknown. */
  iosVersion: number | null;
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
  iosVersion,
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

  // "C'est à jour": Safari's version may be wrong, so the customer has the last word.
  const [iosConfirmed, setIosConfirmed] = useState(false);

  const { phone, done, viaComputer = false } = progress;
  const onIphoneWithApp = phone === "iphone" && screen === "iphone" && hasIphoneApp;
  const ios = useIosInstall({ enabled: onIphoneWithApp, preview });
  const iosState = ios.status?.eligible ? ios.status.state : null;
  const installUrl = ios.status?.eligible ? ios.status.installUrl : null;

  const pastInstall = isAfterIphoneApp(progress.step);
  const route = phone
    ? getInstallRoute(phone, screen, hasIphoneApp, {
        iosVersion: iosConfirmed || pastInstall ? null : iosVersion,
        viaComputer,
      })
    : null;
  const steps = route?.kind === "steps" ? route.steps : [];
  // A step saved on another route (the phone was changed) restarts at the first.
  const savedStep =
    onIphoneWithApp && iosState ? getIphoneStep(progress.step, iosState.kind) : progress.step;
  const index = Math.max(0, steps.indexOf(savedStep));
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
    // Went through every step: this is the current app, nothing to update.
    else update({ done: true, newApp: true });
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
        onChoose={(chosen) => update({ phone: chosen, step: "download", done: false, viaComputer: false })}
      />
    );
  }

  const changePhone = () =>
    update({ phone: null, step: "download", done: false, viaComputer: false });
  const footer = (
    <p className="mt-12 flex flex-wrap items-center justify-center gap-x-6 text-sm">
      <button
        type="button"
        onClick={changePhone}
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

  const installApp = () => {
    track("iphone_install_app_clicked", { source: done ? "update" : "install" });
    if (!preview && installUrl) window.location.href = installUrl;
  };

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
              Sur ton iPhone, ouvre l&apos;app <strong>Anyloc</strong>.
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

        {phone === "iphone" && hasIphoneApp && !progress.newApp ? (
          <UpdateCard
            canInstall={Boolean(installUrl) && ios.inSafari}
            onIphone={screen === "iphone"}
            onInstall={installApp}
            onUpdated={() => update({ newApp: true })}
          />
        ) : null}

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
          <PositionHelp phone={phone} hasIphoneApp={hasIphoneApp} />
          <TextButton onClick={() => update({ done: false, step: "download" })}>
            Refaire l&apos;installation
          </TextButton>
          </Stuck>
        </div>
        {footer}
      </div>
    );
  }

  if (route.kind === "update-ios") {
    return (
      <div className="mx-auto max-w-lg text-center">
        <Title
          text={
            <>
              Avec <strong>iOS 27</strong>, Anyloc s&apos;installe sans ordi.
            </>
          }
        >
          Mets ton iPhone à jour
        </Title>
        <p className="mt-8 rounded-2xl border border-zinc-200 bg-white p-5 text-base text-zinc-700 shadow-sm">
          <strong>Réglages</strong> › <strong>Général</strong> ›{" "}
          <strong>Mise à jour logicielle</strong>
        </p>
        <Button size="lg" className="mt-6 w-full" onClick={() => setIosConfirmed(true)}>
          C&apos;est à jour
        </Button>
        <p className="mt-4">
          <TextButton onClick={() => update({ viaComputer: true })}>
            Je ne peux pas : passer par un ordi
          </TextButton>
        </p>
        <p>{alreadyInstalled}</p>
        {footer}
      </div>
    );
  }

  // Only Safari can install the profile, then the app.
  if (onIphoneWithApp && route.kind === "steps" && !pastInstall) {
    if (!ios.inSafari) {
      return (
        <div className="mx-auto max-w-lg text-center">
          <Title text="C'est le seul navigateur qui peut installer Anyloc.">
            Ouvre cette page dans Safari
          </Title>
          <div className="mt-8 flex justify-center rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
            <CopyPageLink
              href={pageUrl}
              label="Copier le lien"
              preview={preview}
              emailLink={false}
            />
          </div>
          <p className="mt-4">{alreadyInstalled}</p>
          {footer}
        </div>
      );
    }
    if (!ios.status) {
      return (
        <div className="mx-auto max-w-lg text-center">
          {ios.failed ? (
            <>
              <Title text="Vérifie ta connexion, puis réessaie.">Ça n&apos;a pas chargé</Title>
              <Button size="lg" className="mt-7" onClick={ios.reload}>
                Réessayer
              </Button>
            </>
          ) : (
            <p className="flex min-h-60 items-center justify-center gap-2 text-sm text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Chargement…
            </p>
          )}
          {footer}
        </div>
      );
    }
    if (!ios.status.eligible) {
      return (
        <div className="mx-auto max-w-lg text-center">
          <Title text="Ta formule ne la comprend pas.">
            L&apos;app iPhone est dans la formule 1 an
          </Title>
          <Link href={accountHref} className={cn(BIG_LINK, "mt-7")}>
            Voir ma formule
          </Link>
          {footer}
        </div>
      );
    }
  }

  if (route.kind === "use-computer") {
    return (
      <div className="mx-auto max-w-lg">
        <div className="text-center">
          <Title
            text={
              hasIphoneApp ? (
                <>
                  Prends ton câble. Sur l&apos;ordi, choisis{" "}
                  <strong>Mon iPhone n&apos;a pas iOS 27</strong>.
                </>
              ) : (
                "Et prends le câble de ton iPhone."
              )
            }
          >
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
              {hasIphoneApp
                ? "Mets ton iPhone à jour sur iOS 27 : tu pourras te passer d'ordi."
                : "Avec ta formule, il en faut un allumé quand tu utilises Anyloc. Pour t'en passer, il faut la formule 1 an."}
            </p>
          </Help>
          </Stuck>
        </div>
        <p className="mt-4 text-center">
          {hasIphoneApp ? (
            <TextButton onClick={() => update({ viaComputer: false })}>
              Installer sans ordi
            </TextButton>
          ) : (
            alreadyInstalled
          )}
        </p>
        {footer}
      </div>
    );
  }

  if (route.kind === "use-phone") {
    return (
      <div className="mx-auto max-w-lg text-center">
        <Title text={phone === "iphone" ? "Tout se passe dessus, sans câble." : undefined}>
          Scanne avec ton {phone === "iphone" ? "iPhone" : "Android"}
        </Title>
        <div className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <SetupQrCode value={pageUrl} />
          <p className="text-sm text-zinc-600">
            ou ouvre <strong>anyloc.io/dashboard</strong> dessus
          </p>
        </div>
        {phone === "iphone" && screen === "computer" ? (
          <p className="mt-4">
            <TextButton onClick={() => update({ viaComputer: true, step: "download" })}>
              Mon iPhone n&apos;a pas iOS 27
            </TextButton>
          </p>
        ) : null}
        <p className={phone === "iphone" ? undefined : "mt-4"}>{alreadyInstalled}</p>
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
      body: (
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
      ),
      action: (
        <Button size="lg" onClick={next}>
          C&apos;est autorisé
        </Button>
      ),
      help: null,
    };
  }

  // Stolen Device Protection can hold the profile back for about an hour.
  const securityDelay = (
    <Help title="« Délai de sécurité en cours »">
      <p>
        C&apos;est la protection contre le vol de ton iPhone. Attends environ 1 heure : il
        t&apos;envoie une notification quand tu peux installer le profil.
      </p>
      <p>
        Tu as ensuite 1 heure pour l&apos;installer, dans Réglages › Général › VPN et gestion de
        l&apos;appareil.
      </p>
    </Help>
  );

  function registerStep(): StepContent {
    const error =
      iosState?.kind === "failed"
        ? iosState.message
        : ios.callbackFailed
          ? "L'étape n'a pas abouti. Recommence."
          : null;
    return {
      title: "Enregistre ton iPhone",
      text: (
        <>
          Touche le bouton, puis <strong>Autoriser</strong>.
        </>
      ),
      error,
      action: (
        <Button size="lg" onClick={ios.enroll}>
          {error ? "Réessayer" : "Préparer mon iPhone"}
        </Button>
      ),
      help: (
        <>
          <Help title="Rien ne se passe quand je touche le bouton">
            <p>Vérifie que tu es bien dans Safari, sans navigation privée, puis réessaie.</p>
          </Help>
          {securityDelay}
          <Help title="J'ai déjà l'app Anyloc">{alreadyInstalled}</Help>
        </>
      ),
    };
  }

  function profileStep(): StepContent {
    if (iosState?.kind === "preparing") {
      return {
        title: "Apple valide ton iPhone",
        text: "En général 1 à 2 jours. Tu peux fermer cette page et revenir plus tard : rien à refaire.",
        action: null,
        help: (
          <Help title="Ça fait plus de 2 jours">
            <p>Ce n&apos;est pas normal. Écris-nous, on regarde tout de suite.</p>
          </Help>
        ),
      };
    }
    return {
      title: "Installe le profil",
      text: (
        <>
          Ouvre <strong>Réglages</strong>, touche <strong>Profil téléchargé</strong>, puis{" "}
          <strong>Installer</strong>. Reviens ensuite ici.
        </>
      ),
      error: ios.callbackFailed ? "L'étape n'a pas abouti. Recommence depuis « Ça bloque ? »." : null,
      action: null,
      help: (
        <>
          {securityDelay}
          <Help title="Je ne vois pas « Profil téléchargé »">
            <p>Recommence, et touche bien « Autoriser » quand l&apos;iPhone le demande.</p>
            <TextButton onClick={ios.enroll}>Télécharger le profil à nouveau</TextButton>
          </Help>
        </>
      ),
    };
  }

  function appStep(): StepContent {
    return {
      title: "Installe Anyloc",
      text: (
        <>
          Touche le bouton, puis <strong>Installer</strong>. L&apos;icône arrive sur ton écran
          d&apos;accueil.
        </>
      ),
      action: (
        <>
          <Button size="lg" disabled={!installUrl && !preview} onClick={installApp}>
            Installer Anyloc
          </Button>
          <TextButton onClick={() => update({ step: "devmode", newApp: true })}>
            C&apos;est installé
          </TextButton>
        </>
      ),
      help: (
        <Help title="L'icône n'apparaît pas">
          <p>Garde le Wi-Fi allumé, recharge cette page, puis touche « Installer Anyloc ».</p>
        </Help>
      ),
    };
  }

  function startStep(): StepContent {
    return {
      title: "Ouvre Anyloc",
      text: (
        <>
          Connecte-toi, touche <strong>Commencer</strong> et autorise tout.
        </>
      ),
      action: (
        <Button size="lg" onClick={next}>
          C&apos;est fait
        </Button>
      ),
      help: (
        <Help title="J'ai refusé une autorisation">
          <p>Va dans Réglages › Apps › Anyloc et active tout.</p>
        </Help>
      ),
    };
  }

  function devmodeStep(): StepContent {
    return {
      title: "Active le Mode développeur",
      text: null,
      body: (
        <Steps>
          <li>
            Touche l&apos;icône <strong>Anyloc</strong>, puis <strong>OK</strong>
          </li>
          <li>
            Dans Réglages › <strong>Confidentialité et sécurité</strong>, active{" "}
            <strong>Mode développeur</strong>
          </li>
          <li>
            Après le redémarrage, touche <strong>Activer</strong>
          </li>
        </Steps>
      ),
      action: (
        <Button size="lg" onClick={next}>
          C&apos;est activé
        </Button>
      ),
      help: (
        <Help title="Je ne trouve pas « Mode développeur »">
          <p>
            Ouvre l&apos;app grise Réglages, pas les réglages d&apos;Anyloc. Il est vers le bas,
            sous « Sécurité ». S&apos;il n&apos;y est pas, touche l&apos;icône Anyloc et « OK », puis
            rouvre Réglages.
          </p>
        </Help>
      ),
    };
  }

  function pairStep(): StepContent {
    return {
      title: "Relie Anyloc",
      text: null,
      body: (
        <Steps>
          <li>
            Retourne dans Réglages, sur <strong>Mode développeur</strong>
          </li>
          <li>
            Touche <strong>Pair with Anyloc</strong> et tape le code reçu
          </li>
        </Steps>
      ),
      action: (
        <Button size="lg" onClick={next}>
          C&apos;est fait
        </Button>
      ),
      help: (
        <>
          <Help title="Je ne vois pas « Pair with Anyloc »">
            <Steps>
              <li>Allume le Wi-Fi</li>
              <li>
                Réglages › Apps › Anyloc : active <strong>Réseau local</strong>
              </li>
              <li>Dans Anyloc, touche à nouveau « Commencer »</li>
            </Steps>
          </Help>
          <Help title="Je n'ai pas reçu le code">
            <p>Reviens dans Anyloc : il est affiché en grand.</p>
          </Help>
        </>
      ),
    };
  }

  function cityStep(): StepContent {
    return {
      title: "Choisis ta ville",
      text: onIphoneWithApp
        ? "Dans Anyloc, autorise le VPN, puis touche une ville."
        : isAndroid
          ? "Dans l'app Anyloc."
          : "Puis clique sur « Appliquer la position ».",
      action: (
        <Button size="lg" onClick={next}>
          Ma position a changé
        </Button>
      ),
      help: (
        <>
          {onIphoneWithApp ? (
            <Help title="Ça bloque sur le VPN">
              <p>Coupe tes autres VPN, puis touche « Réessayer » dans Anyloc.</p>
            </Help>
          ) : null}
          <PositionHelp phone={phone!} hasIphoneApp={hasIphoneApp} />
        </>
      ),
    };
  }

  const current = step ?? "download";
  const content = {
    download: downloadStep,
    open: openStep,
    connect: connectStep,
    plug: plugStep,
    allow: allowStep,
    register: registerStep,
    profile: profileStep,
    app: appStep,
    start: startStep,
    devmode: devmodeStep,
    pair: pairStep,
    city: cityStep,
  }[current]();
  const visual = current === "profile" && iosState?.kind === "preparing"
      ? null
      : getStepVisual(current, phone, os, screen);

  return (
    <div className={visual ? "mx-auto max-w-4xl" : "mx-auto max-w-lg"}>
      <div className={cn("grid items-start gap-10", visual && "lg:grid-cols-2 lg:gap-14")}>
        <div className="min-w-0">
          <div className="mb-6 flex min-h-11 items-center gap-3">
            {index > 0 && !(onIphoneWithApp && index < 3) ? (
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
          {content.body ? (
            <div className="mt-5 text-base text-zinc-700">{content.body}</div>
          ) : null}
          {content.error ? (
            <p className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{content.error}</p>
          ) : null}
          {content.action ? (
          <div className="mt-7 [&>a]:w-full [&>button]:w-full sm:[&>a]:w-auto sm:[&>button]:w-auto">
            {content.action}
          </div>
          ) : null}
          {connectError ? <p className="mt-3 text-sm text-red-600">{connectError}</p> : null}
          {/* On a phone the picture comes before the help. */}
          {visual ? <div className="mt-8 lg:hidden">{visual}</div> : null}
          <div className="mt-6">
            {current === "download" ? (
              content.help
            ) : (
              <Stuck>
                {content.help}
                <Help title="J'ai changé de téléphone">
                  <TextButton onClick={changePhone}>Choisir mon téléphone</TextButton>
                </Help>
              </Stuck>
            )}
          </div>
        </div>
        {visual ? <div className="hidden lg:block lg:pt-14">{visual}</div> : null}
      </div>
      {/* Past the first screen, the menu has the account and the help has the phone. */}
      {current === "download" ? footer : null}
    </div>
  );
}
