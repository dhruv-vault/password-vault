// Talking to Face ID / Touch ID through the browser's passkey support (WebAuthn,
// with the "PRF" extension). Only this file touches navigator.credentials.

import { randomBytes } from './crypto/aead';
import type { Bytes } from './crypto/encoding';

/** This browser or device can't do Face ID / Touch ID for the vault. */
export class BiometricUnsupportedError extends Error {
  constructor() {
    super('This device or browser can’t use Face ID / Touch ID for the vault. Keep using your master password here.');
    this.name = 'BiometricUnsupportedError';
  }
}

/** He cancelled the Face ID / Touch ID prompt, or it timed out. */
export class BiometricCancelledError extends Error {
  constructor() {
    super('Face ID / Touch ID was cancelled.');
    this.name = 'BiometricCancelledError';
  }
}

type PrfResults = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer | ArrayBufferView } } };

function toBytes(v: ArrayBuffer | ArrayBufferView): Bytes {
  return v instanceof ArrayBuffer ? new Uint8Array(v.slice(0)) : new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) as ArrayBuffer);
}

function translate(err: unknown): Error {
  if (err instanceof BiometricUnsupportedError || err instanceof BiometricCancelledError) return err;
  if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'AbortError')) return new BiometricCancelledError();
  if (err instanceof DOMException && err.name === 'NotSupportedError') return new BiometricUnsupportedError();
  return err instanceof Error ? err : new Error('Face ID / Touch ID didn’t work. Please try again.');
}

/** Is there a built-in Face ID / Touch ID / fingerprint reader the browser can use? */
export async function biometricsAvailable(): Promise<boolean> {
  try {
    if (typeof PublicKeyCredential === 'undefined' || !navigator.credentials) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * Makes a passkey on this device. Returns its id, and its PRF secret when the
 * device gives it straight away (otherwise call biometricPrf on a second tap).
 */
export async function createBiometricPasskey(prfSalt: Bytes): Promise<{ credentialId: Bytes; prfOutput: Bytes | null }> {
  let cred: PublicKeyCredential;
  try {
    cred = (await navigator.credentials.create({
      publicKey: {
        rp: { name: 'Vault' },
        user: { id: randomBytes(16), name: 'Vault', displayName: 'Vault on this device' },
        challenge: randomBytes(32),
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
        attestation: 'none',
        timeout: 60_000,
        extensions: { prf: { eval: { first: prfSalt } } } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential;
  } catch (err) {
    throw translate(err);
  }
  if (!cred) throw new BiometricCancelledError();
  const ext = cred.getClientExtensionResults() as PrfResults;
  if (!ext.prf?.enabled && !ext.prf?.results?.first) throw new BiometricUnsupportedError();
  const credentialId = new Uint8Array(cred.rawId.slice(0));
  const first = ext.prf.results?.first;
  return { credentialId, prfOutput: first ? toBytes(first) : null };
}

/** Asks for Face ID / Touch ID and returns the passkey's PRF secret. */
export async function biometricPrf(credentialId: Bytes, prfSalt: Bytes): Promise<Bytes> {
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{ type: 'public-key', id: credentialId }],
        userVerification: 'required',
        timeout: 60_000,
        extensions: { prf: { eval: { first: prfSalt } } } as AuthenticationExtensionsClientInputs,
      },
    })) as PublicKeyCredential | null;
  } catch (err) {
    throw translate(err);
  }
  if (!cred) throw new BiometricCancelledError();
  const first = (cred.getClientExtensionResults() as PrfResults).prf?.results?.first;
  if (!first) throw new BiometricUnsupportedError();
  return toBytes(first);
}

/**
 * Does the browser still count us as inside the tap that started this? Used to
 * decide whether Google's sign-in window may open after Face ID has finished.
 * Browsers that can't say get "no", so a phone never shows a blocked-window warning.
 */
export function stillInTap(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation;
  return ua?.isActive === true;
}
