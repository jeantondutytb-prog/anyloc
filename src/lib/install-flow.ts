export type Phone = "iphone" | "android";
/** The device this page is open on. */
export type Screen = "computer" | "iphone" | "android";

const STEPS = [
  "download",
  "open",
  "connect",
  "plug",
  "allow",
  // The iPhone app, without a computer (1-year plan).
  "register",
  "profile",
  "app",
  // iOS refuses to open the app until Developer Mode is on.
  "devmode",
  "start",
  "pair",
  "city",
] as const;

export type InstallStep = (typeof STEPS)[number];

/** Steps that come after the iPhone app is installed. */
const AFTER_IPHONE_APP: readonly InstallStep[] = ["devmode", "start", "pair", "city"];

export function isAfterIphoneApp(step: InstallStep) {
  return AFTER_IPHONE_APP.includes(step);
}

/** First iOS that lets the app prepare the iPhone without a computer (OnDevicePairing.isSupported). */
export const MIN_IOS_WITHOUT_COMPUTER = 27;

/**
 * What to show for a phone and the device in hand:
 * - `steps`: the install happens here, one step per screen;
 * - `update-ios`: this iPhone is too old to be prepared without a computer;
 * - `use-computer` / `use-phone`: the install happens on the other device.
 */
export type InstallRoute =
  | { kind: "steps"; steps: InstallStep[] }
  | { kind: "update-ios" }
  | { kind: "use-computer" }
  | { kind: "use-phone" };

export function getInstallRoute(
  phone: Phone,
  screen: Screen,
  hasIphoneApp: boolean,
  /** `iosVersion`: null when unknown. `viaComputer`: the customer can't update to iOS 27. */
  { iosVersion = null, viaComputer = false }: { iosVersion?: number | null; viaComputer?: boolean } = {}
): InstallRoute {
  if (phone === "android") {
    return screen === "android"
      ? { kind: "steps", steps: ["download", "open", "connect", "allow", "city"] }
      : { kind: "use-phone" };
  }

  const withoutComputer = hasIphoneApp && !viaComputer;

  if (screen === "computer") {
    if (withoutComputer) return { kind: "use-phone" };
    return { kind: "steps", steps: ["download", "open", "connect", "plug", "city"] };
  }

  if (!withoutComputer) return { kind: "use-computer" };
  if (screen !== "iphone") return { kind: "use-phone" };
  if (iosVersion !== null && iosVersion < MIN_IOS_WITHOUT_COMPUTER) return { kind: "update-ios" };
  return { kind: "steps", steps: ["register", "profile", "app", "devmode", "start", "pair", "city"] };
}

/** Where the server is with this iPhone (see getIosInstallState). */
export type IosInstallKind = "not_started" | "awaiting_udid" | "preparing" | "ready" | "failed";

/**
 * Until the app is installed the server knows the step, not the browser. After
 * that only the customer knows: the saved step wins.
 */
export function getIphoneStep(saved: InstallStep, kind: IosInstallKind): InstallStep {
  if (isAfterIphoneApp(saved)) return saved;
  if (kind === "ready") return "app";
  return kind === "awaiting_udid" || kind === "preparing" ? "profile" : "register";
}

export type InstallProgress = {
  phone: Phone | null;
  step: InstallStep;
  done: boolean;
  /** Installs with a computer although the plan has the iPhone app (iOS too old). */
  viaComputer?: boolean;
  /** Installed the app that has its own VPN: no update to offer. */
  newApp?: boolean;
};

const STORAGE_KEY = "anyloc-install-progress";

export function parseInstallProgress(raw: string | null): InstallProgress | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<InstallProgress> | null;
    if (value?.phone !== "iphone" && value?.phone !== "android") return null;
    return {
      phone: value.phone,
      step: STEPS.find((step) => step === value.step) ?? "download",
      done: value.done === true,
      ...(value.viaComputer === true ? { viaComputer: true } : {}),
      ...(value.newApp === true ? { newApp: true } : {}),
    };
  } catch {
    return null;
  }
}

export function readInstallProgress(): InstallProgress | null {
  try {
    return parseInstallProgress(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeInstallProgress(progress: InstallProgress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {}
}
