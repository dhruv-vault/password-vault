// Public settings. Nothing secret belongs here (the repo is public).

/**
 * Google OAuth *client ID* for the app's web address. Public by design: it only
 * identifies the app to Google. Filled in after the Google Cloud setup (Phase 4).
 * Empty means Drive sync isn't set up yet, and the app works on this device only.
 */
export const GOOGLE_CLIENT_ID: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';
