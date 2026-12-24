// Passwords and API keys in sync and in exported settings files are sealed with a passphrase the user picks.
// The passphrase never leaves the device: it's typed once on each device and kept there. Without it the sealed
// part can't be read by anyone, including Google, the developer, or someone who gets hold of the file.
// AES-GCM with a key from PBKDF2-SHA-256 (310,000 rounds) and a random salt and IV each time.
import type { Sealed } from './state';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const ROUNDS = 310_000;

async function keyFor(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: ROUNDS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(value: unknown, pass: string): Promise<Sealed> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(pass, salt);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(JSON.stringify(value))));
  return { salt: b64(salt), iv: b64(iv), data: b64(data) };
}

/** The sealed value, or throws "wrong passphrase" (AES-GCM refuses a wrong key). */
export async function unseal<T>(s: Sealed, pass: string): Promise<T> {
  const key = await keyFor(pass, unb64(s.salt));
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) as BufferSource }, key, unb64(s.data) as BufferSource);
    return JSON.parse(dec.decode(plain)) as T;
  } catch { throw new Error('Wrong passphrase'); }
}
