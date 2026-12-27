import assert from "node:assert/strict";
import { test } from "node:test";
import { createParts } from "./parts";

/** A server that answers when told to. */
function setup() {
  const calls: { key: string; ok: (data: unknown) => void; ko: (e: Error) => void }[] = [];
  let now = 0;
  const parts = createParts((part, period) => new Promise((ok, ko) => calls.push({ key: `${part}:${period}`, ok, ko })), () => now);
  return { parts, calls, later: (ms: number) => (now += ms) };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("one request for two askers, none again while fresh, old figures shown while new ones load", async () => {
  const { parts, calls, later } = setup();
  void parts.load("money", "7d");
  const done = parts.load("money", "7d");
  await tick();
  assert.equal(calls.length, 1);
  assert.deepEqual(parts.get("money", "7d"), { data: null, error: null, loading: true });
  calls[0].ok(1);
  await done;
  await parts.load("money", "7d");
  assert.equal(calls.length, 1);
  later(61_000);
  const again = parts.load("money", "7d");
  await tick();
  assert.deepEqual(parts.get("money", "7d"), { data: 1, error: null, loading: true });
  calls[1].ko(new Error("panne"));
  await again;
  assert.deepEqual(parts.get("money", "7d"), { data: 1, error: "panne", loading: false });
  // A failure is not fresh: it is asked again.
  void parts.load("money", "7d");
  await tick();
  assert.equal(calls.length, 3);
});

test("a change by hand shows in every period and is not undone by an older request", async () => {
  const { parts, calls } = setup();
  const first = parts.load("profit", "7d");
  await tick();
  calls[0].ok(["a"]);
  await first;
  void parts.load("profit", "7d", true);
  void parts.load("profit", "30d");
  await tick();
  parts.change<string[]>("profit", (list) => [...list, "b"]);
  calls[1].ok(["a"]);
  calls[2].ok(["a"]);
  await tick();
  assert.deepEqual(parts.get("profit", "7d").data, ["a", "b"]);
  // Nothing to edit yet: asked again, the old answer ignored.
  assert.equal(parts.get("profit", "30d").data, null);
  assert.equal(calls[3].key, "profit:30d");
  calls[3].ok(["a", "b"]);
  await tick();
  assert.deepEqual(parts.get("profit", "30d").data, ["a", "b"]);
});
