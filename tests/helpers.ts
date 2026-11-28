import { TEST_ONLY_KDF } from '../src/crypto/kdf';
import type { KdfLimits } from '../src/crypto/vault-file';
import type { EntryFields } from '../src/model';
import type { SessionOptions } from '../src/session';

export const TEST_LIMITS: KdfLimits = {
  memoryKiB: { min: 8, max: 1024 * 1024 },
  iterations: { min: 1, max: 50 },
  parallelism: { min: 1, max: 4 },
};

export const FAST: SessionOptions = { kdf: TEST_ONLY_KDF, limits: TEST_LIMITS };

// Fake data only (security rule 7).
export const MASTER = 'Tractor-Lantern-Orchard-Gravel-19';

export function fields(over: Partial<EntryFields> = {}): EntryFields {
  return {
    name: 'Streamflix',
    website: 'streamflix.example',
    username: 'pat@example.com',
    password: 'Fake-Stream-Pass-111',
    notes: '',
    category: 'Entertainment',
    tier: 'everyday',
    ...over,
  };
}
