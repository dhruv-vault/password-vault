// Signing in to Google to get a short-lived Drive pass (an "access token").
//
// Google's sign-in library is the only outside script the app ever loads, and only
// once Drive is set up. The token stays in memory, is never saved, and only allows
// access to files this app created (drive.file).

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}
interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void;
}
interface GoogleGlobal {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type?: string }) => void;
      }): TokenClient;
      revoke(token: string, done?: () => void): void;
    };
  };
}

export class NeedsSignInError extends Error {
  constructor() {
    super('Tap “Connect Google Drive” to sync.');
    this.name = 'NeedsSignInError';
  }
}

let loading: Promise<GoogleGlobal> | null = null;

function loadLibrary(): Promise<GoogleGlobal> {
  loading ??= new Promise((resolve, reject) => {
    const existing = (window as unknown as { google?: GoogleGlobal }).google;
    if (existing?.accounts?.oauth2) return resolve(existing);
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => {
      const g = (window as unknown as { google?: GoogleGlobal }).google;
      if (g?.accounts?.oauth2) resolve(g);
      else reject(new Error('Google sign-in didn’t load.'));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('Couldn’t reach Google. Are you online?'));
    };
    document.head.append(script);
  });
  return loading;
}

export class GoogleAuth {
  private client: TokenClient | null = null;
  private token: { value: string; expiresAt: number } | null = null;
  private waiting: { resolve: (t: string) => void; reject: (e: Error) => void } | null = null;

  constructor(private readonly clientId: string) {}

  /** Loads Google's library ahead of time, so a tap can open the sign-in window straight away. */
  async prepare(): Promise<void> {
    if (this.client) return;
    const google = await loadLibrary();
    this.client = google.accounts.oauth2.initTokenClient({
      client_id: this.clientId,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        const w = this.waiting;
        this.waiting = null;
        if (r.access_token) {
          this.token = { value: r.access_token, expiresAt: Date.now() + ((r.expires_in ?? 3600) - 120) * 1000 };
          w?.resolve(r.access_token);
        } else {
          w?.reject(new NeedsSignInError());
        }
      },
      error_callback: () => {
        const w = this.waiting;
        this.waiting = null;
        w?.reject(new NeedsSignInError());
      },
    });
  }

  get ready(): boolean {
    return this.client !== null;
  }

  hasToken(): boolean {
    return !!this.token && this.token.expiresAt > Date.now();
  }

  /**
   * Opens Google's sign-in window. Must be called straight from a tap or click
   * (browsers block pop-ups otherwise), after prepare() has finished.
   * If he already agreed before, the window closes by itself.
   */
  signIn(): Promise<string> {
    if (!this.client) return Promise.reject(new NeedsSignInError());
    return new Promise((resolve, reject) => {
      this.waiting?.reject(new NeedsSignInError());
      this.waiting = { resolve, reject };
      this.client!.requestAccessToken({ prompt: '' });
    });
  }

  /** The current token, or NeedsSignInError if a tap is needed first. */
  async getToken(): Promise<string> {
    if (this.hasToken()) return this.token!.value;
    this.token = null;
    throw new NeedsSignInError();
  }

  /** Forget the token (on lock). */
  forget(): void {
    this.token = null;
  }
}
