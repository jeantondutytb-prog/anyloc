import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { isThirdPartyOff, thirdPartyOffExpression } from "./third-party-off";

const page = (pathname: string, search = "") => {
  const kept = new Map<string, string>();
  const sessionStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  return { location: { pathname, search }, sessionStorage, URLSearchParams };
};

test("no visit recorder loads on the admin pages, which show client emails", () => {
  const cases: [string, string, boolean][] = [
    ["/admin", "", true],
    ["/admin/client/1", "", true],
    ["/administration", "", false],
    ["/", "", false],
    ["/", "?off=amplitude", true],
  ];
  for (const [pathname, search, off] of cases) {
    const at = page(pathname, search);
    assert.equal(runInNewContext(thirdPartyOffExpression("amplitude"), at), off, pathname + search);
    Object.assign(globalThis, { window: at, sessionStorage: at.sessionStorage });
    assert.equal(isThirdPartyOff("amplitude"), off, pathname + search);
  }
});
