/**
 * PIN hashing and session-token signing. Internal to the application module:
 * pages and route handlers never see a PIN hash or verify a token themselves.
 */
import {
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const SALT_BYTES = 16;
const KEY_BYTES = 32;

/** "scrypt$<salt>$<key>" (base64url) with a fresh random salt. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await scrypt(pin, salt, KEY_BYTES);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

/** Constant-time check of `pin` against a `hashPin` result. */
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [scheme, saltText, keyText] = stored.split("$");
  if (scheme !== "scrypt" || !saltText || !keyText) return false;
  const expected = Buffer.from(keyText, "base64url");
  const actual = await scrypt(pin, Buffer.from(saltText, "base64url"), expected.length);
  return timingSafeEqual(actual, expected);
}

function sign(participantId: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(participantId).digest();
}

/** Session token: "<participantId>.<HMAC-SHA256(participantId)>". */
export function signSessionToken(participantId: string, secret: string): string {
  return `${participantId}.${sign(participantId, secret).toString("base64url")}`;
}

/**
 * The participant ID a token was signed for, or `null` if the token is
 * malformed or its signature is wrong. Whether that participant exists (and
 * in which room) is the caller's check.
 */
export function readSessionToken(token: string, secret: string): string | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const participantId = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), "base64url");
  const expected = sign(participantId, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return participantId;
}
