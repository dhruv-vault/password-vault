// Errors the rest of the app can show in plain words.
// None of these messages ever include a password, key or decrypted data.

/** The master password didn't open the vault (or the key part of the file was damaged). */
export class WrongPasswordError extends Error {
  constructor() {
    super('That master password did not open the vault.');
    this.name = 'WrongPasswordError';
  }
}

/** The file opened with the right key, but its contents were changed or damaged. */
export class TamperedVaultError extends Error {
  constructor() {
    super('The vault file has been changed or damaged and cannot be trusted.');
    this.name = 'TamperedVaultError';
  }
}

/** The file isn't a vault file we understand (wrong shape, unknown version, unsafe settings). */
export class VaultFormatError extends Error {
  constructor(detail: string) {
    super(`This is not a vault file this app can open (${detail}).`);
    this.name = 'VaultFormatError';
  }
}

/** The recovery answers didn't open the vault (fewer than 8 were right). */
export class WrongAnswersError extends Error {
  constructor() {
    super('Those answers didn’t open the vault. At least 8 of the 10 need to match what you set up.');
    this.name = 'WrongAnswersError';
  }
}
