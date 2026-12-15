// Decides when to sync and keeps a plain-words status for the screen.

import type { Tier } from '../crypto/vault-file';
import type { VaultSession } from '../session';
import { VAULT_KEY, type VaultStore } from '../storage/local-store';
import { type DriveApi, DriveAuthError, GoogleDrive } from './drive';
import { DifferentVaultError, downloadVaultToDevice, loadSyncState, markUnsent, replaceWithDriveVault, syncOnce } from './engine';
import { syncAttachments } from './attachments';
import { GoogleAuth, NeedsSignInError } from './google-auth';
import { TamperedVaultError, VaultFormatError } from '../crypto/errors';

export type SyncStatus =
  | { kind: 'off' }
  | { kind: 'needs-sign-in' }
  | { kind: 'syncing' }
  | { kind: 'ok'; at: number; changedHere: boolean }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

const PERIODIC_MS = 5 * 60_000;

export class SyncController {
  readonly enabled: boolean;
  private readonly auth: GoogleAuth | null;
  private readonly drive: DriveApi | null;
  private session: VaultSession | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private periodic: ReturnType<typeof setInterval> | null = null;
  private running: Promise<void> | null = null;
  private again = false;
  status: SyncStatus = { kind: 'off' };
  connectedBefore = false;

  constructor(
    private readonly store: VaultStore,
    clientId: string,
    private readonly onStatus: (s: SyncStatus) => void,
  ) {
    this.enabled = clientId.length > 0;
    this.auth = this.enabled ? new GoogleAuth(clientId) : null;
    this.drive = this.auth ? new GoogleDrive(() => this.auth!.getToken()) : null;
  }

  /** Reads whether this device has synced before, and if so loads Google's library early. */
  async init(): Promise<void> {
    if (!this.enabled) return;
    this.connectedBefore = (await loadSyncState(this.store)).fileId !== null;
    if (this.connectedBefore) void this.prepare();
  }

  prepare(): Promise<void> {
    return this.auth?.prepare().catch(() => undefined) ?? Promise.resolve();
  }

  get authReady(): boolean {
    return !!this.auth?.ready;
  }

  /**
   * Call directly inside the Unlock tap: if this device syncs, quietly get a
   * Drive pass now, while the browser still allows the sign-in window.
   */
  signInDuringTap(): void {
    if (!this.auth || !this.connectedBefore || !this.auth.ready || this.auth.hasToken()) return;
    this.auth.signIn().then(
      () => this.schedule(0),
      () => this.setStatus({ kind: 'needs-sign-in' }),
    );
  }

  /** "Connect Google Drive" button. Must be called straight from the tap. */
  async connectFromTap(): Promise<void> {
    if (!this.auth) return;
    try {
      await this.auth.signIn();
      this.connectedBefore = true;
      await this.syncNow();
    } catch {
      this.setStatus({ kind: 'needs-sign-in' });
    }
  }

  /** Second device: "Get my vault from Google Drive". Returns false if Drive has none. */
  async fetchVaultFromTap(): Promise<boolean> {
    if (!this.auth || !this.drive) return false;
    await this.auth.signIn();
    const found = await downloadVaultToDevice(this.drive, this.store, VAULT_KEY);
    if (found) this.connectedBefore = true;
    return found;
  }

  /**
   * "Use the vault in Google Drive instead" (locked screen, after he confirms):
   * replaces this device's vault with Drive's. Returns false if Drive has none.
   */
  async replaceFromTap(): Promise<boolean> {
    if (!this.auth || !this.drive || this.session) return false;
    await this.auth.signIn();
    const found = await replaceWithDriveVault(this.drive, this.store, VAULT_KEY);
    if (found) this.connectedBefore = true;
    return found;
  }

  attach(session: VaultSession): void {
    this.session = session;
    if (!this.enabled) return;
    this.periodic = setInterval(() => this.schedule(0), PERIODIC_MS);
    this.setStatus(this.auth!.hasToken() ? { kind: 'syncing' } : this.connectedBefore ? { kind: 'syncing' } : { kind: 'needs-sign-in' });
    this.schedule(0);
  }

  detach(): void {
    this.session = null;
    if (this.timer) clearTimeout(this.timer);
    if (this.periodic) clearInterval(this.periodic);
    this.timer = this.periodic = null;
    // The Google pass stays in memory (never saved) until it runs out, about an
    // hour. A Face ID unlock can't open Google's window, so without this every
    // Face ID unlock would need a tap on "Sync now". Locked, nothing syncs.
  }

  /** Hook for VaultSession.onSaved: remember the change, then sync soon. */
  async onSaved(tiers: Tier[]): Promise<void> {
    if (!this.enabled) return;
    await markUnsent(this.store, tiers);
    this.schedule(1500);
  }

  schedule(delayMs: number): void {
    if (!this.enabled || !this.session) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.syncNow(), delayMs);
  }

  async syncNow(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.doSync().finally(() => {
      this.running = null;
      if (this.again) {
        this.again = false;
        this.schedule(0);
      }
    });
    return this.running;
  }

  private async doSync(): Promise<void> {
    const session = this.session;
    if (!session || !this.drive || !this.auth) return;
    if (!this.auth.hasToken()) {
      this.setStatus({ kind: 'needs-sign-in' });
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setStatus({ kind: 'offline' });
      return;
    }
    this.setStatus({ kind: 'syncing' });
    try {
      const outcome = await session.exclusive(() => syncOnce(session, this.drive!, this.store));
      // Documents are big, so they're copied outside the edit queue (edits stay quick).
      await syncAttachments(session, this.drive!, this.store);
      if (this.session === session) {
        this.setStatus({ kind: 'ok', at: Date.now(), changedHere: outcome === 'pulled' || outcome === 'merged' });
      }
    } catch (err) {
      if (this.session !== session) return;
      if (err instanceof NeedsSignInError || err instanceof DriveAuthError) {
        this.auth.forget();
        this.setStatus({ kind: 'needs-sign-in' });
      } else if (err instanceof TypeError) {
        this.setStatus({ kind: 'offline' });
      } else if (err instanceof DifferentVaultError) {
        this.setStatus({ kind: 'error', message: err.message });
      } else if (err instanceof TamperedVaultError || err instanceof VaultFormatError) {
        this.setStatus({
          kind: 'error',
          message: 'The copy in Google Drive looks damaged or changed, so it wasn’t used. Your vault on this device is fine.',
        });
      } else {
        this.setStatus({ kind: 'error', message: 'Couldn’t sync with Google Drive. Will try again shortly.' });
      }
    }
  }

  private setStatus(s: SyncStatus): void {
    this.status = s;
    this.onStatus(s);
  }
}
