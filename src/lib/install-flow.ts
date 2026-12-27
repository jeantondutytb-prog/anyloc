export type Phone = "iphone" | "android";
/** The device this page is open on. */
export type Screen = "computer" | "iphone" | "android";

export type InstallStep = "download" | "open" | "connect" | "plug" | "allow" | "city";

/**
 * What to show for a phone and the device in hand:
 * - `steps`: the install happens here, one step per screen;
 * - `iphone-app`: the 1-year plan's app, installed straight on the iPhone;
 * - `use-computer` / `use-phone`: nothing can be installed on this device.
 */
export type InstallRoute =
  | { kind: "steps"; steps: InstallStep[] }
  | { kind: "iphone-app" }
  | { kind: "use-computer" }
  | { kind: "use-phone" };

export function getInstallRoute(
  phone: Phone,
  screen: Screen,
  hasIphoneApp: boolean
): InstallRoute {
  if (phone === "android") {
    return screen === "android"
      ? { kind: "steps", steps: ["download", "open", "connect", "allow", "city"] }
      : { kind: "use-phone" };
  }

  if (screen === "computer") {
    return { kind: "steps", steps: ["download", "open", "connect", "plug", "city"] };
  }

  return screen === "iphone" && hasIphoneApp
    ? { kind: "iphone-app" }
    : { kind: "use-computer" };
}

export type InstallProgress = {
  phone: Phone | null;
  step: InstallStep;
  done: boolean;
};

const STORAGE_KEY = "anyloc-install-progress";
const STEPS: InstallStep[] = ["download", "open", "connect", "plug", "allow", "city"];

export function parseInstallProgress(raw: string | null): InstallProgress | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<InstallProgress> | null;
    if (value?.phone !== "iphone" && value?.phone !== "android") return null;
    return {
      phone: value.phone,
      step: STEPS.find((step) => step === value.step) ?? "download",
      done: value.done === true,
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
