// Public settings. Nothing secret belongs here (the repo is public).

/**
 * Google OAuth *client ID* for the app's web address. Public by design: it only
 * identifies the app to Google. Google Cloud project "Password Vault"
 * (password-vault-516123), client "Password Vault web", allowed origin
 * https://dhruv-vault.github.io. A build-time VITE_GOOGLE_CLIENT_ID overrides it
 * (used by the fake-Google browser test).
 */
const REAL_CLIENT_ID = '381807027974-4u0o2002ok669pdt16f42harnua3m994.apps.googleusercontent.com';
export const GOOGLE_CLIENT_ID: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || REAL_CLIENT_ID;
