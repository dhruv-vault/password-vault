// The screens: first-time setup, unlock, list, view, add/edit.

import { AutoLock } from '../autolock';
import { AutoClearClipboard } from '../clipboard';
import { TamperedVaultError, VaultFormatError, WrongPasswordError } from '../crypto/errors';
import { type Entry, type EntryFields, CATEGORIES } from '../model';
import { VaultSession } from '../session';
import {
  APP_NAME,
  CLIPBOARD_CLEAR_MS,
  EVERYDAY_LOCK_MS,
  IMPORTANT_LOCK_MS,
  IMPORTANT_MAX_OPEN_MS,
  MIN_MASTER_LENGTH,
} from '../settings';
import type { VaultStore } from '../storage/local-store';
import { GOOGLE_CLIENT_ID } from '../config';
import { SyncController, type SyncStatus } from '../sync/controller';
import { clear, h } from './dom';

type Screen =
  | { name: 'loading' }
  | { name: 'setup' }
  | { name: 'unlock'; message?: string }
  | { name: 'list' }
  | { name: 'view'; id: string }
  | { name: 'edit'; id: string | null }
  | { name: 'kit'; afterSetup: boolean };

export interface AppDeps {
  root: HTMLElement;
  store: VaultStore;
  clipboard?: AutoClearClipboard;
  /** Override for tests; defaults to the configured client ID. */
  googleClientId?: string;
}

/**
 * Attributes that ask browsers and password-manager extensions not to offer to
 * save what's typed (so nothing ends up in iCloud Keychain or Google's manager).
 */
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

export function friendlyError(err: unknown): string {
  if (err instanceof WrongPasswordError) return 'That master password didn’t work. Please try again.';
  if (err instanceof TamperedVaultError) return 'The saved vault looks damaged or changed, so it won’t open.';
  if (err instanceof VaultFormatError) return err.message;
  if (err instanceof Error && err.message && !/\b(key|password)\b.*[:=]/i.test(err.message)) return err.message;
  return 'Something went wrong. Please try again.';
}

export class App {
  private session: VaultSession | null = null;
  private screen: Screen = { name: 'loading' };
  private query = '';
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
        // Leaving the app: Important entries lock straight away, and the screen is
        // blanked so the phone's app-switcher picture shows nothing.
        this.lockImportant(false);
        document.body.classList.add('privacy');
      } else {
        document.body.classList.remove('privacy');
      }
      if (document.visibilityState === 'visible') {
        this.autolock?.check();
        this.sync.schedule(0);
        if (this.clipboard.owesClear) void this.clipboard.clearNow();
      }
    });
    // Closing the tab or app: forget everything.
    window.addEventListener('pagehide', () => this.lock());

    window.addEventListener('online', () => this.sync.schedule(0));
    await this.sync.init();
    const exists = await VaultSession.exists(this.deps.store);
    this.go(exists ? { name: 'unlock' } : { name: 'setup' });
  }

  // -------------------------------------------------------------------------

  private go(screen: Screen): void {
    this.screen = screen;
    this.render();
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
      this.go({ name: 'list' });
      this.toast('Important entries locked again.');
    } else if (s.name === 'list') {
      this.render();
    }
  }

  /** Asks for the master password and opens the Important entries. Resolves true if opened. */
  private askToUnlockImportant(reason: string): Promise<boolean> {
    return new Promise((resolve) => {
      const pw = h('input', { type: 'password', id: 'imp-pw', ...NO_SAVE });
      const error = h('p', { class: 'error', role: 'alert' });
      const ok = h('button', { type: 'submit', class: 'primary' }, 'Unlock');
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
          h('h2', { id: 'imp-title' }, '⭐ Important entries'),
          h('p', {}, reason),
          h('label', { for: 'imp-pw' }, 'Master password'),
          pw,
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
    });
  }

  private importantMax: ReturnType<typeof setTimeout> | null = null;

  private startImportantTimer(): void {
    this.importantLock?.stop();
    if (this.importantMax) clearTimeout(this.importantMax);
    // Hard limit: Important locks again a few minutes after unlocking, however busy he is.
    this.importantMax = setTimeout(() => this.lockImportant(true), IMPORTANT_MAX_OPEN_MS);
    this.importantLock = new AutoLock({
      timeoutMs: IMPORTANT_LOCK_MS,
      checkEveryMs: 2_000,
      onLock: () => this.lockImportant(true),
    });
    this.importantLock.start();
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
    void this.clipboard.clearNow();
    if (this.screen.name !== 'setup' && this.screen.name !== 'loading') {
      this.go({ name: 'unlock', message });
    }
  }

  private startSession(session: VaultSession, first: Screen = { name: 'list' }): void {
    this.session = session;
    this.autolock = new AutoLock({
      timeoutMs: EVERYDAY_LOCK_MS,
      onLock: () => this.lock('Locked after a few minutes of no use.'),
    });
    this.autolock.start();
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

  private async copy(text: string, what: string): Promise<void> {
    try {
      await this.clipboard.copy(text);
      this.toast(`${what} copied. The clipboard clears in ${CLIPBOARD_CLEAR_MS / 1000} seconds.`);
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
        return this.renderList();
      case 'view':
        return this.renderView(this.screen.id);
      case 'edit':
        return this.renderEdit(this.screen.id);
      case 'kit':
        return this.renderKit(this.screen.afterSetup);
    }
  }

  private renderSetup(): HTMLElement {
    const pw = h('input', { type: 'password', id: 'pw', ...NO_SAVE, 'data-autofocus': true });
    const pw2 = h('input', { type: 'password', id: 'pw2', ...NO_SAVE });
    const understood = h('input', { type: 'checkbox', id: 'understood' });
    const error = h('p', { class: 'error', role: 'alert' });
    const button = h('button', { type: 'submit', class: 'primary' }, 'Create my vault');

    const form = h(
      'form',
      {
        class: 'card',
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
            error.textContent = 'Please tick the box to confirm you understand there is no password reset.';
            return;
          }
          button.disabled = true;
          button.textContent = 'Creating…';
          try {
            const session = await VaultSession.create(pw.value, this.deps.store, this.sessionOptions);
            pw.value = '';
            pw2.value = '';
            session.lockTier('important');
            this.startSession(session, { name: 'kit', afterSetup: true });
          } catch (err) {
            error.textContent = friendlyError(err);
            button.disabled = false;
            button.textContent = 'Create my vault';
          }
        },
      },
      h('h1', {}, `Welcome to ${APP_NAME}`),
      h('p', {}, 'Choose one master password. It’s the only key to all your other passwords.'),
      h(
        'div',
        { class: 'warning' },
        h('strong', {}, 'There is no “forgot password”. '),
        'If you lose the master password, nobody (not even us) can open your vault. Write it down on paper and keep it somewhere safe at home.',
      ),
      h('label', { for: 'pw' }, 'Master password'),
      pw,
      h('label', { for: 'pw2' }, 'Type it again'),
      pw2,
      h('label', { class: 'check', for: 'understood' }, understood, ' I understand there is no way to reset it.'),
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
        note.textContent = 'Still connecting to Google. Try again in a moment.';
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
        return 'Google Drive: not connected.';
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
    if (s.kind === 'needs-sign-in' || s.kind === 'error') {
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
      type: 'password',
      id: 'pw',
      ...NO_SAVE,
      'data-autofocus': true,
    });
    const error = h('p', { class: 'error', role: 'alert' });
    const button = h('button', { type: 'submit', class: 'primary' }, 'Unlock');
    return h(
      'form',
      {
        class: 'card',
        onsubmit: async (e: Event) => {
          e.preventDefault();
          if (!pw.value) return;
          error.textContent = '';
          this.sync.signInDuringTap();
          button.disabled = true;
          button.textContent = 'Unlocking…';
          try {
            const session = await VaultSession.open(pw.value, this.deps.store, ['everyday'], this.sessionOptions);
            pw.value = '';
            this.startSession(session);
          } catch (err) {
            pw.value = '';
            error.textContent = friendlyError(err);
            button.disabled = false;
            button.textContent = 'Unlock';
            pw.focus();
          }
        },
      },
      h('h1', {}, `🔒 ${APP_NAME}`),
      message ? h('p', { class: 'muted' }, message) : null,
      h('label', { for: 'pw' }, 'Master password'),
      pw,
      error,
      button,
    );
  }

  private header(...right: HTMLElement[]): HTMLElement {
    const status = h('div', { id: 'sync-status', role: 'status' });
    queueMicrotask(() => this.renderSyncStatus());
    return h(
      'div',
      {},
      h(
        'header',
        { class: 'bar' },
        h('span', { class: 'title' }, APP_NAME),
        h('span', { class: 'spacer' }),
        ...right,
        h('button', { type: 'button', class: 'ghost', onclick: () => this.go({ name: 'kit', afterSetup: false }) }, 'Emergency kit'),
        h('button', { type: 'button', class: 'ghost', onclick: () => this.lock() }, '🔒 Lock'),
      ),
      this.sync.enabled ? status : null,
    );
  }

  private renderList(): HTMLElement {
    const session = this.session!;
    const results = h('ul', { class: 'entries' });
    const fill = () => {
      clear(results);
      const items = session.list(this.query);
      if (items.length === 0) {
        // While Important is locked its entries are hidden, so don't say "no passwords".
        const importantLocked = !session.isUnlocked('important');
        const message = this.query
          ? importantLocked
            ? 'Nothing matches that search. Important entries are locked, so they aren’t searched. Unlock them above to include them.'
            : 'Nothing matches that search.'
          : importantLocked
            ? 'No passwords showing. Important entries stay hidden until you unlock them above. Tap “Add” to save a new one.'
            : 'No passwords yet. Tap “Add” to save your first one.';
        results.append(h('li', { class: 'empty' }, message));
        return;
      }
      for (const entry of items) {
        results.append(
          h(
            'li',
            {},
            h(
              'button',
              { type: 'button', class: 'entry', onclick: () => this.go({ name: 'view', id: entry.id }) },
              h('span', { class: 'name' }, entry.tier === 'important' ? `⭐ ${entry.name}` : entry.name),
              h('span', { class: 'sub' }, entry.username || entry.website || ''),
              entry.category ? h('span', { class: 'tag' }, entry.category) : null,
            ),
          ),
        );
      }
    };
    const search = h('input', {
      type: 'search',
      placeholder: 'Search',
      'aria-label': 'Search',
      value: this.query,
      autocomplete: 'off',
      oninput: (e: Event) => {
        this.query = (e.target as HTMLInputElement).value;
        fill();
      },
    });
    fill();
    const importantOpen = session.isUnlocked('important');
    const importantBar = importantOpen
      ? h(
          'div',
          { class: 'important-bar open' },
          h('span', {}, '⭐ Important entries are open. They lock again after a minute of no use.'),
          h('button', { type: 'button', class: 'small', onclick: () => this.lockImportant(true) }, 'Lock now'),
        )
      : h(
          'button',
          {
            type: 'button',
            class: 'important-bar',
            onclick: async () => {
              if (await this.askToUnlockImportant('Enter your master password to see bank, email and other Important entries.')) {
                this.render();
              }
            },
          },
          '⭐ Important entries are locked. Tap to unlock.',
        );
    return h(
      'section',
      { class: 'page' },
      this.header(),
      h(
        'div',
        { class: 'toolbar' },
        search,
        h('button', { type: 'button', class: 'primary', onclick: () => this.go({ name: 'edit', id: null }) }, '+ Add'),
      ),
      importantBar,
      results,
    );
  }

  private renderView(id: string): HTMLElement {
    const entry = this.session!.get(id);
    if (!entry) {
      queueMicrotask(() => this.go({ name: 'list' }));
      return h('section', {});
    }
    const pwValue = h('span', { class: 'secret' }, '••••••••••');
    let shown = false;
    const toggle = h('button', { type: 'button', class: 'ghost small' }, 'Show');
    toggle.addEventListener('click', () => {
      shown = !shown;
      pwValue.textContent = shown ? entry.password : '••••••••••';
      toggle.textContent = shown ? 'Hide' : 'Show';
    });
    const url = safeWebsiteUrl(entry.website);

    const row = (label: string, value: Node | string, ...actions: HTMLElement[]) =>
      h('div', { class: 'row' }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, value), ...actions);

    return h(
      'section',
      { class: 'page' },
      this.header(),
      h(
        'div',
        { class: 'card' },
        h('button', { type: 'button', class: 'ghost back', onclick: () => this.go({ name: 'list' }) }, '‹ Back'),
        h('h2', {}, entry.name),
        entry.tier === 'important' ? h('p', { class: 'tag important' }, 'Important') : null,
        entry.website
          ? row(
              'Website',
              url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, entry.website) : entry.website,
            )
          : null,
        row(
          'Username',
          entry.username || '—',
          h('button', { type: 'button', class: 'small', onclick: () => void this.copy(entry.username, 'Username'), disabled: !entry.username }, 'Copy'),
        ),
        row(
          'Password',
          pwValue,
          toggle,
          h('button', { type: 'button', class: 'small primary', onclick: () => void this.copy(entry.password, 'Password'), disabled: !entry.password }, 'Copy'),
        ),
        entry.category ? row('Category', entry.category) : null,
        entry.notes ? row('Notes', h('span', { class: 'notes' }, entry.notes)) : null,
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', onclick: () => this.go({ name: 'edit', id }) }, 'Edit'),
          h('button', { type: 'button', class: 'danger', onclick: () => this.confirmDelete(entry) }, 'Delete'),
        ),
      ),
    );
  }

  private renderKit(afterSetup: boolean): HTMLElement {
    const address = `${location.origin}${location.pathname}`;
    const blank = (label: string) =>
      h('div', { class: 'kit-line' }, h('span', { class: 'kit-label' }, label), h('span', { class: 'kit-blank' }));
    return h(
      'section',
      { class: 'page kit-page' },
      afterSetup ? null : this.header(),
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
        h('h2', {}, 'Write these in by hand'),
        blank('Master password'),
        blank(''),
        blank('Google account (email)'),
        blank('Google password'),
        h('p', { class: 'muted' }, 'Nobody can reset your master password, not even us. If you change it, make a new kit.'),
        h('p', { class: 'muted' }, `Printed ${new Date().toLocaleDateString()}`),
        h(
          'div',
          { class: 'actions no-print' },
          afterSetup
            ? h('button', { type: 'button', onclick: () => this.go({ name: 'list' }) }, 'Continue to my vault')
            : h('button', { type: 'button', onclick: () => this.go({ name: 'list' }) }, '‹ Back'),
          h('button', { type: 'button', class: 'primary', onclick: () => window.print() }, '🖨 Print'),
        ),
      ),
    );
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

  private renderEdit(id: string | null): HTMLElement {
    const existing = id ? this.session!.get(id) : undefined;
    const field = (name: keyof EntryFields, label: string, input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => {
      input.id = `f-${name}`;
      input.name = name;
      return h('div', { class: 'field' }, h('label', { for: input.id }, label), input);
    };
    const name = h('input', { type: 'text', value: existing?.name ?? '', 'data-autofocus': true, ...NO_SAVE });
    const website = h('input', { type: 'text', value: existing?.website ?? '', inputmode: 'url', ...NO_SAVE, autocapitalize: 'off', placeholder: 'example.com' });
    const username = h('input', { type: 'text', value: existing?.username ?? '', ...NO_SAVE, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
    const password = h('input', {
      type: 'text',
      id: 'f-password',
      name: 'secret-value',
      class: 'masked',
      value: existing?.password ?? '',
      ...NO_SAVE,
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
    });
    const showPw = h('button', { type: 'button', class: 'ghost small' }, 'Show');
    showPw.addEventListener('click', () => {
      const hidden = password.classList.toggle('masked');
      showPw.textContent = hidden ? 'Show' : 'Hide';
    });
    const category = h('select', {});
    const currentCat = existing?.category ?? '';
    const cats: string[] = [...CATEGORIES];
    if (currentCat && !cats.includes(currentCat)) cats.push(currentCat);
    category.append(h('option', { value: '' }, '—'));
    for (const c of cats) category.append(h('option', { value: c, selected: c === currentCat }, c));
    const tier = h('select', {});
    tier.append(
      h('option', { value: 'everyday', selected: (existing?.tier ?? 'everyday') === 'everyday' }, 'Everyday (shopping, streaming, forums)'),
      h('option', { value: 'important', selected: existing?.tier === 'important' }, 'Important (bank, email, anything with money)'),
    );
    const notes = h('textarea', { rows: 3 });
    notes.value = existing?.notes ?? '';
    const error = h('p', { class: 'error', role: 'alert' });
    const save = h('button', { type: 'button', class: 'primary' }, 'Save');
    save.addEventListener('click', async () => {
      error.textContent = '';
      const fields: EntryFields = {
        name: name.value,
        website: website.value,
        username: username.value,
        password: password.value,
        notes: notes.value,
        category: category.value,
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
    return h(
      'section',
      { class: 'page' },
      this.header(),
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
        h('h2', {}, existing ? 'Edit' : 'Add a password'),
        field('name', 'Name', name),
        field('website', 'Website', website),
        field('username', 'Username or email', username),
        h('div', { class: 'field' }, h('label', { for: 'f-password' }, 'Password'), h('div', { class: 'inline' }, password, showPw)),
        field('category', 'Category', category),
        field('tier', 'Level', tier),
        field('notes', 'Notes', notes),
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
}
