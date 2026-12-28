import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getInstallRoute, getIphoneStep, parseInstallProgress } from "./install-flow";
import { detectIosVersion } from "./platform";

describe("getInstallRoute", () => {
  it("installs an iPhone from the computer, cable included", () => {
    const route = getInstallRoute("iphone", "computer", false);
    assert.deepEqual(route, {
      kind: "steps",
      steps: ["download", "open", "connect", "plug", "city"],
    });
  });

  it("installs an Android on the phone, without a cable", () => {
    const route = getInstallRoute("android", "android", false);
    assert.equal(route.kind, "steps");
    assert.ok(route.kind === "steps" && !route.steps.includes("plug"));
  });

  it("never offers a file the device in hand cannot open", () => {
    assert.equal(getInstallRoute("android", "computer", true).kind, "use-phone");
    assert.equal(getInstallRoute("android", "iphone", true).kind, "use-phone");
    assert.equal(getInstallRoute("iphone", "android", true).kind, "use-phone");
    assert.equal(getInstallRoute("iphone", "iphone", false).kind, "use-computer");
  });

  it("gives the iPhone app to the 1-year plan only", () => {
    const route = getInstallRoute("iphone", "iphone", true, { iosVersion: 27 });
    assert.deepEqual(route, {
      kind: "steps",
      steps: ["register", "profile", "app", "devmode", "start", "pair", "city"],
    });
    assert.equal(getInstallRoute("iphone", "computer", true).kind, "use-phone");
  });

  it("asks for iOS 27, or a computer when the iPhone can't have it", () => {
    assert.equal(getInstallRoute("iphone", "iphone", true, { iosVersion: 26 }).kind, "update-ios");
    assert.equal(getInstallRoute("iphone", "iphone", true, { iosVersion: 28 }).kind, "steps");
    assert.equal(getInstallRoute("iphone", "iphone", true).kind, "steps");
    const viaComputer = { iosVersion: 26, viaComputer: true };
    assert.equal(getInstallRoute("iphone", "iphone", true, viaComputer).kind, "use-computer");
    const route = getInstallRoute("iphone", "computer", true, viaComputer);
    assert.ok(route.kind === "steps" && route.steps.includes("plug"));
  });
});

describe("getIphoneStep", () => {
  it("follows the server until the app is installed", () => {
    assert.equal(getIphoneStep("download", "not_started"), "register");
    assert.equal(getIphoneStep("app", "failed"), "register");
    assert.equal(getIphoneStep("register", "awaiting_udid"), "profile");
    assert.equal(getIphoneStep("register", "preparing"), "profile");
    assert.equal(getIphoneStep("register", "ready"), "app");
  });

  it("then keeps the customer's step, even while the app is signed again", () => {
    assert.equal(getIphoneStep("start", "ready"), "start");
    assert.equal(getIphoneStep("devmode", "ready"), "devmode");
    assert.equal(getIphoneStep("pair", "ready"), "pair");
    assert.equal(getIphoneStep("city", "preparing"), "city");
  });
});

describe("detectIosVersion", () => {
  const safari = (version: string) =>
    `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;

  it("reads Safari's version, not the frozen system one", () => {
    assert.equal(detectIosVersion(safari("27.2")), 27);
    assert.equal(detectIosVersion(safari("18.6")), 18);
  });

  it("says nothing when it can't know", () => {
    assert.equal(detectIosVersion(safari("27.2").replace(/Version\/\S+/, "CriOS/140")), null);
    assert.equal(detectIosVersion("Mozilla/5.0 (Macintosh) Version/27.0 Safari/605"), null);
  });
});

describe("parseInstallProgress", () => {
  it("ignores missing or broken values", () => {
    assert.equal(parseInstallProgress(null), null);
    assert.equal(parseInstallProgress("{"), null);
    assert.equal(parseInstallProgress("null"), null);
    assert.equal(parseInstallProgress('{"phone":"nokia"}'), null);
  });

  it("falls back to the first step when the saved one is unknown", () => {
    assert.deepEqual(parseInstallProgress('{"phone":"iphone","step":"x"}'), {
      phone: "iphone",
      step: "download",
      done: false,
    });
  });
});
