import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getInstallRoute, parseInstallProgress } from "./install-flow";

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
    assert.equal(getInstallRoute("iphone", "android", true).kind, "use-computer");
    assert.equal(getInstallRoute("iphone", "iphone", false).kind, "use-computer");
  });

  it("gives the iPhone app to the 1-year plan only", () => {
    assert.equal(getInstallRoute("iphone", "iphone", true).kind, "iphone-app");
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
