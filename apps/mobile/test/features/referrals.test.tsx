import { afterEach, expect, test } from "bun:test";
import { offersReferrals } from "../../src/features/me/logic";
import { asked, meWithRole, phone, press, pressable, seedState, show } from "../render";

const { Platform } = await import("react-native");
const { MeScreen } = await import("../../src/features/me/MeScreen");

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
});

const selfHosted = () => {
  const state = seedState();
  state.authConfig = { ...state.authConfig, cloud: false };
  return state;
};

test("Affiliates shows only where the server has a referral service", () => {
  const server = { socialProviders: { google: false, github: false }, signupOpen: false, firstRun: false };
  expect(offersReferrals(undefined)).toBe(false);
  expect(offersReferrals(server)).toBe(false);
  expect(offersReferrals({ ...server, referralsUrl: null })).toBe(false);
  expect(offersReferrals({ ...server, referralsUrl: "https://refer.example.com" })).toBe(true);
});

test("hidden in this brand: self-hosted servers show no Cloud affiliate row on Android, owner or member, nor on iPhone", async () => {
  Platform.OS = "android";
  const { state } = await show(<MeScreen />, { state: selfHosted() });
  expect(pressable("Affiliates")).toBeNull();
  expect(phone.links).toEqual([]);
  expect(asked(state, "account.referralsLink")).toEqual([]);
  const member = selfHosted();
  meWithRole(member, ["configure"]);
  await show(<MeScreen />, { state: member });
  expect(pressable("Affiliates")).toBeNull();
  Platform.OS = "ios";
  await show(<MeScreen />, { state: selfHosted() });
  expect(pressable("Affiliates")).toBeNull();
});
