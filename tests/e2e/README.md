# Browser click-through checks

These drive a real Chrome against the built app. They aren't part of `npm test`, because they need Chrome and `playwright-core`, which isn't a project dependency. Run them in a scratch folder:

```
npm i playwright-core   # in a scratch folder, not this repo
npm run build && npx vite preview --port 4173 &
node app-flow.mjs && node archive.mjs && node no-pull-refresh.mjs && node offline.mjs && node biometric-flow.mjs
VITE_GOOGLE_CLIENT_ID=test npx vite build --outDir /tmp/e2e/dist-sync --emptyOutDir && node two-device-sync.mjs
```

`two-device-sync.mjs` fakes Google sign-in and Google Drive. Two separate browser profiles (a "Mac" and a "phone") then create a vault, connect, copy the vault across, edit on both sides and check that everything merges.

`biometric-flow.mjs` uses Chrome's pretend fingerprint reader (a virtual authenticator with the PRF extension) to switch Face ID / Touch ID on in Settings, lock, unlock with it (Everyday only), and check what happens when the passkey is gone.
