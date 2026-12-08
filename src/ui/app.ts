// The screens: first-time setup, unlock, list, view, add/edit.

import { AutoLock } from '../autolock';
import { AutoClearClipboard } from '../clipboard';
import { TamperedVaultError, VaultFormatError, WrongAnswersError, WrongPasswordError } from '../crypto/errors';
import { ANSWERS_NEEDED, QUESTION_COUNT, SUGGESTED_QUESTIONS } from '../crypto/recovery';
import {
  type Attachment,
  type Entry,
  type EntryFields,
  type Field,
  type FieldType,
  type Kind,
  type Note,
  CATEGORIES,
  allCategories,
  isArchived,
  pickableKinds,
  MAX_ATTACHMENT_BYTES,
  MAX_NOTE_LENGTH,
  kindInfo,
  liveAttachments,
  liveNotes,
  mainSecret,
  newField,
  sizeInWords,
  starterFields,
} from '../model';
import { VaultSession } from '../session';
import {
  APP_NAME,
  CLIPBOARD_CLEAR_MS,
  MIN_MASTER_LENGTH,
} from '../settings';
import { type ListOrder, saveListOrder, savedListOrder } from './list-order';
import { EVERYDAY_CHOICES, IMPORTANT_CHOICES, choiceLabel, importantHardLimitMs, saveLockTimes, savedLockTimes, type LockChoice } from '../lock-times';
import type { VaultStore } from '../storage/local-store';
import { GOOGLE_CLIENT_ID } from '../config';
import { SyncController, type SyncStatus } from '../sync/controller';
import { clear, h, icon } from './dom';
import { BIOMETRIC_KEY, BiometricOutdatedError, newPrfSalt, openEverydayKey, openImportantKey, opensImportant, parseBiometricRecord, sealEverydayKey } from '../crypto/biometric';
import { base64ToBytes } from '../crypto/encoding';
import { BiometricCancelledError, BiometricUnsupportedError, biometricPrf, biometricsAvailable, createBiometricPasskey } from '../biometric-device';
import { THEMES, type Theme, applyTheme, savedTheme } from './themes';

type Screen =
  | { name: 'loading' }
  | { name: 'setup' }
  | { name: 'unlock'; message?: string }
  | { name: 'list' }
  | { name: 'view'; id: string }
  | { name: 'edit'; id: string | null; prefill?: string; kind?: Kind }
  | { name: 'kit'; afterSetup: boolean }
  | { name: 'settings' }
  | { name: 'kindedit'; id: string | null }
  | { name: 'questions'; afterSetup: boolean }
  | { name: 'recover'; questions: string[] }
  | { name: 'newpw'; afterRecovery: boolean };

/** The "+ New category…" choice in an item's category list. */
const NEW_CATEGORY = '\u0000new';
const CATEGORY_LIST = CATEGORIES.join(', ');

export interface AppDeps {
  root: HTMLElement;
  store: VaultStore;
  clipboard?: AutoClearClipboard;
  /** Override for tests; defaults to the configured client ID. */
  googleClientId?: string;
  /** Called after the vault locks (used to switch to a newly published version). */
  onLocked?: () => void;
}

/**
 * Attributes that ask browsers and password-manager extensions not to offer to
 * save what's typed (so nothing ends up in iCloud Keychain or Google's manager).
 */
/**
 * Master password and recovery answer boxes. They are plain text boxes drawn as
 * dots, not "password" boxes, so Safari, Chrome and password managers don't
 * recognise them: nothing is offered for saving to the Keychain or filled in,
 * and the keyboard doesn't learn or suggest what's typed. There's no Show button
 * (his rule: the master password is typed or opened with Face ID, never shown).
 * Browsers that can't draw a text box as dots get an ordinary password box.
 */
const CAN_MASK = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('-webkit-text-security', 'disc');
const SECRET = {
  type: CAN_MASK ? 'text' : 'password',
  // Not 'secret': that class is the tap-to-show password button and strips a box's padding and height.
  class: 'masked',
  autocapitalize: 'off',
  autocorrect: 'off',
  spellcheck: 'false',
  translate: 'no',
} as const;

const NO_SAVE = { autocomplete: 'off', 'data-1p-ignore': 'true', 'data-lpignore': 'true', 'data-form-type': 'other' } as const;

export function safeWebsiteUrl(website: string): string | null {
  const trimmed = website.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** The vault dial emblem (drawn entirely in CSS). */
function dial(mini = false): HTMLElement {
  return h('div', { class: mini ? 'dial mini' : 'dial', 'aria-hidden': 'true' }, h('span', { class: 'dial-ticks' }), h('span', { class: 'dial-hub' }));
}

/** A letter tile coloured by the entry's name (8 colours, picked from the name). */
function avatar(name: string, big = false): HTMLElement {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  return h('span', { class: `avatar hue-${hash % 8}${big ? ' big' : ''}`, 'aria-hidden': 'true' }, letter);
}

/** True on a computer with a mouse (where jumping straight into the search box helps). */
const hasMouse = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;

/**
 * A password shown large, one letter at a time, with numbers and symbols coloured
 * differently so it's easy to read when typing it on a TV or another device.
 */
function readablePassword(password: string): HTMLElement {
  const out = h('span', { class: 'readable' });
  for (const ch of password) {
    const kind = /[0-9]/.test(ch) ? 'digit' : /[\p{L}]/u.test(ch) ? 'letter' : 'symbol';
    out.append(h('span', { class: kind }, ch === ' ' ? '\u2423' : ch));
  }
  return out;
}

/** Marks a form busy (spins the dial) while a slow step runs. */
function busy(form: EventTarget | null, on: boolean): void {
  if (form instanceof HTMLElement) form.classList.toggle('busy', on);
}

/** A note's date and time in his own time zone, e.g. "Nov 28, 2026, 1:55 PM". */
export function formatWhen(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** A date box's value (2030-05-01) in words (May 1, 2030). Anything else is shown as typed. */
export function formatDay(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Shown when a Google Drive button is tapped with no internet. */
export const NO_INTERNET = 'No internet right now. Connect to Wi-Fi or mobile data, then try again.';

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function friendlyError(err: unknown): string {
  if (err instanceof WrongPasswordError) return 'That master password didn’t work. Please try again.';
  if (err instanceof WrongAnswersError) return err.message;
  if (err instanceof BiometricOutdatedError || err instanceof BiometricUnsupportedError || err instanceof BiometricCancelledError) return err.message;
  if (err instanceof TamperedVaultError) return 'The saved vault looks damaged or changed, so it won’t open.';
  if (err instanceof VaultFormatError) return err.message;
  if (err instanceof Error && err.message && !/\b(key|password)\b.*[:=]/i.test(err.message)) return err.message;
  return 'Something went wrong. Please try again.';
}

export class App {
  private session: VaultSession | null = null;
  private screen: Screen = { name: 'loading' };
  private query = '';
  /** The list shows his archived items instead of the everyday ones. */
  private listArchived = false;
  private autolock: AutoLock | null = null;
  private importantLock: AutoLock | null = null;
  private readonly clipboard: AutoClearClipboard;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly sync: SyncController;

  constructor(private readonly deps: AppDeps) {
    this.clipboard =
      deps.clipboard ?? new AutoClearClipboard(navigator.clipboard, CLIPBOARD_CLEAR_MS);
    this.sync = new SyncController(deps.store, deps.googleClientId ?? GOOGLE_CLIENT_ID, (s) => {
      // New entries arrived from another device: refresh the list or entry being viewed.
      if (s.kind === 'ok' && s.changedHere && (this.screen.name === 'list' || this.screen.name === 'view')) {
        this.render();
      } else {
        this.renderSyncStatus();
      }
    });
  }

  private readonly sessionOptions = { onSaved: (tiers: ('everyday' | 'important')[]) => this.sync.onSaved(tiers) };

  async start(): Promise<void> {
    const activity = () => {
      this.autolock?.touch();
      this.importantLock?.touch();
      // Safari only allows clipboard writes during a tap or key press, so an owed wipe is retried here.
      if (this.clipboard.owesClear) void this.clipboard.clearNow();
    };
    for (const evt of ['pointerdown', 'keydown', 'scroll', 'touchstart']) {
      document.addEventListener(evt, activity, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        // Leaving the app (often to paste a username into a login page): the screen
        // is blanked so the phone's app-switcher picture shows nothing. Important
        // stays open only if he's back within a minute (checked on return).
        document.body.classList.add('privacy');
      } else {
        document.body.classList.remove('privacy');
      }
      if (document.visibilityState === 'visible') {
        this.checkImportantOnReturn();
        this.autolock?.check();
        this.sync.schedule(0);
        if (this.clipboard.owesClear) void this.clipboard.clearNow();
      }
    });
    // Closing the tab or app: forget everything.
    window.addEventListener('pagehide', () => this.lock());

    window.addEventListener('online', () => {
      this.renderSyncStatus();
      this.sync.schedule(0);
    });
    window.addEventListener('offline', () => this.renderSyncStatus());
    // Turning a tablet, opening a foldable or resizing a window can switch between
    // one column and two; redraw when that happens (never mid-typing on a form).
    this.wideQuery?.addEventListener('change', () => {
      const n = this.screen.name;
      if (n === 'list' || n === 'view') this.render();
    });
    await this.sync.init();
    const exists = await VaultSession.exists(this.deps.store);
    this.go(exists ? { name: 'unlock' } : { name: 'setup' });
  }

  // -------------------------------------------------------------------------

  private go(screen: Screen): void {
    const moved = JSON.stringify(screen) !== JSON.stringify(this.screen);
    this.screen = screen;
    this.render();
    // A new screen starts at the top (small screens would otherwise open halfway down).
    if (moved && !(this.wide && (screen.name === 'view' || screen.name === 'edit'))) window.scrollTo?.(0, 0);
  }

  /** Locks just the Important entries (they need the master password again). */
  private lockImportant(rerender = true): void {
    if (this.importantMax) clearTimeout(this.importantMax);
    this.importantMax = null;
    this.importantLock?.stop();
    this.importantLock = null;
    if (!this.session?.isUnlocked('important')) return;
    this.session.lockTier('important');
    if (!rerender) {
      // Re-render on return so nothing Important is left on screen.
      if (this.screen.name === 'view' || this.screen.name === 'edit') this.screen = { name: 'list' };
      this.render();
      return;
    }
    const s = this.screen;
    if ((s.name === 'view' || s.name === 'edit') && s.id && !this.session.get(s.id)) {
      // Say so when an edit he hadn't saved was closed, so a lost change is never a mystery.
      const wasEditing = s.name === 'edit';
      this.go({ name: 'list' });
      this.toast(wasEditing ? 'Locked again. Your edit wasn’t saved.' : 'Important entries locked again.');
    } else if (s.name === 'list') {
      this.render();
    }
  }

  /** Asks for the master password and opens the Important entries. Resolves true if opened. */
  private askToUnlockImportant(reason: string): Promise<boolean> {
    return new Promise((resolve) => {
      const pw = h('input', { ...SECRET, id: 'imp-pw', ...NO_SAVE });
      const error = h('p', { class: 'error', role: 'alert' });
      const ok = h('button', { type: 'submit', class: 'primary' }, 'Unlock');
      const bio = h('div', { class: 'bio-unlock' });
      const close = (result: boolean) => {
        pw.value = '';
        dialog.remove();
        resolve(result);
      };
      const dialog = h(
        'div',
        { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'imp-title' },
        h(
          'form',
          {
            class: 'card',
            onsubmit: async (e: Event) => {
              e.preventDefault();
              if (!pw.value || !this.session) return;
              ok.disabled = true;
              ok.textContent = 'Unlocking…';
              try {
                await this.session.unlockTier(pw.value, 'important');
                this.startImportantTimer();
                this.sync.schedule(0);
                close(true);
              } catch (err) {
                pw.value = '';
                error.textContent = friendlyError(err);
                ok.disabled = false;
                ok.textContent = 'Unlock';
                pw.focus();
              }
            },
          },
          h('h2', { id: 'imp-title' }, icon('star'), ' Important entries'),
          h('p', {}, reason),
          bio,
          h('label', { for: 'imp-pw' }, 'Master password'),
          h('div', { class: 'pw-box' }, pw),
          error,
          h(
            'div',
            { class: 'actions' },
            h('button', { type: 'button', onclick: () => close(false) }, 'Cancel'),
            ok,
          ),
        ),
      );
      this.deps.root.append(dialog);
      pw.focus();
      // A fresh Face ID / Touch ID can open Important too, where he switched that on for this device.
      void this.biometricRecord().then(async (record) => {
        if (!record || !opensImportant(record) || !(await biometricsAvailable()) || !dialog.isConnected) return;
        const btn = h('button', { type: 'button', class: 'primary bio-btn' }, 'Use Face ID / Touch ID');
        btn.addEventListener('click', async () => {
          if (!this.session) return;
          error.textContent = '';
          btn.disabled = true;
          try {
            const prf = await biometricPrf(base64ToBytes(record.credentialId), base64ToBytes(record.prfSalt));
            const key = await openImportantKey(prf, record, this.session.vaultFile);
            await this.session.unlockTierWithKey('important', key);
            this.startImportantTimer();
            this.sync.schedule(0);
            close(true);
          } catch (err) {
            if (err instanceof BiometricOutdatedError) {
              await this.deps.store.delete(BIOMETRIC_KEY);
              bio.remove();
            }
            error.textContent =
              err instanceof BiometricCancelledError ? 'Face ID / Touch ID didn’t finish. Try again, or type your master password.' : friendlyError(err);
            btn.disabled = false;
          }
        });
        bio.append(btn, h('p', { class: 'or' }, 'or type your master password'));
      });
    });
  }

  private importantMax: ReturnType<typeof setTimeout> | null = null;
  private importantOpenedAt = 0;

  /**
   * Back in the app: Important locks if he was away (or idle) a minute or more, or
   * if it has been open longer than the hard limit. Phones pause timers in the
   * background, so this works from the clock rather than the timers.
   */
  private checkImportantOnReturn(): void {
    if (!this.session?.isUnlocked('important')) return;
    if (Date.now() - this.importantOpenedAt >= importantHardLimitMs(savedLockTimes().importantMs)) this.lockImportant(true);
    else this.importantLock?.check();
  }

  private startImportantTimer(): void {
    this.importantOpenedAt = Date.now();
    this.armImportantTimers();
  }

  /** (Re)starts Important's idle timer and hard limit from this device's chosen time, keeping when it was opened. */
  private armImportantTimers(): void {
    this.importantLock?.stop();
    if (this.importantMax) clearTimeout(this.importantMax);
    const { importantMs } = savedLockTimes();
    // Hard limit: Important locks again a few minutes after unlocking, however busy he is.
    const left = importantHardLimitMs(importantMs) - (Date.now() - this.importantOpenedAt);
    this.importantMax = setTimeout(() => this.lockImportant(true), Math.max(0, left));
    this.importantLock = new AutoLock({
      timeoutMs: importantMs,
      checkEveryMs: 2_000,
      onLock: () => this.lockImportant(true),
    });
    this.importantLock.start();
  }

  /** Starts the everyday auto-lock with this device's chosen time. */
  private armEverydayLock(): void {
    this.autolock?.stop();
    this.autolock = new AutoLock({
      timeoutMs: savedLockTimes().everydayMs,
      onLock: () =>
        this.lock(
          this.screen.name === 'edit'
            ? 'Locked because nobody was using it. What you were typing wasn’t saved.'
            : 'Locked because nobody was using it.',
        ),
    });
    this.autolock.start();
  }

  lock(message?: string): void {
    this.importantLock?.stop();
    this.importantLock = null;
    this.autolock?.stop();
    this.autolock = null;
    this.sync.detach();
    this.session?.lock();
    this.session = null;
    this.query = '';
    this.listArchived = false;
    void this.clipboard.clearNow();
    if (this.screen.name !== 'setup' && this.screen.name !== 'loading' && this.screen.name !== 'recover') {
      this.go({ name: 'unlock', message });
    }
    this.deps.onLocked?.();
  }

  /**
   * True when nothing would be lost by reloading the page: the vault is locked,
   * the unlock screen is showing and nothing has been typed into it.
   */
  get safeToReload(): boolean {
    if (this.session || this.screen.name !== 'unlock') return false;
    return !Array.from(this.deps.root.querySelectorAll('input')).some((i) => i.value);
  }

  private startSession(session: VaultSession, first: Screen = { name: 'list' }): void {
    this.session = session;
    this.armEverydayLock();
    this.go(first);
    this.sync.attach(session);
  }

  private toast(text: string): void {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  private async copy(text: string, what: string, button?: HTMLButtonElement): Promise<void> {
    try {
      await this.clipboard.copy(text);
      this.toast(`${what} copied · clears in ${CLIPBOARD_CLEAR_MS / 1000} s`);
      if (button) {
        const label = button.textContent;
        button.textContent = 'Copied ✓';
        button.classList.add('done');
        setTimeout(() => {
          button.textContent = label;
          button.classList.remove('done');
        }, 1600);
      }
    } catch {
      this.toast('Couldn’t copy. Please try again.');
    }
  }

  // -------------------------------------------------------------------------

  private render(): void {
    const { root } = this.deps;
    clear(root);
    const view = this.renderScreen();
    root.append(view, h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }));
    const focus = root.querySelector<HTMLElement>('[data-autofocus]');
    focus?.focus();
  }

  private renderScreen(): HTMLElement {
    switch (this.screen.name) {
      case 'loading':
        return h('section', { class: 'card center' }, h('p', {}, 'Opening…'));
      case 'setup':
        return this.renderSetup();
      case 'unlock':
        return this.renderUnlock(this.screen.message);
      case 'list':
        return this.wide ? this.renderSplit(null) : this.renderList();
      case 'view':
        return this.wide ? this.renderSplit(this.screen.id, this.renderView(this.screen.id, true)) : this.renderView(this.screen.id);
      case 'edit':
        return this.wide
          ? this.renderSplit(this.screen.id, this.renderEdit(this.screen.id, this.screen.prefill, true, this.screen.kind))
          : this.renderEdit(this.screen.id, this.screen.prefill, false, this.screen.kind);
      case 'kit':
        return this.renderKit(this.screen.afterSetup);
      case 'settings':
        return this.renderSettings();
      case 'kindedit':
        return this.renderKindEditor(this.screen.id);
      case 'questions':
        return this.renderQuestions(this.screen.afterSetup);
      case 'recover':
        return this.renderRecover(this.screen.questions);
      case 'newpw':
        return this.renderNewPassword(this.screen.afterRecovery);
    }
  }

  private renderSetup(): HTMLElement {
    const pw = h('input', { ...SECRET, id: 'pw', ...NO_SAVE, 'data-autofocus': true });
    const pw2 = h('input', { ...SECRET, id: 'pw2', ...NO_SAVE });
    const understood = h('input', { type: 'checkbox', id: 'understood' });
    const error = h('p', { class: 'error', role: 'alert' });
    const button = h('button', { type: 'submit', class: 'primary' }, 'Create my vault');

    const form = h(
      'form',
      {
        class: 'card auth',
        onsubmit: async (e: Event) => {
          e.preventDefault();
          error.textContent = '';
          if (pw.value.length < MIN_MASTER_LENGTH) {
            error.textContent = `Please use at least ${MIN_MASTER_LENGTH} characters. Five or six random words works well.`;
            return;
          }
          if (pw.value !== pw2.value) {
            error.textContent = 'The two passwords don’t match.';
            return;
          }
          if (!understood.checked) {
            error.textContent = 'Please tick the box to confirm you understand nobody can reset it for you.';
            return;
          }
          button.disabled = true;
          button.textContent = 'Creating…';
          busy(form, true);
          try {
            const session = await VaultSession.create(pw.value, this.deps.store, this.sessionOptions);
            pw.value = '';
            pw2.value = '';
            this.startSession(session, { name: 'questions', afterSetup: true });
            this.startImportantTimer();
          } catch (err) {
            busy(form, false);
            error.textContent = friendlyError(err);
            button.disabled = false;
            button.textContent = 'Create my vault';
          }
        },
      },
      dial(),
      h('h1', {}, `Welcome to ${APP_NAME}`),
      h('p', { class: 'tagline' }, 'Choose one master password. It’s the only key to all your other passwords.'),
      h(
        'div',
        { class: 'warning' },
        h('strong', {}, 'Nobody can reset it for you. '),
        'If you forget the master password, the only other way in is the recovery questions you’ll set up next. Without either, nobody (not even us) can open your vault. Write the password on paper and keep it somewhere safe at home.',
      ),
      h('label', { for: 'pw' }, 'Master password'),
      h('div', { class: 'pw-box' }, pw),
      h('label', { for: 'pw2' }, 'Type it again'),
      h('div', { class: 'pw-box' }, pw2),
      h('label', { class: 'check', for: 'understood' }, understood, ' I understand nobody can reset it for me.'),
      error,
      button,
      this.sync.enabled ? this.renderFetchFromDrive() : null,
    );
    return form;
  }

  private renderFetchFromDrive(): HTMLElement {
    void this.sync.prepare();
    const note = h('p', { class: 'error', role: 'alert' });
    const btn = h('button', { type: 'button' }, 'Get my vault from Google Drive');
    btn.addEventListener('click', async () => {
      note.textContent = '';
      if (!this.sync.authReady) {
        note.textContent = isOffline() ? NO_INTERNET : 'Still connecting to Google. Try again in a moment.';
        void this.sync.prepare();
        return;
      }
      btn.disabled = true;
      try {
        const found = await this.sync.fetchVaultFromTap();
        if (found) this.go({ name: 'unlock', message: 'Your vault was copied from Google Drive. Unlock it with your master password.' });
        else note.textContent = 'No vault found in that Google Drive yet.';
      } catch (err) {
        note.textContent = friendlyError(err);
      } finally {
        btn.disabled = false;
      }
    });
    return h(
      'div',
      { class: 'drive-fetch' },
      h('p', { class: 'muted' }, 'Already using Vault on another device?'),
      btn,
      note,
    );
  }

  private syncStatusText(s: SyncStatus): string {
    switch (s.kind) {
      case 'off':
        return '';
      case 'needs-sign-in':
        // With no internet he can't connect anyway; say so, so it doesn't look like Drive was unhooked.
        return isOffline() ? 'Offline. Changes are saved here and will sync later.' : 'Google Drive: not connected.';
      case 'syncing':
        return 'Syncing with Google Drive…';
      case 'ok':
        return '✓ Synced with Google Drive.';
      case 'offline':
        return 'Offline. Changes are saved here and will sync later.';
      case 'error':
        return s.message;
    }
  }

  private renderSyncStatus(): void {
    const el = document.getElementById('sync-status');
    if (!el) return;
    clear(el);
    const s = this.sync.status;
    el.className = `sync ${s.kind}`;
    el.append(this.syncStatusText(s));
    if ((s.kind === 'needs-sign-in' || s.kind === 'error') && !isOffline()) {
      const btn = h('button', { type: 'button', class: 'small' }, s.kind === 'error' ? 'Try again' : 'Connect Google Drive');
      btn.addEventListener('click', () => {
        if (!this.sync.authReady) {
          void this.sync.prepare().then(() => this.toast('Ready. Tap “Connect Google Drive” again.'));
          return;
        }
        void (s.kind === 'error' ? this.sync.syncNow() : this.sync.connectFromTap());
      });
      el.append(' ', btn);
    }
  }

  private renderUnlock(message?: string): HTMLElement {
    const pw = h('input', {
      ...SECRET,
      id: 'pw',
      ...NO_SAVE,
      'data-autofocus': true,
    });
    const error = h('p', { class: 'error', role: 'alert' });
    const button = h('button', { type: 'submit', class: 'primary' }, 'Unlock');
    const forgot = h('div', { class: 'forgot' });
    const bio = h('div', { class: 'bio-unlock' });
    void this.biometricRecord().then(async (record) => {
      if (!record || !(await biometricsAvailable())) return;
      const btn = h('button', { type: 'button', class: 'primary bio-btn' }, 'Unlock with Face ID / Touch ID');
      btn.addEventListener('click', async () => {
        error.textContent = '';
        this.sync.signInDuringTap();
        btn.disabled = true;
        try {
          const file = await VaultSession.savedFile(this.deps.store);
          if (!file) throw new Error('No vault on this device yet.');
          const prf = await biometricPrf(base64ToBytes(record.credentialId), base64ToBytes(record.prfSalt));
          const key = await openEverydayKey(prf, record, file);
          const session = await VaultSession.openWithEverydayKey(key, file, this.deps.store, this.sessionOptions);
          pw.value = '';
          this.startSession(session);
        } catch (err) {
          if (err instanceof BiometricOutdatedError) {
            await this.deps.store.delete(BIOMETRIC_KEY);
            bio.remove();
          }
          error.textContent =
            err instanceof BiometricCancelledError
              ? 'Face ID / Touch ID didn’t finish. Try again, or type your master password.'
              : friendlyError(err);
          btn.disabled = false;
        }
      });
      bio.append(btn, h('p', { class: 'or' }, 'or type your master password'));
    });
    void VaultSession.recoveryQuestions(this.deps.store).then((questions) => {
      if (!questions) return;
      forgot.append(
        h(
          'button',
          { type: 'button', class: 'ghost', onclick: () => this.go({ name: 'recover', questions }) },
          'Forgot it? Answer your recovery questions',
        ),
      );
    });
    return h(
      'form',
      {
        class: 'card auth',
        onsubmit: async (e: Event) => {
          e.preventDefault();
          if (!pw.value) return;
          error.textContent = '';
          this.sync.signInDuringTap();
          button.disabled = true;
          button.textContent = 'Unlocking…';
          busy(e.currentTarget, true);
          const form = e.currentTarget;
          try {
            // He has just typed the master password, so Important opens too (on its
            // own short timer) rather than asking for the same password again.
            const session = await VaultSession.open(pw.value, this.deps.store, ['everyday', 'important'], this.sessionOptions);
            pw.value = '';
            this.startSession(session);
            this.startImportantTimer();
          } catch (err) {
            busy(form, false);
            error.textContent = friendlyError(err);
            button.disabled = false;
            button.textContent = 'Unlock';
            // Keep what he typed, selected, so one slip doesn't mean typing it all again.
            pw.focus();
            pw.select();
          }
        },
      },
      dial(),
      h('h1', {}, APP_NAME),
      h('p', { class: 'tagline' }, message ?? 'Your passwords, under lock and key.'),
      bio,
      h('label', { for: 'pw' }, 'Master password'),
      h('div', { class: 'pw-box' }, pw),
      error,
      button,
      forgot,
      this.sync.enabled ? this.renderReplaceFromDrive() : null,
    );
  }

  /**
   * For a device that made its own vault before Google Drive was connected:
   * swap it for the one in Drive. Asks first, because this device's vault goes.
   */
  private renderReplaceFromDrive(): HTMLElement {
    void this.sync.prepare();
    const box = h('div', { class: 'drive-replace' });
    const note = h('p', { class: 'error', role: 'alert' });
    const ask = h('button', { type: 'button', class: 'ghost' }, 'Use the vault in Google Drive instead');
    const confirm = h('div', { class: 'warning', hidden: true });
    const yes = h('button', { type: 'button', class: 'danger' }, 'Replace the vault on this device');
    const no = h('button', { type: 'button' }, 'Cancel');
    confirm.append(
      h('strong', {}, 'This removes the vault on this device. '),
      'It is replaced with the one in your Google Drive, which opens with that vault’s master password. Anything saved only on this device is lost.',
      h('div', { class: 'actions' }, yes, no),
    );
    ask.addEventListener('click', () => {
      note.textContent = '';
      ask.hidden = true;
      confirm.hidden = false;
    });
    no.addEventListener('click', () => {
      confirm.hidden = true;
      ask.hidden = false;
    });
    yes.addEventListener('click', async () => {
      note.textContent = '';
      if (!this.sync.authReady) {
        note.textContent = isOffline() ? NO_INTERNET : 'Still connecting to Google. Try again in a moment.';
        void this.sync.prepare();
        return;
      }
      yes.disabled = no.disabled = true;
      try {
        const found = await this.sync.replaceFromTap();
        if (found) this.go({ name: 'unlock', message: 'Your vault was copied from Google Drive. Unlock it with its master password.' });
        else note.textContent = 'No vault found in that Google Drive yet. Nothing was changed.';
      } catch (err) {
        note.textContent = friendlyError(err);
      } finally {
        yes.disabled = no.disabled = false;
      }
    });
    box.append(ask, confirm, note);
    return box;
  }

  /**
   * The top bar. On the list it shows the app name; on other screens a "‹ Back"
   * in the same spot (always top-left, where thumbs and eyes expect it).
   */
  private header(back?: { label: string; onclick: () => void }): HTMLElement {
    const status = h('div', { id: 'sync-status', role: 'status' });
    queueMicrotask(() => this.renderSyncStatus());
    return h(
      'div',
      { class: 'top' },
      h(
        'header',
        { class: 'bar' },
        back
          ? h('button', { type: 'button', class: 'ghost back', onclick: back.onclick }, `‹ ${back.label}`)
          : h('span', { class: 'title' }, APP_NAME),
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', class: 'ghost icon', 'aria-label': 'Settings', title: 'Settings', onclick: () => this.go({ name: 'settings' }) }, icon('gear')),
        h('button', { type: 'button', class: 'lock', title: 'Lock the vault (log out)', onclick: () => this.lock() }, icon('lock'), h('span', {}, 'Lock')),
      ),
      this.sync.enabled ? status : null,
    );
  }

  /** Wide screens (laptop, tablet, open foldable): the list on the left, the chosen password on the right. */
  private readonly wideQuery = typeof matchMedia === 'function' ? matchMedia('(min-width: 760px)') : null;
  private get wide(): boolean {
    return !!this.wideQuery?.matches;
  }

  private renderSplit(selected: string | null, detail?: HTMLElement): HTMLElement {
    const empty = h(
      'div',
      { class: 'pick' },
      h('p', {}, this.session!.list('').length ? 'Pick a password on the left.' : 'Your passwords will show here.'),
    );
    return h(
      'div',
      { class: 'split' },
      h('div', { class: 'pane list-pane' }, this.renderList(selected)),
      h('div', { class: 'pane detail-pane' }, detail ?? empty),
    );
  }

  private renderList(selected: string | null = null): HTMLElement {
    const session = this.session!;
    const importantOpen = session.isUnlocked('important');
    const unlockImportant = async () => {
      if (await this.askToUnlockImportant('Enter your master password to see bank, email and other Important entries.')) {
        this.render();
      }
    };
    const archivedView = this.listArchived;
    const openArchived = () => {
      this.listArchived = true;
      this.go({ name: 'list' });
    };
    const results = h('ul', { class: 'entries' });
    let top: Entry | undefined;
    const fill = () => {
      clear(results);
      const items = session.list(this.query, archivedView);
      top = this.query.trim() ? items[0] : undefined;
      results.classList.toggle('none', items.length === 0);
      if (items.length === 0 && archivedView) {
        const name = this.query.trim();
        results.append(
          h(
            'li',
            { class: 'empty' },
            h('p', {}, name ? `Nothing archived called “${name}”.` : 'Nothing archived.'),
            name ? null : h('p', { class: 'muted' }, 'To put an item away without deleting it, open it and tap Archive.'),
            !importantOpen && name
              ? h('button', { type: 'button', onclick: unlockImportant }, icon('star'), ' Look in Important too')
              : null,
          ),
        );
        return;
      }
      if (items.length === 0) {
        const name = this.query.trim();
        const inArchive = name ? session.list(name, true).length : 0;
        results.append(
          h(
            'li',
            { class: 'empty' },
            h('p', {}, name ? `Nothing called “${name}”.` : 'Nothing saved yet.'),
            !importantOpen && name
              ? h('button', { type: 'button', onclick: unlockImportant }, icon('star'), ' Look in Important too')
              : null,
            inArchive
              ? h('button', { type: 'button', onclick: openArchived }, `Look in Archived (${inArchive})`)
              : null,
            h(
              'button',
              { type: 'button', class: name ? '' : 'primary', onclick: () => this.go({ name: 'edit', id: null, prefill: name }) },
              name ? `+ Add “${name}”` : '+ Add your first item',
            ),
          ),
        );
        return;
      }
      // Order pills: A–Z, or grouped by type or category (groups A–Z, items A–Z inside).
      // While searching, best matches stay first so Return copies the right one.
      const order = this.query.trim() ? 'az' : savedListOrder();
      const groupOf = (e: Entry) => (order === 'kind' ? kindInfo(e.kind).name : e.category || 'No category');
      const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      if (!this.query.trim()) items.sort(byName);
      if (order !== 'az') items.sort((a, b) => groupOf(a).localeCompare(groupOf(b), undefined, { sensitivity: 'base' }) || byName(a, b));
      let lastGroup: string | null = null;
      items.forEach((entry, i) => {
        if (order !== 'az' && groupOf(entry) !== lastGroup) {
          lastGroup = groupOf(entry);
          const count = items.filter((e) => groupOf(e) === lastGroup).length;
          results.append(h('li', { class: 'group-head', role: 'presentation' }, h('span', {}, lastGroup), h('span', { class: 'count' }, String(count))));
        }
        const secret = mainSecret(entry);
        const copyBtn = h(
          'button',
          {
            type: 'button',
            class: 'copy-pw',
            'aria-label': secret ? `Copy ${secret.label.toLowerCase()} for ${entry.name}` : `Nothing to copy for ${entry.name}`,
            disabled: !secret,
          },
          'Copy',
        );
        copyBtn.addEventListener('click', () => secret && void this.copy(secret.value, secret.label, copyBtn));
        results.append(
          h(
            'li',
            { class: [i === 0 && top ? 'top' : '', entry.id === selected ? 'selected' : ''].join(' ').trim() },
            h(
              'button',
              { type: 'button', class: 'entry', onclick: () => this.go({ name: 'view', id: entry.id }) },
              avatar(entry.name),
              h(
                'span',
                { class: 'name' },
                h('span', { class: 'name-text' }, entry.name),
                entry.tier === 'important' ? h('span', { class: 'star', title: 'Important', 'aria-label': 'Important' }, icon('star')) : null,
              ),
              h(
                'span',
                { class: 'sub' },
                // What it is (username or kind), then its category, e.g. "pat.k · Money".
                [kindInfo(entry.kind).login ? entry.username || entry.website : kindInfo(entry.kind).name, entry.category].filter(Boolean).join(' · '),
              ),
            ),
            copyBtn,
          ),
        );
      });
    };
    const search = h('input', {
      type: 'search',
      placeholder: 'Search',
      'aria-label': 'Search',
      enterkeyhint: 'go',
      value: this.query,
      ...NO_SAVE,
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      ...(hasMouse() && this.screen.name === 'list' ? { 'data-autofocus': true } : {}),
      oninput: (e: Event) => {
        this.query = (e.target as HTMLInputElement).value;
        fill();
      },
      onkeydown: ((e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          // Return copies the best match's password (or main number): search, Return, paste.
          const secret = top ? mainSecret(top) : null;
          if (top && secret) void this.copy(secret.value, `${top.name} ${secret.label.toLowerCase()}`, results.querySelector<HTMLButtonElement>('li.top .copy-pw') ?? undefined);
          search.blur();
        } else if (e.key === 'Escape') {
          this.query = '';
          search.value = '';
          fill();
        }
      }) as EventListener,
    });
    fill();
    const archivedCount = archivedView ? 0 : session.list('', true).length;
    const importantBar = importantOpen
      ? h(
          'div',
          { class: 'important-bar open' },
          h('span', {}, icon('star'), ` Important is open. It locks after ${choiceLabel(IMPORTANT_CHOICES, savedLockTimes().importantMs)} of no use.`),
          h('button', { type: 'button', class: 'link', onclick: () => this.lockImportant(true) }, 'Lock now'),
        )
      : h(
          'button',
          { type: 'button', class: 'important-bar', onclick: unlockImportant },
          h('span', {}, icon('star'), ' Important entries are locked.'),
          h('span', { class: 'link' }, 'Unlock'),
        );
    if (archivedView) {
      return h(
        'section',
        { class: 'page archived-list' },
        this.header({
          label: 'All items',
          onclick: () => {
            this.listArchived = false;
            this.go({ name: 'list' });
          },
        }),
        h('h2', { class: 'list-title' }, icon('archive'), ' Archived'),
        h('div', { class: 'toolbar' }, search),
        this.renderOrderPills(),
        importantOpen ? null : importantBar,
        results,
      );
    }
    return h(
      'section',
      { class: 'page' },
      this.header(),
      h(
        'div',
        { class: 'toolbar' },
        search,
        h('button', { type: 'button', class: 'primary add', 'aria-label': 'Add an item', onclick: () => this.go({ name: 'edit', id: null }) }, '+', h('span', { class: 'add-word' }, ' Add')),
      ),
      this.renderOrderPills(),
      importantOpen ? null : importantBar,
      results,
      importantOpen && session.list('').length > 0 ? importantBar : null,
      archivedCount
        ? h(
            'button',
            { type: 'button', class: 'archived-link', onclick: openArchived },
            h('span', {}, icon('archive'), ' Archived'),
            h('span', { class: 'count' }, `${archivedCount} ›`),
          )
        : null,
      hasMouse() ? h('p', { class: 'hint' }, 'Tip: type a name and press Return to copy its password.') : null,
    );
  }

  /** Pills above the list: A–Z, By type, By category. This device remembers the choice. */
  private renderOrderPills(): HTMLElement {
    const current = savedListOrder();
    const pill = (value: ListOrder, label: string) =>
      h(
        'button',
        {
          type: 'button',
          class: 'pill',
          'aria-pressed': String(value === current),
          onclick: () => {
            saveListOrder(value);
            this.render();
          },
        },
        label,
      );
    return h('div', { class: 'order-pills', role: 'group', 'aria-label': 'Order the list' }, pill('az', 'A–Z'), pill('kind', 'By type'), pill('category', 'By category'));
  }

  private renderView(id: string, embedded = false): HTMLElement {
    const entry = this.session!.get(id);
    if (!entry) {
      queueMicrotask(() => this.go({ name: 'list' }));
      return h('section', {});
    }
    const url = safeWebsiteUrl(entry.website);
    const dots = '•'.repeat(Math.min(Math.max(entry.password.length, 8), 16));

    // Tapping the dots (or "Show") reveals the password in large, easy-to-read letters.
    const pwValue = h('button', { type: 'button', class: 'secret', 'aria-label': 'Show password' }, dots);
    const toggle = h('button', { type: 'button', class: 'link' }, 'Show');
    let shown = false;
    const flip = () => {
      shown = !shown;
      clear(pwValue);
      pwValue.append(shown ? readablePassword(entry.password) : dots);
      pwValue.setAttribute('aria-label', shown ? 'Hide password' : 'Show password');
      toggle.textContent = shown ? 'Hide' : 'Show';
    };
    pwValue.addEventListener('click', flip);
    toggle.addEventListener('click', flip);

    const copyPw = h('button', { type: 'button', class: 'primary big', disabled: !entry.password }, 'Copy password');
    copyPw.addEventListener('click', () => void this.copy(entry.password, 'Password', copyPw));
    const copyUser = h('button', { type: 'button', class: 'big', disabled: !entry.username }, 'Copy username');
    copyUser.addEventListener('click', () => void this.copy(entry.username, 'Username', copyUser));

    const isLogin = kindInfo(entry.kind).login;
    const secret = mainSecret(entry);
    let mainCopy: HTMLButtonElement | null = null;
    if (!isLogin && secret) {
      const btn = h('button', { type: 'button', class: 'primary big' }, `Copy ${secret.label.toLowerCase()}`);
      btn.addEventListener('click', () => void this.copy(secret.value, secret.label, btn));
      mainCopy = btn;
    }

    const row = (label: string, value: Node | string, action?: HTMLElement | null, oneLine = false) =>
      h('div', { class: 'row' }, h('div', { class: 'label' }, label), h('div', { class: oneLine ? 'value one-line' : 'value' }, value), action ?? null);

    return h(
      'section',
      { class: 'page' },
      embedded ? null : this.header({ label: this.listArchived ? 'Archived' : 'All items', onclick: () => this.go({ name: 'list' }) }),
      isArchived(entry)
        ? h(
            'div',
            { class: 'archived-bar' },
            h('span', {}, icon('archive'), ` Archived on ${formatWhen(entry.archivedAt!)}. It’s hidden from the list and search.`),
            h('button', { type: 'button', class: 'link', onclick: () => void this.setArchived(entry, false) }, 'Unarchive'),
          )
        : null,
      h(
        'div',
        { class: 'entry-head' },
        avatar(entry.name, true),
        h(
          'div',
          {},
          h('h2', {}, entry.name),
          h(
            'p',
            { class: 'muted' },
            entry.tier === 'important' ? h('span', { class: 'tag important' }, icon('star'), ' Important') : null,
            entry.category ? h('span', { class: 'tag' }, entry.category) : null,
          ),
        ),
      ),
      isLogin ? h('div', { class: 'big-actions' }, copyUser, copyPw) : mainCopy ? h('div', { class: 'big-actions single' }, mainCopy) : null,
      isLogin || entry.username || entry.password || entry.website
        ? h(
            'div',
            { class: 'group' },
            row('Username', entry.username || '—'),
            row('Password', pwValue, entry.password ? toggle : null),
            entry.website
              ? row(
                  'Website',
                  entry.website,
                  url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'link' }, 'Open ↗') : null,
                  true,
                )
              : null,
          )
        : null,
      this.renderFieldRows(entry, row),
      this.renderAttachments(entry),
      this.renderNotes(entry),
      h(
        'div',
        { class: 'actions quiet' },
        h('button', { type: 'button', onclick: () => this.go({ name: 'edit', id }) }, 'Edit'),
        h('button', { type: 'button', onclick: () => void this.setArchived(entry, !isArchived(entry)) }, isArchived(entry) ? 'Unarchive' : 'Archive'),
        h('button', { type: 'button', class: 'danger', onclick: () => this.confirmDelete(entry) }, 'Delete'),
      ),
    );
  }

  /** The item's own boxes (from its kind, or added by him), each with the right buttons. */
  private renderFieldRows(
    entry: Entry,
    row: (label: string, value: Node | string, action?: HTMLElement | null, oneLine?: boolean) => HTMLElement,
  ): HTMLElement | null {
    const filled = entry.fields.filter((f) => f.value);
    if (filled.length === 0) return null;
    const copyButton = (f: Field) => {
      const btn = h('button', { type: 'button', class: 'link', 'aria-label': `Copy ${f.label}` }, 'Copy');
      btn.addEventListener('click', () => void this.copy(f.value, f.label, btn));
      return btn;
    };
    const rows = filled.map((f) => {
      if (f.type === 'hidden') {
        const dots = '•'.repeat(Math.min(Math.max(f.value.length, 8), 16));
        const value = h('button', { type: 'button', class: 'secret', 'aria-label': `Show ${f.label}` }, dots);
        let shown = false;
        value.addEventListener('click', () => {
          shown = !shown;
          clear(value);
          value.append(shown ? readablePassword(f.value) : dots);
          value.setAttribute('aria-label', `${shown ? 'Hide' : 'Show'} ${f.label}`);
        });
        return row(f.label, value, copyButton(f));
      }
      if (f.type === 'link') {
        const url = safeWebsiteUrl(f.value);
        return row(
          f.label,
          f.value,
          url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'link' }, 'Open ↗') : copyButton(f),
          true,
        );
      }
      if (f.type === 'date') return row(f.label, formatDay(f.value));
      return row(f.label, f.value, copyButton(f));
    });
    return h('div', { class: 'group fields' }, ...rows);
  }

  /** Documents kept with an item: add one, open (download) or delete each. */
  private renderAttachments(entry: Entry): HTMLElement {
    const session = this.session!;
    const list = liveAttachments(entry);
    const error = h('p', { class: 'error', role: 'alert' });
    const picker = h('input', { type: 'file', id: 'att-file', class: 'file-input', multiple: true, 'aria-label': 'Choose documents' });
    const addBtn = h('button', { type: 'button', class: 'small' }, '+ Add document');
    addBtn.addEventListener('click', () => picker.click());
    picker.addEventListener('change', async () => {
      const files = [...(picker.files ?? [])];
      picker.value = '';
      error.textContent = '';
      for (const file of files) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          error.textContent = `“${file.name}” is too big. Documents can be up to ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB.`;
          continue;
        }
        addBtn.disabled = true;
        addBtn.textContent = 'Locking…';
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          await session.addAttachment(entry.id, { name: file.name, mime: file.type, bytes });
          bytes.fill(0);
        } catch (err) {
          error.textContent = friendlyError(err);
        }
      }
      if (files.length && !error.textContent) this.toast(files.length === 1 ? 'Document added and locked.' : 'Documents added and locked.');
      this.render();
    });
    const item = (a: Attachment) => {
      const open = h('button', { type: 'button', class: 'link' }, 'Open');
      open.addEventListener('click', async () => {
        try {
          const bytes = await session.openAttachment(entry.id, a.id);
          if (!bytes) {
            this.toast('This document is still on its way from Google Drive. Try again in a moment.');
            return;
          }
          // Unlocked only now, in memory, and handed straight to the device to show or save.
          const url = URL.createObjectURL(new Blob([bytes], { type: a.mime || 'application/octet-stream' }));
          const link = h('a', { href: url, download: a.name, class: 'file-input' });
          this.deps.root.append(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (err) {
          this.toast(friendlyError(err));
        }
      });
      const del = h('button', { type: 'button', class: 'link danger-link' }, 'Delete');
      del.addEventListener('click', () => this.confirmDeleteAttachment(entry, a));
      return h(
        'li',
        { class: 'doc' },
        h('span', { class: 'doc-icon', 'aria-hidden': 'true' }, icon('doc')),
        h('span', { class: 'doc-text' }, h('span', { class: 'doc-name' }, a.name), h('span', { class: 'muted' }, `${sizeInWords(a.size)} · added ${formatWhen(a.addedAt)}`)),
        open,
        del,
      );
    };
    return h(
      'div',
      { class: 'docs' },
      h('div', { class: 'docs-head' }, h('h3', {}, 'Documents'), addBtn),
      list.length ? h('ul', { class: 'doc-list' }, ...list.map(item)) : h('p', { class: 'muted' }, 'Scans, PDFs or photos you keep with this item. Each is locked before it’s saved.'),
      error,
      picker,
    );
  }

  private confirmDeleteAttachment(entry: Entry, a: Attachment): void {
    const dialog = h(
      'div',
      { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-title' },
      h(
        'div',
        { class: 'card' },
        h('h2', { id: 'confirm-title' }, 'Delete this document?'),
        h('p', { class: 'quote' }, a.name),
        h('p', { class: 'muted' }, 'It’s removed from this device and from Google Drive. This can’t be undone.'),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', 'data-autofocus': true, onclick: () => dialog.remove() }, 'Keep it'),
          h(
            'button',
            {
              type: 'button',
              class: 'danger',
              onclick: async () => {
                dialog.remove();
                try {
                  await this.session!.deleteAttachment(entry.id, a.id);
                  this.toast('Document deleted.');
                  this.render();
                } catch (err) {
                  this.toast(friendlyError(err));
                }
              },
            },
            'Delete',
          ),
        ),
      ),
    );
    this.deps.root.append(dialog);
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }

  /** The dated notes on an entry: add one, and edit or delete each. Newest first. */
  private renderNotes(entry: Entry): HTMLElement {
    const box = h('textarea', { id: 'note-new', rows: 2, placeholder: 'Add a note…', maxlength: MAX_NOTE_LENGTH, 'aria-label': 'New note', ...NO_SAVE });
    const addBtn = h('button', { type: 'button', class: 'primary small' }, 'Add note');
    const error = h('p', { class: 'error', role: 'alert' });
    addBtn.addEventListener('click', async () => {
      error.textContent = '';
      if (!box.value.trim()) {
        box.focus();
        return;
      }
      addBtn.disabled = true;
      try {
        await this.session!.addNote(entry.id, box.value);
        this.toast('Note added.');
        this.render();
      } catch (err) {
        error.textContent = friendlyError(err);
        addBtn.disabled = false;
      }
    });
    const notes = liveNotes(entry);
    return h(
      'div',
      { class: 'notes-section' },
      h('h3', {}, 'Notes'),
      h('div', { class: 'note-add' }, box, h('div', { class: 'note-add-row' }, addBtn)),
      error,
      notes.length
        ? h('ul', { class: 'notes-list' }, ...notes.map((n) => this.renderNote(entry, n)))
        : h('p', { class: 'muted small-text' }, 'No notes yet. Each note you add is dated.'),
    );
  }

  private renderNote(entry: Entry, note: Note): HTMLElement {
    const li = h('li', { class: 'note' });
    const show = () => {
      clear(li);
      li.append(
        h('div', { class: 'note-text' }, note.text),
        h(
          'div',
          { class: 'note-meta' },
          h('time', { datetime: new Date(note.createdAt).toISOString() }, formatWhen(note.createdAt)),
          note.updatedAt > note.createdAt + 1000 ? h('span', {}, ` · edited ${formatWhen(note.updatedAt)}`) : null,
          h('span', { class: 'spacer' }),
          h('button', { type: 'button', class: 'link', onclick: edit }, 'Edit'),
          h('button', { type: 'button', class: 'link danger-link', onclick: () => this.confirmDeleteNote(entry, note) }, 'Delete'),
        ),
      );
    };
    const edit = () => {
      clear(li);
      const box = h('textarea', { rows: 3, maxlength: MAX_NOTE_LENGTH, 'aria-label': 'Edit note', ...NO_SAVE });
      box.value = note.text;
      const error = h('p', { class: 'error', role: 'alert' });
      const save = h('button', { type: 'button', class: 'primary small' }, 'Save');
      save.addEventListener('click', async () => {
        save.disabled = true;
        try {
          await this.session!.editNote(entry.id, note.id, box.value);
          this.toast('Note saved.');
          this.render();
        } catch (err) {
          error.textContent = friendlyError(err);
          save.disabled = false;
        }
      });
      li.append(box, error, h('div', { class: 'note-add-row' }, h('button', { type: 'button', class: 'small', onclick: show }, 'Cancel'), save));
      box.focus();
    };
    show();
    return li;
  }

  private confirmDeleteNote(entry: Entry, note: Note): void {
    const preview = note.text.length > 80 ? `${note.text.slice(0, 80)}…` : note.text;
    const dialog = h(
      'div',
      { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-title' },
      h(
        'div',
        { class: 'card' },
        h('h2', { id: 'confirm-title' }, 'Delete this note?'),
        h('p', { class: 'quote' }, preview),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', 'data-autofocus': true, onclick: () => dialog.remove() }, 'Keep it'),
          h(
            'button',
            {
              type: 'button',
              class: 'danger',
              onclick: async () => {
                dialog.remove();
                try {
                  await this.session!.deleteNote(entry.id, note.id);
                  this.toast('Note deleted.');
                  this.render();
                } catch (err) {
                  this.toast(friendlyError(err));
                }
              },
            },
            'Delete',
          ),
        ),
      ),
    );
    this.deps.root.append(dialog);
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }

  private renderKit(afterSetup: boolean): HTMLElement {
    const address = `${location.origin}${location.pathname}`;
    const blank = (label: string) =>
      h('div', { class: 'kit-line' }, h('span', { class: 'kit-label' }, label), h('span', { class: 'kit-blank' }));
    return h(
      'section',
      { class: 'page kit-page' },
      afterSetup ? null : this.header({ label: 'Settings', onclick: () => this.go({ name: 'settings' }) }),
      h(
        'div',
        { class: 'card kit' },
        afterSetup
          ? h(
              'div',
              { class: 'warning no-print' },
              h('strong', {}, 'One more step: print this page. '),
              'Write your passwords on it by hand and keep it somewhere safe at home. It’s the only way back in if you forget your master password or lose your devices.',
            )
          : null,
        h('h1', {}, `${APP_NAME}: Emergency Kit`),
        h('p', {}, 'Keep this sheet somewhere safe at home, like with your important papers. Don’t take a photo of it or save it on a computer.'),
        h('h2', {}, 'To get back in on a new phone or computer'),
        h(
          'ol',
          {},
          h('li', {}, 'Open this web address in Safari or Chrome: ', h('strong', {}, address)),
          h('li', {}, 'Tap “Get my vault from Google Drive” and sign in to the Google account below.'),
          h('li', {}, 'Unlock it with the master password below.'),
          h('li', {}, 'Optional: add it to your home screen (Share → Add to Home Screen).'),
        ),
        h('h2', {}, 'If you forget the master password'),
        this.session?.hasRecoveryQuestions
          ? h(
              'p',
              {},
              `On the unlock screen, tap “Forgot it? Answer your recovery questions”. Any ${ANSWERS_NEEDED} of your ${QUESTION_COUNT} answers being right gets you in, and then you choose a new master password. Capitals don’t matter. Don’t write the answers on this sheet.`,
            )
          : h('p', {}, 'You haven’t set up recovery questions, so the master password below is the only way in. You can set them up any time under Settings.'),
        h('h2', {}, 'Write these in by hand'),
        blank('Master password'),
        blank(''),
        blank('Google account (email)'),
        blank('Google password'),
        h('p', { class: 'muted' }, 'Nobody can reset your master password for you, not even us. If you change it, make a new kit.'),
        h('p', { class: 'muted' }, `Printed ${new Date().toLocaleDateString()}`),
        h(
          'div',
          { class: 'actions no-print' },
          afterSetup
            ? h('button', { type: 'button', onclick: () => this.go({ name: 'list' }) }, 'Continue to my vault')
            : h('button', { type: 'button', onclick: () => this.go({ name: 'settings' }) }, '‹ Back'),
          h('button', { type: 'button', class: 'primary', onclick: () => window.print() }, '🖨 Print'),
        ),
      ),
    );
  }

  // -------------------------------------------------------------------------
  // Settings, recovery questions, changing the master password

  private renderSettings(): HTMLElement {
    const session = this.session!;
    const hasQ = session.hasRecoveryQuestions;
    return h(
      'section',
      { class: 'page' },
      this.header({ label: 'All items', onclick: () => this.go({ name: 'list' }) }),
      h(
        'div',
        { class: 'card' },
        h('h2', {}, 'Settings'),
        h('h3', {}, 'Look'),
        h('p', { class: 'muted' }, 'Each look has its own colours and lettering. This device remembers your choice.'),
        this.renderThemePicker(),
        h('h3', {}, 'Auto-lock on this device'),
        this.renderLockTimeSetting(),
        h('h3', {}, 'Face ID / Touch ID'),
        this.renderBiometricSetting(),
        h('h3', {}, 'Login IDs'),
        this.renderLoginIdSetting(),
        h('h3', {}, 'Categories'),
        this.renderCategorySetting(),
        h('h3', {}, 'Item types'),
        this.renderKindSetting(),
        h('h3', {}, 'Master password'),
        h('p', { class: 'muted' }, 'Change it any time. Your other devices pick up the new one when they next sync.'),
        h('button', { type: 'button', onclick: () => this.go({ name: 'newpw', afterRecovery: false }) }, 'Change master password'),
        h('h3', {}, 'Recovery questions'),
        h(
          'p',
          { class: 'muted' },
          hasQ
            ? `✓ Set up. If you forget your master password, any ${ANSWERS_NEEDED} of your ${QUESTION_COUNT} answers open the vault.`
            : 'Not set up yet. Without them, forgetting the master password means losing the vault.',
        ),
        h('button', { type: 'button', onclick: () => this.go({ name: 'questions', afterSetup: false }) }, hasQ ? 'Change recovery questions' : 'Set up recovery questions'),
        h('h3', {}, 'Emergency kit'),
        h('p', { class: 'muted' }, 'A page to print and keep at home, with instructions for getting back in.'),
        h('button', { type: 'button', onclick: () => this.go({ name: 'kit', afterSetup: false }) }, 'Open emergency kit'),
      ),
    );
  }

  /** Settings: how long this device waits before locking by itself. Each device keeps its own times. */
  private renderLockTimeSetting(): HTMLElement {
    const times = savedLockTimes();
    const select = (id: string, choices: readonly LockChoice[], value: number, onchange: (ms: number) => void) => {
      const el = h('select', { id }, ...choices.map((c) => h('option', { value: String(c.ms), selected: c.ms === value }, c.label)));
      el.addEventListener('change', () => onchange(Number(el.value)));
      return el;
    };
    const everyday = select('lock-everyday', EVERYDAY_CHOICES, times.everydayMs, (ms) => {
      saveLockTimes({ ...savedLockTimes(), everydayMs: ms });
      this.armEverydayLock();
      this.toast(`This device now locks after ${everyday.selectedOptions[0]?.textContent ?? ''} of no use.`);
    });
    const important = select('lock-important', IMPORTANT_CHOICES, times.importantMs, (ms) => {
      saveLockTimes({ ...savedLockTimes(), importantMs: ms });
      if (this.session?.isUnlocked('important')) this.armImportantTimers();
      this.toast(`Important entries now lock after ${important.selectedOptions[0]?.textContent ?? ''} of no use.`);
    });
    return h(
      'div',
      { class: 'lock-setting' },
      h('p', { class: 'muted' }, 'How long this device waits, with nobody using it, before it locks by itself. Each of your devices keeps its own times. Closing the app always locks it.'),
      h('label', { for: 'lock-everyday' }, 'Everyday passwords'),
      everyday,
      h('label', { for: 'lock-important' }, 'Important entries (bank, email…)'),
      important,
    );
  }

  private async biometricRecord() {
    return parseBiometricRecord(await this.deps.store.get(BIOMETRIC_KEY));
  }

  /** Settings: switch Face ID / Touch ID on or off for this device. */
  private renderBiometricSetting(): HTMLElement {
    const box = h('div', { class: 'bio-setting' }, h('p', { class: 'muted' }, 'Checking this device…'));
    const fill = async () => {
      const [available, record] = await Promise.all([biometricsAvailable(), this.biometricRecord()]);
      clear(box);
      if (record) {
        box.append(
          h(
            'p',
            { class: 'muted' },
            opensImportant(record)
              ? '✓ On for this device. A glance or touch opens your passwords. Bank, email and other Important entries ask for a fresh glance or touch each time.'
              : '✓ On for this device, for everyday passwords. To open Important entries with it too, switch it off and on again.',
          ),
          h(
            'button',
            {
              type: 'button',
              onclick: async () => {
                await this.deps.store.delete(BIOMETRIC_KEY);
                this.toast('Face ID / Touch ID switched off on this device.');
                void fill();
              },
            },
            'Switch off on this device',
          ),
        );
      } else if (!available) {
        box.append(h('p', { class: 'muted' }, 'This device or browser can’t use Face ID or Touch ID for the vault. Your master password works as usual.'));
      } else {
        box.append(
          h('p', { class: 'muted' }, 'Open your passwords with a glance or a touch instead of typing. Bank, email and other Important entries ask for a fresh glance or touch each time. Your master password always works too.'),
          h('button', { type: 'button', class: 'primary', onclick: () => void this.turnOnBiometric().then(fill) }, 'Switch on'),
        );
      }
    };
    void fill();
    return box;
  }

  /**
   * Two taps, because phones only allow Face ID right after a tap: first the master
   * password (to prove it's him and get the key), then "Use Face ID" to make the passkey.
   */
  private turnOnBiometric(): Promise<void> {
    return new Promise((resolve) => {
      const session = this.session!;
      const pw = h('input', { ...SECRET, id: 'bio-pw', ...NO_SAVE });
      const error = h('p', { class: 'error', role: 'alert' });
      const step = h('div', {});
      const close = () => {
        pw.value = '';
        dialog.remove();
        resolve();
      };
      const askPassword = () => {
        clear(step);
        const ok = h('button', { type: 'submit', class: 'primary' }, 'Next');
        step.append(
          h('p', {}, 'First, your master password, to confirm it’s you.'),
          h('label', { for: 'bio-pw' }, 'Master password'),
          h('div', { class: 'pw-box' }, pw),
          error,
          h('div', { class: 'actions' }, h('button', { type: 'button', onclick: close }, 'Cancel'), ok),
        );
        form.onsubmit = async (e: Event) => {
          e.preventDefault();
          if (!pw.value) return;
          ok.disabled = true;
          ok.textContent = 'Checking…';
          error.textContent = '';
          try {
            const { key, importantKey, file } = await session.everydayKeyForBiometric(pw.value);
            pw.value = '';
            askFace(key, importantKey, file);
          } catch (err) {
            error.textContent = friendlyError(err);
            ok.disabled = false;
            ok.textContent = 'Next';
            pw.select();
          }
        };
        pw.focus();
      };
      const askFace = (key: CryptoKey, importantKey: CryptoKey, file: { vaultId: Uint8Array<ArrayBuffer>; lockVersion: number }) => {
        clear(step);
        error.textContent = '';
        const salt = newPrfSalt();
        let credentialId: Uint8Array<ArrayBuffer> | null = null;
        const go = h('button', { type: 'submit', class: 'primary' }, 'Use Face ID / Touch ID');
        step.append(
          h('p', {}, 'Now tap the button and look at your phone, or touch the sensor.'),
          error,
          h('div', { class: 'actions' }, h('button', { type: 'button', onclick: close }, 'Cancel'), go),
        );
        form.onsubmit = async (e: Event) => {
          e.preventDefault();
          go.disabled = true;
          error.textContent = '';
          try {
            let prf: Uint8Array<ArrayBuffer> | null;
            if (!credentialId) {
              const made = await createBiometricPasskey(salt);
              credentialId = made.credentialId;
              prf = made.prfOutput;
            } else {
              prf = await biometricPrf(credentialId, salt);
            }
            if (!prf) {
              // Some devices need one more glance to hand over the secret.
              go.textContent = 'One more time';
              go.disabled = false;
              return;
            }
            const record = await sealEverydayKey(prf, key, file, credentialId, salt, importantKey);
            await this.deps.store.set(BIOMETRIC_KEY, JSON.stringify(record));
            this.toast('Face ID / Touch ID is on for this device.');
            close();
          } catch (err) {
            error.textContent = friendlyError(err);
            go.disabled = err instanceof BiometricUnsupportedError;
            if (!go.disabled) go.textContent = 'Try again';
          }
        };
      };
      const form = h('form', { class: 'card' }, h('h2', { id: 'bio-title' }, 'Switch on Face ID / Touch ID'), step);
      const dialog = h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bio-title' }, form);
      this.deps.root.append(dialog);
      askPassword();
    });
  }

  /** Cards that each show their own look, like a paint chip. Tap one to wear it. */
  private renderThemePicker(): HTMLElement {
    const current = savedTheme().id;
    const card = (t: Theme) =>
      h(
        'button',
        {
          type: 'button',
          class: 'theme-card',
          'data-theme': t.id,
          'aria-pressed': String(t.id === current),
          onclick: () => {
            applyTheme(t);
            this.render();
            this.toast(`${t.name} look on.`);
          },
        },
        h(
          'span',
          { class: 'theme-sample', 'aria-hidden': 'true' },
          h('span', { class: 'theme-dot' }),
          h('span', { class: 'theme-lines' }, h('span', { class: 'l1' }), h('span', { class: 'l2' }), h('span', { class: 'l3' })),
        ),
        h('span', { class: 'theme-name' }, t.name),
        h('span', { class: 'theme-desc' }, t.description),
        t.id === current ? h('span', { class: 'theme-on' }, '✓ In use') : null,
      );
    return h('div', { class: 'theme-grid' }, ...THEMES.map(card));
  }

  private renderQuestions(afterSetup: boolean): HTMLElement {
    const session = this.session!;
    const existing = session.recoveryQuestions;
    const keep = Boolean(existing) && session.canKeepAnswers;
    const rows: { q: HTMLTextAreaElement; a: HTMLInputElement }[] = [];
    const list = h('ol', { class: 'questions' });
    for (let i = 0; i < QUESTION_COUNT; i++) {
      // A small text box (not one line) so the whole question shows on a phone, and he can rewrite it.
      const q = h('textarea', { id: `q-${i}`, rows: 2, class: 'question', ...NO_SAVE, 'aria-label': `Question ${i + 1}` });
      q.value = existing?.[i] ?? SUGGESTED_QUESTIONS[i] ?? '';
      // Grow the box to fit the whole question, so a long one isn't cut off on a
      // narrow phone (it re-fits when he types, or the screen turns or unfolds).
      const fit = () => {
        q.style.height = 'auto';
        q.style.height = `${q.scrollHeight + q.offsetHeight - q.clientHeight}px`;
      };
      q.addEventListener('input', fit);
      let lastWidth = -1;
      new ResizeObserver(() => {
        if (q.clientWidth === lastWidth) return;
        lastWidth = q.clientWidth;
        fit();
      }).observe(q);
      const a = h('input', {
        // Hidden as he types, with no Show button (his choice): answers are never shown on screen.
        ...SECRET,
        id: `a-${i}`,
        name: `recovery-answer-${i}`,
        ...NO_SAVE,
        autocapitalize: 'off',
        autocorrect: 'off',
        spellcheck: 'false',
        'aria-label': `Answer ${i + 1}`,
        placeholder: 'Your answer',
      });
      if (keep && existing) {
        // Saved answers are kept: only a rewritten question needs a new answer.
        const mark = () => {
          const changed = q.value.trim().replace(/\s+/g, ' ').toLowerCase() !== existing[i].toLowerCase();
          a.placeholder = changed ? 'New answer needed' : 'Kept (type to change)';
          a.classList.toggle('needs-answer', changed);
        };
        q.addEventListener('input', mark);
        mark();
      }
      rows.push({ q, a });
      list.append(h('li', {}, q, a));
    }
    const pw = h('input', { ...SECRET, id: 'q-pw', ...NO_SAVE });
    const error = h('p', { class: 'error', role: 'alert' });
    const progress = h('p', { class: 'muted', role: 'status' });
    const save = h('button', { type: 'submit', class: 'primary' }, 'Save recovery questions');
    const next = (): Screen => (afterSetup ? { name: 'kit', afterSetup: true } : { name: 'settings' });
    const clearAll = () => {
      for (const r of rows) r.a.value = '';
      pw.value = '';
    };
    return h(
      'section',
      { class: 'page' },
      afterSetup ? null : this.header({ label: 'Settings', onclick: () => { clearAll(); this.go({ name: 'settings' }); } }),
      h(
        'form',
        {
          class: 'card',
          onsubmit: async (e: Event) => {
            e.preventDefault();
            error.textContent = '';
            if (!pw.value) {
              error.textContent = 'Please type your master password at the bottom to confirm.';
              pw.focus();
              return;
            }
            save.disabled = true;
            save.textContent = 'Saving…';
            try {
              await session.setRecovery(
                pw.value,
                rows.map((r) => r.q.value),
                rows.map((r) => (r.a.value.trim() ? r.a.value : null)),
                (done, total) => {
                  progress.textContent = `Locking in your answers… ${done} of ${total}. This can take up to a minute.`;
                },
              );
              clearAll();
              this.toast('Recovery questions saved.');
              this.go(next());
            } catch (err) {
              pw.value = '';
              progress.textContent = '';
              error.textContent = friendlyError(err);
              save.disabled = false;
              save.textContent = 'Save recovery questions';
            }
          },
        },
        h('h2', {}, afterSetup ? 'Next: your recovery questions' : 'Recovery questions'),
        h(
          'p',
          {},
          `If you ever forget your master password, answering any ${ANSWERS_NEEDED} of these ${QUESTION_COUNT} questions gets you back in. Capitals and extra spaces don’t matter.`,
        ),
        h(
          'div',
          { class: 'warning' },
          h('strong', {}, 'Pick answers only you would know. '),
          'Anyone who can guess or look up 8 of them can open your vault, so avoid things on Facebook or in public records (like your birthday or your mother’s maiden name). You can rewrite any question. The questions are stored with your locked vault, and the answers are kept inside it, readable only once it’s open.',
        ),
        existing
          ? h(
              'p',
              { class: 'muted' },
              keep
                ? 'Change only what you want: a rewritten question needs a new answer, and the other answers stay as they are.'
                : 'Saving replaces your old answers. The old ones stop working.',
            )
          : null,
        list,
        h('label', { for: 'q-pw' }, 'Your master password (to confirm it’s you)'),
        pw,
        error,
        progress,
        h(
          'div',
          { class: 'actions' },
          afterSetup
            ? h('button', { type: 'button', onclick: () => { clearAll(); this.go(next()); } }, 'Skip for now')
            : null,
          save,
        ),
      ),
    );
  }

  private renderRecover(questions: string[]): HTMLElement {
    const inputs: HTMLInputElement[] = [];
    const list = h('ol', { class: 'questions' });
    questions.forEach((q, i) => {
      const a = h('input', {
        // Hidden as he types, with no Show button (his choice): answers are never shown on screen.
        ...SECRET,
        id: `r-${i}`,
        name: `recovery-check-${i}`,
        ...NO_SAVE,
        autocapitalize: 'off',
        autocorrect: 'off',
        spellcheck: 'false',
        ...(i === 0 ? { 'data-autofocus': true } : {}),
      });
      inputs.push(a);
      list.append(h('li', {}, h('label', { for: a.id }, q), a));
    });
    const error = h('p', { class: 'error', role: 'alert' });
    const progress = h('p', { class: 'muted', role: 'status' });
    const button = h('button', { type: 'submit', class: 'primary' }, 'Open my vault');
    return h(
      'form',
      {
        class: 'card auth',
        onsubmit: async (e: Event) => {
          e.preventDefault();
          error.textContent = '';
          const form = e.currentTarget;
          busy(form, true);
          button.disabled = true;
          button.textContent = 'Checking…';
          this.sync.signInDuringTap();
          try {
            const session = await VaultSession.openWithAnswers(
              inputs.map((a) => a.value),
              this.deps.store,
              this.sessionOptions,
              (done, total) => {
                progress.textContent = `Checking your answers… ${done} of ${total}. This can take up to a minute.`;
              },
            );
            for (const a of inputs) a.value = '';
            this.startSession(session, { name: 'newpw', afterRecovery: true });
            this.startImportantTimer();
          } catch (err) {
            busy(form, false);
            progress.textContent = '';
            error.textContent = friendlyError(err);
            button.disabled = false;
            button.textContent = 'Open my vault';
          }
        },
      },
      h('button', { type: 'button', class: 'ghost back', onclick: () => { for (const a of inputs) a.value = ''; this.go({ name: 'unlock' }); } }, '‹ Back'),
      dial(),
      h('h1', {}, 'Recovery questions'),
      h('p', { class: 'tagline' }, `Answer as many as you can. Any ${ANSWERS_NEEDED} right opens your vault. Capitals don’t matter.`),
      list,
      error,
      progress,
      button,
    );
  }

  private renderNewPassword(afterRecovery: boolean): HTMLElement {
    const session = this.session!;
    const rescue = afterRecovery && session.openedWithAnswers;
    const current = h('input', { ...SECRET, id: 'cur-pw', ...NO_SAVE, ...(rescue ? {} : { 'data-autofocus': true }) });
    const pw = h('input', { ...SECRET, id: 'new-pw', ...NO_SAVE, ...(rescue ? { 'data-autofocus': true } : {}) });
    const pw2 = h('input', { ...SECRET, id: 'new-pw2', ...NO_SAVE });
    const error = h('p', { class: 'error', role: 'alert' });
    const save = h('button', { type: 'submit', class: 'primary' }, 'Save new master password');
    const wipe = () => {
      current.value = '';
      pw.value = '';
      pw2.value = '';
    };
    return h(
      'section',
      { class: 'page' },
      this.header(rescue ? undefined : { label: 'Settings', onclick: () => { wipe(); this.go({ name: 'settings' }); } }),
      h(
        'form',
        {
          class: 'card',
          onsubmit: async (e: Event) => {
            e.preventDefault();
            error.textContent = '';
            if (!rescue && !current.value) {
              error.textContent = 'Please type your current master password.';
              return;
            }
            if (pw.value.length < MIN_MASTER_LENGTH) {
              error.textContent = `Please use at least ${MIN_MASTER_LENGTH} characters. Five or six random words works well.`;
              return;
            }
            if (pw.value !== pw2.value) {
              error.textContent = 'The two new passwords don’t match.';
              return;
            }
            save.disabled = true;
            save.textContent = 'Saving…';
            try {
              await session.setNewMasterPassword(rescue ? null : current.value, pw.value);
              wipe();
              this.toast('Master password changed.');
              this.go({ name: 'kit', afterSetup: false });
            } catch (err) {
              current.value = '';
              error.textContent = friendlyError(err);
              save.disabled = false;
              save.textContent = 'Save new master password';
            }
          },
        },
        h('h2', {}, rescue ? 'You’re in. Choose a new master password?' : 'Change master password'),
        rescue
          ? h('p', {}, 'Your recovery answers worked. We recommend choosing a new master password now, so you don’t have to rely on the questions again. Your passwords and questions stay as they are.')
          : h('p', { class: 'muted' }, 'Your passwords and recovery questions stay as they are. Other devices switch to the new password when they next sync.'),
        rescue ? null : h('label', { for: 'cur-pw' }, 'Current master password'),
        rescue ? null : current,
        h('label', { for: 'new-pw' }, 'New master password'),
        pw,
        h('label', { for: 'new-pw2' }, 'Type the new one again'),
        pw2,
        h('p', { class: 'muted' }, 'Afterwards, write the new one on your emergency kit.'),
        error,
        h(
          'div',
          { class: 'actions' },
          rescue
            ? h('button', { type: 'button', onclick: () => { wipe(); session.dropRescue(); this.go({ name: 'list' }); } }, 'Not now')
            : null,
          save,
        ),
      ),
    );
  }

  /** Archive (put away) or bring back an item. Archiving goes back to the list; it isn't deleted. */
  private async setArchived(entry: Entry, archived: boolean): Promise<void> {
    try {
      await this.session!.setArchived(entry.id, archived);
      if (archived) {
        this.toast('Archived. Find it under “Archived” at the bottom of the list.');
        this.go({ name: 'list' });
      } else {
        this.toast('Back in your list.');
        this.render();
      }
    } catch (err) {
      this.toast(friendlyError(err));
    }
  }

  private confirmDelete(entry: Entry): void {
    const dialog = h(
      'div',
      { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-title' },
      h(
        'div',
        { class: 'card' },
        h('h2', { id: 'confirm-title' }, 'Are you sure?'),
        h('p', {}, `Delete “${entry.name}”? This can’t be undone.`),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', 'data-autofocus': true, onclick: () => dialog.remove() }, 'Keep it'),
          h(
            'button',
            {
              type: 'button',
              class: 'danger',
              onclick: async () => {
                dialog.remove();
                try {
                  await this.session!.remove(entry.id);
                  this.toast('Deleted.');
                  // Clear the search, so the list doesn't answer "Nothing called …, + Add …"
                  // right after he deleted it on purpose.
                  this.query = '';
                  this.go({ name: 'list' });
                } catch (err) {
                  this.toast(friendlyError(err));
                }
              },
            },
            'Delete',
          ),
        ),
      ),
    );
    this.deps.root.append(dialog);
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }

  /** "+ Add" first asks what kind of thing it is, so the form starts with the right boxes. */
  private renderKindPicker(prefill: string, embedded: boolean): HTMLElement {
    return h(
      'section',
      { class: 'page' },
      embedded ? null : this.header({ label: 'All items', onclick: () => this.go({ name: 'list' }) }),
      h(
        'div',
        { class: 'card' },
        h('h2', {}, prefill ? `What is “${prefill}”?` : 'What are you adding?'),
        h(
          'div',
          { class: 'kind-grid' },
          ...pickableKinds().map((k) =>
            h(
              'button',
              { type: 'button', class: `kind kind-${k.custom ? 'custom' : k.id}`, onclick: () => this.go({ name: 'edit', id: null, prefill, kind: k.id }) },
              h('span', { class: 'kind-icon', 'aria-hidden': 'true' }, icon(k.custom ? 'kind-custom' : `kind-${k.id}`)),
              h('span', { class: 'kind-name' }, k.name),
              h('span', { class: 'kind-hint' }, k.hint),
            ),
          ),
        ),
        h(
          'button',
          { type: 'button', class: 'ghost make-kind', onclick: () => this.go({ name: 'kindedit', id: null }) },
          '+ Make your own item type',
        ),
      ),
    );
  }

  private renderEdit(id: string | null, prefill = '', embedded = false, newKind?: Kind): HTMLElement {
    const existing = id ? this.session!.get(id) : undefined;
    if (!existing && !newKind) return this.renderKindPicker(prefill, embedded);
    const kind: Kind = existing?.kind ?? newKind ?? 'login';
    const info = kindInfo(kind);
    const showLogin = info.login || Boolean(existing && (existing.username || existing.password || existing.website));
    const fieldEditor = this.fieldEditor(existing ? existing.fields : starterFields(kind));
    const field = (name: keyof EntryFields, label: string, input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => {
      input.id = `f-${name}`;
      input.name = name;
      return h('div', { class: 'field' }, h('label', { for: input.id }, label), input);
    };
    const name = h('input', { type: 'text', value: existing?.name ?? prefill, 'data-autofocus': true, ...NO_SAVE });
    const website = h('input', { type: 'text', value: existing?.website ?? '', inputmode: 'url', ...NO_SAVE, autocapitalize: 'off', placeholder: 'example.com' });
    const username = h('input', { type: 'text', value: existing?.username ?? '', ...NO_SAVE, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
    const password = h('input', {
      type: 'text',
      id: 'f-password',
      name: 'secret-value',
      // A new item shows the password as he types it, so he can check it; editing keeps it hidden.
      class: existing ? 'masked' : '',
      value: existing?.password ?? '',
      ...NO_SAVE,
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
    });
    const showPw = h('button', { type: 'button', class: 'ghost small' }, existing ? 'Show' : 'Hide');
    showPw.addEventListener('click', () => {
      const hidden = password.classList.toggle('masked');
      showPw.textContent = hidden ? 'Show' : 'Hide';
    });
    const category = h('select', {});
    const currentCat = existing?.category ?? '';
    const cats: string[] = allCategories();
    if (currentCat && !cats.includes(currentCat)) cats.push(currentCat);
    category.append(h('option', { value: '' }, '—'));
    for (const c of cats) category.append(h('option', { value: c, selected: c === currentCat }, c));
    // "New category…" opens a box right here, so he doesn't have to leave the form.
    category.append(h('option', { value: NEW_CATEGORY }, '+ New category…'));
    const newCat = h('input', { type: 'text', id: 'f-newcat', placeholder: 'Name of the new category', maxlength: 60, hidden: true, ...NO_SAVE, 'aria-label': 'New category name' });
    category.addEventListener('change', () => {
      newCat.hidden = category.value !== NEW_CATEGORY;
      if (!newCat.hidden) newCat.focus();
    });
    const tier = h('select', {});
    tier.append(
      h('option', { value: 'everyday', selected: (existing?.tier ?? 'everyday') === 'everyday' }, 'Everyday (shopping, streaming, forums)'),
      h('option', { value: 'important', selected: existing?.tier === 'important' }, 'Important (bank, email, anything with money)'),
    );
    const error = h('p', { class: 'error', role: 'alert' });
    const save = h('button', { type: 'button', class: 'primary' }, 'Save');
    save.addEventListener('click', async () => {
      error.textContent = '';
      let chosenCategory = category.value;
      if (chosenCategory === NEW_CATEGORY) {
        const typed = newCat.value.trim().replace(/\s+/g, ' ');
        if (!typed) {
          error.textContent = 'Type a name for the new category, or pick one from the list.';
          newCat.focus();
          return;
        }
        // Use an existing one if the name is already there (capitals ignored).
        const match = allCategories().find((c) => c.toLowerCase() === typed.toLowerCase());
        if (match) chosenCategory = match;
        else {
          try {
            chosenCategory = (await this.session!.addCategory(typed)).name;
          } catch (err) {
            error.textContent = friendlyError(err);
            return;
          }
        }
      }
      const fields: EntryFields = {
        kind,
        fields: fieldEditor.read(),
        name: name.value,
        website: website.value,
        username: username.value,
        password: password.value,
        category: chosenCategory,
        tier: tier.value === 'important' ? 'important' : 'everyday',
      };
      save.disabled = true;
      const needsImportant = fields.tier === 'important' || existing?.tier === 'important';
      if (needsImportant && !this.session!.isUnlocked('important')) {
        const opened = await this.askToUnlockImportant('Saving to Important needs your master password.');
        if (!opened) {
          save.disabled = false;
          return;
        }
      }
      try {
        const saved = existing
          ? await this.session!.update(existing.id, fields)
          : await this.session!.add(fields);
        this.toast('Saved.');
        this.go({ name: 'view', id: saved.id });
      } catch (err) {
        error.textContent = friendlyError(err);
        save.disabled = false;
      }
    });
    const cancel = () => this.go(existing ? { name: 'view', id: existing.id } : { name: 'list' });
    if (info.custom) name.placeholder = `Name of this ${info.name.toLowerCase()}`;
    else if (!info.login) name.placeholder = kind === 'card' ? 'e.g. TSA PreCheck' : kind === 'license' ? 'e.g. Photo editor' : kind === 'apikey' ? 'e.g. Weather service' : kind === 'id' ? 'e.g. Passport' : 'e.g. Safe combination';
    return h(
      'section',
      { class: 'page' },
      embedded ? null : this.header({ label: existing ? existing.name : 'All items', onclick: cancel }),
      h(
        'div',
        {
          class: 'card',
          onkeydown: ((e: KeyboardEvent) => {
            if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
              e.preventDefault();
              save.click();
            }
          }) as EventListener,
        },
        h('h2', {}, existing ? 'Edit' : `Add: ${info.name}`),
        field('name', 'Name', name),
        showLogin ? field('website', 'Website', website) : null,
        showLogin ? field('username', 'Username or email', username) : null,
        showLogin && !existing ? this.loginIdPills(username) : null,
        showLogin ? h('div', { class: 'field' }, h('label', { for: 'f-password' }, 'Password'), h('div', { class: 'inline' }, password, showPw)) : null,
        fieldEditor.element,
        h('div', { class: 'field' }, h('label', { for: 'f-category' }, 'Category'), Object.assign(category, { id: 'f-category', name: 'category' }), newCat),
        field('tier', 'Level', tier),
        error,
        h(
          'div',
          { class: 'actions' },
          h(
            'button',
            {
              type: 'button',
              onclick: () => this.go(existing ? { name: 'view', id: existing.id } : { name: 'list' }),
            },
            'Cancel',
          ),
          save,
        ),
      ),
    );
  }

  /** New item: his saved login IDs as pills under the username box; a tap fills it in. */
  private loginIdPills(username: HTMLInputElement): HTMLElement | null {
    const ids = this.session!.listDefs('login');
    if (!ids.length) return null;
    const pills = ids.map((d) =>
      h('button', { type: 'button', class: 'pill', 'aria-pressed': 'false', title: `Use ${d.name}` }, d.name),
    );
    const mark = () => {
      for (const [i, p] of pills.entries()) p.setAttribute('aria-pressed', String(username.value === ids[i].name));
    };
    for (const [i, p] of pills.entries()) {
      p.addEventListener('click', () => {
        username.value = ids[i].name;
        username.dispatchEvent(new Event('input', { bubbles: true }));
        mark();
      });
    }
    username.addEventListener('input', mark);
    mark();
    return h('div', { class: 'id-pills', role: 'group', 'aria-label': 'Your saved login IDs' }, ...pills);
  }

  /** Settings: usernames and emails he uses often, shown as pills on new items. */
  private renderLoginIdSetting(): HTMLElement {
    const session = this.session!;
    const box = h('div', { class: 'defs' });
    const error = h('p', { class: 'error', role: 'alert' });
    const fill = () => {
      clear(box);
      const own = session.listDefs('login');
      const list = h('ul', { class: 'def-list' });
      for (const d of own) {
        const nameEl = h('span', { class: 'def-name' }, d.name);
        const edit = h('button', { type: 'button', class: 'small' }, 'Edit');
        const remove = h('button', { type: 'button', class: 'small danger' }, 'Remove');
        const row = h('li', {}, nameEl, h('span', { class: 'def-actions' }, edit, remove));
        edit.addEventListener('click', () => {
          const input = h('input', { type: 'text', value: d.name, maxlength: 254, ...NO_SAVE, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': `Change ${d.name}` });
          const ok = h('button', { type: 'button', class: 'small primary' }, 'Save');
          const cancel = h('button', { type: 'button', class: 'small' }, 'Cancel');
          const done = async () => {
            error.textContent = '';
            try {
              await session.editLoginId(d.id, input.value);
              this.toast('Login ID changed.');
              fill();
            } catch (err) {
              error.textContent = friendlyError(err);
            }
          };
          ok.addEventListener('click', () => void done());
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') void done();
            if (e.key === 'Escape') fill();
          });
          cancel.addEventListener('click', fill);
          clear(row);
          row.append(input, h('span', { class: 'def-actions' }, ok, cancel));
          input.focus();
          input.select();
        });
        remove.addEventListener('click', () =>
          this.confirmRemoveDef(`Remove “${d.name}”?`, 'Items that already use it keep it. It just stops showing as a quick pick on new items.', async () => {
            await session.removeLoginId(d.id);
            this.toast('Login ID removed.');
            fill();
          }),
        );
        list.append(row);
      }
      const input = h('input', { type: 'text', id: 'new-login-id', placeholder: 'e.g. pat.kowalski@example.com', maxlength: 254, ...NO_SAVE, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'New login ID' });
      const add = h('button', { type: 'button' }, 'Add');
      const doAdd = async () => {
        error.textContent = '';
        try {
          await session.addLoginId(input.value);
          this.toast('Login ID saved.');
          fill();
          box.querySelector<HTMLInputElement>('#new-login-id')?.focus();
        } catch (err) {
          error.textContent = friendlyError(err);
        }
      };
      add.addEventListener('click', () => void doAdd());
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') void doAdd();
      });
      box.append(
        h('p', { class: 'muted' }, 'Usernames and emails you use a lot. Each shows as a button under the username box on a new item, so one tap fills it in. They sync to all your devices.'),
        ...(own.length ? [list] : []),
        h('div', { class: 'inline add-def' }, input, add),
        error,
      );
    };
    fill();
    return box;
  }

  /** Settings: the starting categories, plus his own ones to add, rename and remove. */
  private renderCategorySetting(): HTMLElement {
    const session = this.session!;
    const box = h('div', { class: 'defs' });
    const error = h('p', { class: 'error', role: 'alert' });
    const fill = () => {
      clear(box);
      const own = session.listDefs('category');
      const list = h('ul', { class: 'def-list' });
      for (const d of own) {
        const nameEl = h('span', { class: 'def-name' }, d.name);
        const rename = h('button', { type: 'button', class: 'small' }, 'Rename');
        const remove = h('button', { type: 'button', class: 'small danger' }, 'Remove');
        const row = h('li', {}, nameEl, h('span', { class: 'def-actions' }, rename, remove));
        rename.addEventListener('click', () => {
          const input = h('input', { type: 'text', value: d.name, maxlength: 60, ...NO_SAVE, 'aria-label': `New name for ${d.name}` });
          const ok = h('button', { type: 'button', class: 'small primary' }, 'Save');
          const cancel = h('button', { type: 'button', class: 'small' }, 'Cancel');
          const done = async () => {
            error.textContent = '';
            try {
              await session.renameCategory(d.id, input.value);
              this.toast('Category renamed.');
              fill();
            } catch (err) {
              error.textContent = friendlyError(err);
            }
          };
          ok.addEventListener('click', () => void done());
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') void done();
            if (e.key === 'Escape') fill();
          });
          cancel.addEventListener('click', fill);
          clear(row);
          row.append(input, h('span', { class: 'def-actions' }, ok, cancel));
          input.focus();
          input.select();
        });
        remove.addEventListener('click', () =>
          this.confirmRemoveDef(`Remove the category “${d.name}”?`, 'Items in it keep the name, and you can still pick it for them. It just leaves the list.', async () => {
            await session.removeCategory(d.id);
            this.toast('Category removed.');
            fill();
          }),
        );
        list.append(row);
      }
      const input = h('input', { type: 'text', id: 'new-category', placeholder: 'New category, e.g. Travel', maxlength: 60, ...NO_SAVE, 'aria-label': 'New category' });
      const add = h('button', { type: 'button' }, 'Add');
      const doAdd = async () => {
        error.textContent = '';
        try {
          await session.addCategory(input.value);
          this.toast('Category added.');
          fill();
          box.querySelector<HTMLInputElement>('#new-category')?.focus();
        } catch (err) {
          error.textContent = friendlyError(err);
        }
      };
      add.addEventListener('click', () => void doAdd());
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') void doAdd();
      });
      box.append(
        h('p', { class: 'muted' }, `Starting ones: ${CATEGORY_LIST}. Add your own below. They sync to all your devices.`),
        ...(own.length ? [list] : []),
        h('div', { class: 'inline add-def' }, input, add),
        error,
      );
    };
    fill();
    return box;
  }

  /** Settings: his own item types, with a button to make a new one. */
  private renderKindSetting(): HTMLElement {
    const session = this.session!;
    const own = session.listDefs('kind');
    const list = h('ul', { class: 'def-list' });
    for (const d of own) {
      const info = kindInfo(d.id as Kind);
      list.append(
        h(
          'li',
          {},
          h('span', { class: 'def-name' }, d.name, h('span', { class: 'def-hint' }, info.hint)),
          h('span', { class: 'def-actions' }, h('button', { type: 'button', class: 'small', onclick: () => this.go({ name: 'kindedit', id: d.id }) }, 'Edit')),
        ),
      );
    }
    return h(
      'div',
      { class: 'defs' },
      h('p', { class: 'muted' }, 'Besides Login, Card, License and the others, make your own kinds of item, each with its own boxes, like “Boat registration” or “Gym membership”.'),
      own.length ? list : null,
      h('button', { type: 'button', onclick: () => this.go({ name: 'kindedit', id: null }) }, '+ New item type'),
    );
  }

  private confirmRemoveDef(title: string, detail: string, run: () => Promise<void>): void {
    const dialog = h(
      'div',
      { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-title' },
      h(
        'div',
        { class: 'card' },
        h('h2', { id: 'confirm-title' }, title),
        h('p', { class: 'muted' }, detail),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', 'data-autofocus': true, onclick: () => dialog.remove() }, 'Keep it'),
          h(
            'button',
            {
              type: 'button',
              class: 'danger',
              onclick: async () => {
                dialog.remove();
                try {
                  await run();
                } catch (err) {
                  this.toast(friendlyError(err));
                }
              },
            },
            'Remove',
          ),
        ),
      ),
    );
    this.deps.root.append(dialog);
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }

  /** Making or changing one of his own item types: a name, login boxes or not, and its starting boxes. */
  private renderKindEditor(id: string | null): HTMLElement {
    const session = this.session!;
    const def = id ? session.listDefs('kind').find((d) => d.id === id) : undefined;
    if (id && !def) return this.renderSettings();
    const back = () => this.go({ name: 'settings' });
    const name = h('input', { type: 'text', id: 'k-name', value: def?.name ?? '', maxlength: 60, placeholder: 'e.g. Boat registration', 'data-autofocus': true, ...NO_SAVE });
    const login = h('input', { type: 'checkbox', id: 'k-login', checked: def?.login === true });
    const typeNames: Record<FieldType, string> = { text: 'Text', hidden: 'Hidden', link: 'Link', date: 'Date' };
    const rows: Array<{ label: HTMLInputElement; type: HTMLSelectElement }> = [];
    const list = h('div', { class: 'field-rows' });
    const addRow = (label = '', type: FieldType = 'text', focus = false) => {
      const l = h('input', { type: 'text', value: label, placeholder: 'Box name, e.g. Hull number', maxlength: 100, ...NO_SAVE, class: 'field-label', 'aria-label': 'Box name' });
      const t = h('select', { class: 'field-type', 'aria-label': 'Kind of box' });
      for (const k of Object.keys(typeNames) as FieldType[]) t.append(h('option', { value: k, selected: k === type }, typeNames[k]));
      const entry = { label: l, type: t };
      const remove = h('button', { type: 'button', class: 'ghost remove-field', 'aria-label': 'Remove this box', title: 'Remove this box' }, '×');
      const rowEl = h('div', { class: 'field-row' }, h('div', { class: 'field-row-top' }, l, t, remove));
      remove.addEventListener('click', () => {
        rows.splice(rows.indexOf(entry), 1);
        rowEl.remove();
      });
      rows.push(entry);
      list.append(rowEl);
      if (focus) l.focus();
    };
    for (const b of def?.starter ?? []) addRow(b.label, b.type);
    if (!def) {
      addRow();
      addRow();
    }
    const more = h('button', { type: 'button', class: 'small add-field' }, '+ Add box');
    more.addEventListener('click', () => addRow('', 'text', true));
    const error = h('p', { class: 'error', role: 'alert' });
    const save = h('button', { type: 'button', class: 'primary' }, 'Save');
    save.addEventListener('click', async () => {
      error.textContent = '';
      const spec = { name: name.value, login: login.checked, starter: rows.map((r) => ({ label: r.label.value, type: r.type.value as FieldType })) };
      save.disabled = true;
      try {
        if (def) await session.updateKind(def.id, spec);
        else await session.addKind(spec);
        this.toast(def ? 'Item type saved.' : 'Item type made. Find it under “+ Add”.');
        back();
      } catch (err) {
        error.textContent = friendlyError(err);
        save.disabled = false;
      }
    });
    const remove = def
      ? h(
          'button',
          {
            type: 'button',
            class: 'danger',
            onclick: () =>
              this.confirmRemoveDef(`Remove the item type “${def.name}”?`, 'It leaves the “+ Add” list. Items you already made with it stay exactly as they are.', async () => {
                await session.removeKind(def.id);
                this.toast('Item type removed.');
                back();
              }),
          },
          'Remove',
        )
      : null;
    return h(
      'section',
      { class: 'page' },
      this.header({ label: 'Settings', onclick: back }),
      h(
        'div',
        { class: 'card' },
        h('h2', {}, def ? 'Edit item type' : 'New item type'),
        h('div', { class: 'field' }, h('label', { for: 'k-name' }, 'Name'), name),
        h('label', { class: 'check', for: 'k-login' }, login, ' Has website, username and password boxes'),
        h('div', { class: 'field-editor' }, h('div', { class: 'field-editor-head' }, h('span', { class: 'label' }, 'Boxes it starts with')), list, more),
        h('p', { class: 'muted' }, 'Hidden boxes are masked like passwords and never searched. Every item can still get more boxes of its own.'),
        def ? h('p', { class: 'muted' }, 'Changes apply to new items. Items you already made keep their boxes.') : null,
        error,
        h('div', { class: 'actions' }, remove, h('button', { type: 'button', onclick: back }, 'Cancel'), save),
      ),
    );
  }

  /** The editable list of an item's own boxes: name, kind of box, value, remove; and "+ Add field". */
  private fieldEditor(initial: readonly Field[]): { element: HTMLElement; read: () => Field[] } {
    const rows: Array<{ field: Field; label: HTMLInputElement; type: HTMLSelectElement; value: HTMLInputElement }> = [];
    const list = h('div', { class: 'field-rows' });
    const typeNames: Record<FieldType, string> = { text: 'Text', hidden: 'Hidden', link: 'Link', date: 'Date' };
    const styleValue = (input: HTMLInputElement, type: FieldType) => {
      input.type = type === 'date' ? 'date' : 'text';
      input.classList.toggle('masked', type === 'hidden');
      input.inputMode = type === 'link' ? 'url' : 'text';
      input.placeholder = type === 'link' ? 'example.com/…' : type === 'hidden' ? 'Hidden like a password' : '';
    };
    const addRow = (f: Field, focus = false) => {
      const label = h('input', { type: 'text', value: f.label, placeholder: 'Name, e.g. Application link', 'aria-label': 'Box name', ...NO_SAVE, class: 'field-label' });
      const type = h('select', { 'aria-label': 'Kind of box', class: 'field-type' });
      for (const t of Object.keys(typeNames) as FieldType[]) type.append(h('option', { value: t, selected: t === f.type }, typeNames[t]));
      const value = h('input', { type: 'text', value: f.value, 'aria-label': f.label || 'Value', ...NO_SAVE, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', class: 'field-value' });
      styleValue(value, f.type);
      type.addEventListener('change', () => styleValue(value, type.value as FieldType));
      label.addEventListener('input', () => value.setAttribute('aria-label', label.value || 'Value'));
      const entry = { field: f, label, type, value };
      const remove = h('button', { type: 'button', class: 'ghost remove-field', 'aria-label': 'Remove this box', title: 'Remove this box' }, '×');
      const rowEl = h('div', { class: 'field-row' }, h('div', { class: 'field-row-top' }, label, type, remove), value);
      remove.addEventListener('click', () => {
        rows.splice(rows.indexOf(entry), 1);
        rowEl.remove();
      });
      rows.push(entry);
      list.append(rowEl);
      if (focus) label.focus();
    };
    for (const f of initial) addRow(f);
    const more = h('button', { type: 'button', class: 'small add-field' }, '+ Add field');
    more.addEventListener('click', () => addRow(newField(), true));
    return {
      element: h('div', { class: 'field-editor' }, h('div', { class: 'field-editor-head' }, h('span', { class: 'label' }, 'Details')), list, more),
      read: () => rows.map((r) => ({ id: r.field.id, label: r.label.value, value: r.value.value, type: r.type.value as FieldType })),
    };
  }

}
