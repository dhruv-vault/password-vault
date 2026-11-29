// Recovery questions: a second way into the vault, chosen by the owner on 2026-11-28.
//
// He picks 10 questions and answers them. Later, any 8 right answers open the
// vault. Capitals, accents written different ways, and extra spaces don't matter.
//
// How it's sealed (only Web Crypto and Argon2id, no home-made crypto):
//
//   a random recovery key R seals the Everyday and Important keys
//   for every set of 8 questions (45 sets):
//     those 8 answers ──Argon2id──▶ a key that seals R
//
// So any 8 right answers rebuild one of the 45 keys, which opens R, which opens
// the tier keys. Each set costs one full Argon2id run to try, exactly like a
// master password guess. Opening tries the sets one by one, so it takes up to
// 45 times as long as a normal unlock (setting up does all 45).
//
// Honest limit (explained to him before he chose it): the vault is then only as
// strong as the hardest-to-guess 8 answers, and answers about someone's life
// can often be guessed or looked up. The questions themselves are stored in the
// plain part of the file so they can be shown before unlocking.
//
// The answers are also kept sealed with the Important key (his choice, so that
// changing one question doesn't mean retyping all ten). That adds nothing for
// someone without the key: anyone who can open Important already sees everything.

import { type Sealed, generateWrappingKey, open, randomBytes, seal, unwrapTierKey, unwrapWrappingKey, wrapTierKey } from './aead';
import { utf8 } from './encoding';
import { TamperedVaultError, VaultFormatError, WrongAnswersError } from './errors';
import { KDF_LIMITS, type KdfParams, SALT_BYTES, deriveMasterKey } from './kdf';
import {
  type KdfLimits,
  type RecoveryBlock,
  type Tier,
  type TierKeys,
  type VaultFile,
  RECOVERY_LIMITS,
  TIERS,
  checkKdf,
  recoveryAadPrefix,
  relockWithPassword,
  unwrapForRelock,
} from './vault-file';

export const QUESTION_COUNT = RECOVERY_LIMITS.questions;
export const ANSWERS_NEEDED = RECOVERY_LIMITS.need;

/** Makes an answer case-neutral: same letters in any capitals, any spacing, any accent encoding. */
export function normalizeAnswer(answer: string): string {
  return answer.normalize('NFKC').toLowerCase().normalize('NFKC').trim().replace(/\s+/g, ' ');
}

/** Every way to pick k of n positions, in a fixed order (ascending, lexicographic). */
export function combinations(n: number, k: number): number[][] {
  const out: number[][] = [];
  const pick: number[] = [];
  const walk = (start: number) => {
    if (pick.length === k) {
      out.push([...pick]);
      return;
    }
    for (let i = start; i <= n - (k - pick.length); i++) {
      pick.push(i);
      walk(i + 1);
      pick.pop();
    }
  };
  walk(0);
  return out;
}

function comboLabel(combo: number[]): string {
  return combo.map((i) => i + 1).join(',');
}

/** The text fed to Argon2id for one set of answers. Says which questions they belong to. */
function comboSecret(combo: number[], normalized: string[]): string {
  return `${comboLabel(combo)}|${JSON.stringify(combo.map((i) => normalized[i]))}`;
}

type IdHeader = Pick<VaultFile, 'format' | 'version' | 'vaultId'>;

function comboAad(file: IdHeader, r: Pick<RecoveryBlock, 'kdf' | 'salt' | 'questions' | 'need'>, combo: number[]) {
  return utf8(`${recoveryAadPrefix(file, r)}|combo:${comboLabel(combo)}`);
}

function answersAad(file: IdHeader, r: Pick<RecoveryBlock, 'kdf' | 'salt' | 'questions' | 'need'>) {
  return utf8(`${recoveryAadPrefix(file, r)}|answers`);
}

function tierAad(file: IdHeader, r: Pick<RecoveryBlock, 'kdf' | 'salt' | 'questions' | 'need'>, tier: Tier) {
  return utf8(`${recoveryAadPrefix(file, r)}|rkey:${tier}`);
}

export type Progress = (done: number, total: number) => void;

/** Lets the screen redraw (progress) between the slow key runs. */
const breather = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const sameQuestion = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function checkQuestions(questions: string[], answers: Array<string | null>): string[] {
  if (questions.length !== QUESTION_COUNT || answers.length !== QUESTION_COUNT) {
    throw new Error(`Please fill in all ${QUESTION_COUNT} questions and answers.`);
  }
  const qs = questions.map((q) => q.trim().replace(/\s+/g, ' '));
  if (qs.some((q) => q.length === 0)) throw new Error('Every question needs some words in it.');
  if (qs.some((q) => q.length > RECOVERY_LIMITS.maxQuestionLength)) throw new Error('One of the questions is too long.');
  if (new Set(qs.map((q) => q.toLowerCase())).size !== qs.length) throw new Error('Two of the questions are the same. Please make each one different.');
  return qs;
}

/** The saved answers, or null if this vault has none saved (set up before they were kept). */
async function savedAnswers(file: VaultFile, importantKey: CryptoKey): Promise<string[] | null> {
  const r = file.recovery;
  if (!r?.answers) return null;
  const text = new TextDecoder().decode(await open(importantKey, r.answers, answersAad(file, r)));
  const list = JSON.parse(text) as unknown;
  if (!Array.isArray(list) || list.length !== r.questions.length || !list.every((a) => typeof a === 'string' && a)) {
    throw new TamperedVaultError();
  }
  return list as string[];
}

/** True if a question can be changed by typing just its new answer. */
export function canKeepAnswers(file: VaultFile): boolean {
  return Boolean(file.recovery?.answers);
}

/**
 * Sets up (or replaces) the recovery questions. Needs the master password.
 * An answer left as null (or blank) keeps the saved answer to that question, as
 * long as the question itself is unchanged. A changed question needs a new answer.
 * Runs Argon2id 45 times, so it takes a while: progress is reported as it goes.
 * Returns the new file (with a new lock version so other devices pick it up).
 */
export async function setRecoveryQuestions(
  file: VaultFile,
  masterPassword: string,
  questions: string[],
  answers: Array<string | null>,
  options: { kdf?: KdfParams; limits?: KdfLimits; onProgress?: Progress; now?: number } = {},
): Promise<VaultFile> {
  const qs = checkQuestions(questions, answers);
  const tierKeys = await unwrapForRelock(file, masterPassword);
  const typed = answers.map((a) => (a === null ? '' : normalizeAnswer(a)));
  let old: string[] | null = null;
  if (typed.some((a) => a.length === 0)) {
    old = file.recovery ? await savedAnswers(file, tierKeys.important) : null;
    if (!old) throw new Error('Please answer every question.');
  }
  const normalized = typed.map((a, i) => {
    if (a) return a;
    if (!sameQuestion(qs[i], file.recovery!.questions[i])) {
      throw new Error(`You changed question ${i + 1}, so it needs a new answer.`);
    }
    return old![i];
  });
  const header = {
    kdf: checkKdf(options.kdf ?? file.kdf, options.limits ?? KDF_LIMITS),
    salt: randomBytes(SALT_BYTES),
    questions: qs,
    need: ANSWERS_NEEDED,
  };
  const recoveryKey = await generateWrappingKey();
  const keys = {} as Record<Tier, Sealed>;
  for (const tier of TIERS) keys[tier] = await wrapTierKey(recoveryKey, tierKeys[tier], tierAad(file, header, tier));

  const sets = combinations(QUESTION_COUNT, ANSWERS_NEEDED);
  const combos: Sealed[] = [];
  for (let i = 0; i < sets.length; i++) {
    const k = await deriveMasterKey(comboSecret(sets[i], normalized), header.salt, header.kdf);
    combos.push(await wrapTierKey(k, recoveryKey, comboAad(file, header, sets[i])));
    options.onProgress?.(i + 1, sets.length);
    await breather();
  }
  // A new lock version (so other devices pick the questions up) means the master
  // password's sealed keys are made again too, with the same password.
  const answersSealed = await seal(tierKeys.important, utf8(JSON.stringify(normalized)), answersAad(file, header));
  const relocked = await relockWithPassword(file, tierKeys, masterPassword, file.kdf, options.limits ?? KDF_LIMITS, options.now);
  return { ...relocked.file, recovery: { ...header, combos, keys, answers: answersSealed } };
}

/** Removes the recovery questions. Needs the master password. */
export async function removeRecoveryQuestions(
  file: VaultFile,
  masterPassword: string,
  options: { limits?: KdfLimits; now?: number } = {},
): Promise<VaultFile> {
  const tierKeys = await unwrapForRelock(file, masterPassword);
  const relocked = await relockWithPassword(file, tierKeys, masterPassword, file.kdf, options.limits ?? KDF_LIMITS, options.now);
  return { ...relocked.file, recovery: null };
}

/**
 * Opens the vault with the answers. Tries every set of 8 until one works.
 * Returns both tier keys (usable, not readable) and, separately, re-sealable copies
 * so a new master password can be set straight away. Throws WrongAnswersError.
 */
export async function unlockWithAnswers(
  file: VaultFile,
  answers: string[],
  onProgress?: Progress,
): Promise<{ keys: Required<TierKeys>; forRelock: Record<Tier, CryptoKey> }> {
  const r = file.recovery;
  if (!r) throw new VaultFormatError('no recovery questions are set up');
  if (answers.length !== r.questions.length) throw new WrongAnswersError();
  const normalized = answers.map(normalizeAnswer);
  const sets = combinations(r.questions.length, r.need);
  for (let i = 0; i < sets.length; i++) {
    const set = sets[i];
    onProgress?.(i + 1, sets.length);
    await breather();
    if (set.some((q) => normalized[q].length === 0)) continue; // a blank answer can't be right
    const k = await deriveMasterKey(comboSecret(set, normalized), r.salt, r.kdf);
    let recoveryKey: CryptoKey;
    try {
      recoveryKey = await unwrapWrappingKey(k, r.combos[i], comboAad(file, r, set));
    } catch {
      continue;
    }
    const keys = {} as Required<TierKeys>;
    const forRelock = {} as Record<Tier, CryptoKey>;
    try {
      for (const tier of TIERS) {
        keys[tier] = await unwrapTierKey(recoveryKey, r.keys[tier], tierAad(file, r, tier));
        forRelock[tier] = await unwrapTierKey(recoveryKey, r.keys[tier], tierAad(file, r, tier), true);
      }
    } catch {
      // Right answers but the sealed keys don't open: the file was changed.
      throw new TamperedVaultError();
    }
    return { keys, forRelock };
  }
  throw new WrongAnswersError();
}

/** Suggested questions he can keep or rewrite. Chosen to be things only he would know, not public records. */
export const SUGGESTED_QUESTIONS: readonly string[] = [
  'What was the name of your first pet?',
  'What was the make and model of your first car or truck?',
  'What was the name of the street you lived on as a child?',
  'What was the first name of your best friend as a kid?',
  'What was the name of your first boss?',
  'What was the first concert or game you went to?',
  'What was your childhood nickname?',
  'What was the name of a teacher you remember from school?',
  'What was the first job you were paid for?',
  'Where do you most like to go fishing or camping?',
];
