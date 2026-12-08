const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { humanizePmd3Error, isExpectedSpoofFailure } = require("./usb");

// Tails of the AnylocDdiFailed reports seen in PostHog after #327 (app 0.3.2).
const LOCKED_MOUNT =
  "PyMobileDevice3Exception: command ReceiveBytes failed with: {'Error': 'DeviceLocked'}\n" +
  "RuntimeError: AnylocDdiFailed: could not mount the Developer Disk Image. (PyMobileDevice3Exception: command ReceiveBytes failed with: {'Error': 'DeviceLocked'})";
const LOCKED_AFTER_WAIT =
  "RuntimeError: AnylocDeviceLocked: the iPhone stayed locked while its Developer Disk Image was mounted. [iPhone18,1, iOS 27.0, chip 0x8160, board 0x4]";
const NO_IDENTITY =
  "RuntimeError: AnylocDdiFailed: could not mount the Developer Disk Image. (KeyError: 'ApBoardID')";

describe("iPhone locked while Apple's image is mounted", () => {
  it("asks to unlock and keep the screen on, without an error report", () => {
    assert.match(humanizePmd3Error(LOCKED_AFTER_WAIT), /resté verrouillé.*garde l'écran allumé/);
    assert.equal(isExpectedSpoofFailure(LOCKED_AFTER_WAIT), true);
  });

  it("still reads an old-style DeviceLocked failure as a locked iPhone", () => {
    assert.match(humanizePmd3Error(LOCKED_MOUNT), /L'iPhone est verrouillé/);
  });
});

describe("real image failures stay reported", () => {
  it("reports a failed mount and a missing manifest entry", () => {
    assert.equal(isExpectedSpoofFailure(NO_IDENTITY), false);
    assert.equal(isExpectedSpoofFailure(LOCKED_MOUNT), false);
    assert.equal(isExpectedSpoofFailure(""), false);
    assert.equal(isExpectedSpoofFailure(undefined), false);
    assert.match(humanizePmd3Error(NO_IDENTITY), /n'a pas pu préparer ton iPhone/);
  });
});
