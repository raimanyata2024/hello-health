// Slows down anyone guessing a PIN or a 4-digit code. Eight wrong tries from one address lock that address out for 15 minutes.
const WINDOW = 15 * 60_000;
const MAX_PER_ADDRESS = 8;
const MAX_ALL_CODES = 120; // wrong 4-digit codes from everywhere, so many addresses cannot add up to a full guess
const fails = new Map();
let codeFails = [];

const recent = (list, now) => list.filter((t) => now - t < WINDOW);
export function failed(ip, kind = 'pin') {
  const now = Date.now();
  fails.set(ip, [...recent(fails.get(ip) || [], now), now]);
  if (kind === 'code') codeFails = [...recent(codeFails, now), now];
  if (fails.size > 5000) fails.delete(fails.keys().next().value);
}
export const succeeded = (ip) => fails.delete(ip);
export const isLocked = (ip) => recent(fails.get(ip) || [], Date.now()).length >= MAX_PER_ADDRESS;
export const codesLocked = () => recent(codeFails, Date.now()).length >= MAX_ALL_CODES;
export const resetGuard = () => { fails.clear(); codeFails = []; };
