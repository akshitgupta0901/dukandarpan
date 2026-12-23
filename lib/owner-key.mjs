/**
 * Owner keys for managing searches without a login (server only). When a search is added, a random key is made,
 * only its SHA-256 hash is stored (queries.owner_key_hash), and the key itself goes back to that browser once.
 * Whoever holds the key can edit or archive the search. Keys are never logged and never stored in plain text.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** 32 random bytes as base64url: 43 characters, safe in a URL fragment and in an HTTP header. */
export function generateOwnerKey() {
  return randomBytes(32).toString("base64url");
}

const KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Whether a string has the shape of a key (cheap check before any hashing). */
export function isOwnerKeyShape(key) {
  return typeof key === "string" && KEY_PATTERN.test(key);
}

export function hashOwnerKey(key) {
  return createHash("sha256").update(String(key), "utf8").digest("hex");
}

/**
 * Whether `key` matches the stored hash. Both sides are compared as fixed-length SHA-256 digests with
 * timingSafeEqual, so the time taken says nothing about how much of the key was right.
 */
export function verifyOwnerKey(key, storedHash) {
  if (!isOwnerKeyShape(key) || typeof storedHash !== "string" || !/^[0-9a-f]{64}$/.test(storedHash)) return false;
  const given = Buffer.from(hashOwnerKey(key), "hex");
  const stored = Buffer.from(storedHash, "hex");
  return given.length === stored.length && timingSafeEqual(given, stored);
}
