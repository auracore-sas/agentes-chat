import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { unpairedAt } from "../src/lib/server-choice";

const ROOT = join(import.meta.dir, "..");
const NO_SERVER = "https://unpaired.invalid";

/** The config as `expo prebuild` resolves it with this environment: `app.config.ts` reads it once, as it loads. */
function resolve(env: { EXPO_PUBLIC_API_URL?: string }) {
  const { EXPO_PUBLIC_API_URL: _url, ...rest } = process.env;
  const script = 'import config from "./app.config"; console.log(JSON.stringify(config({ config: {} })));';
  const run = Bun.spawnSync([process.execPath, "-e", script], { cwd: ROOT, env: { ...rest, ...env } });
  expect(run.stderr.toString()).toBe("");
  return JSON.parse(run.stdout.toString());
}

describe("Fork (brand): a build with no server of its own", () => {
  test("EXPO_PUBLIC_API_URL empty: no server, no website links, extra says it is blank", () => {
    const config = resolve({ EXPO_PUBLIC_API_URL: "" });
    expect(config.extra.blankServer).toBe(true);
    expect(config.extra.apiUrl).toBe(NO_SERVER);
    expect(config.ios.associatedDomains).toBeUndefined();
    expect(config.android.intentFilters).toBeUndefined();
  });

  test("a build with a server keeps its website links (unset stays the Cloud)", () => {
    const config = resolve({});
    expect(config.extra.blankServer).toBe(false);
    expect(config.extra.apiUrl).toBe("https://app.agentes.chat");
    expect(config.ios.associatedDomains).toEqual(["applinks:app.agentes.chat"]);
    expect(config.android.intentFilters.length).toBeGreaterThan(0);
  });

  test("unpaired only while the build carries no server and no server was chosen yet", () => {
    expect(unpairedAt(NO_SERVER, NO_SERVER, true)).toBe(true);
    expect(unpairedAt("https://chat.example.com", NO_SERVER, true)).toBe(false);
    expect(unpairedAt("https://app.agentes.chat", "https://app.agentes.chat", false)).toBe(false);
  });
});
