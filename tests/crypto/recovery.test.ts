import { describe, expect, it } from 'vitest';
import { TamperedVaultError, VaultFormatError, WrongAnswersError, WrongPasswordError } from '../../src/crypto/errors';
import { TEST_ONLY_KDF } from '../../src/crypto/kdf';
import {
  ANSWERS_NEEDED,
  QUESTION_COUNT,
  SUGGESTED_QUESTIONS,
  combinations,
  canKeepAnswers,
  normalizeAnswer,
  removeRecoveryQuestions,
  setRecoveryQuestions,
  unlockWithAnswers,
} from '../../src/crypto/recovery';
import {
  type VaultFile,
  changeMasterPassword,
  createVault,
  parseVault,
  readSection,
  relockWithPassword,
  serializeVault,
  unlock,
} from '../../src/crypto/vault-file';
import { MASTER, TEST_LIMITS } from '../helpers';

// Fake data only (security rule 7).
const EVERYDAY = [{ name: 'Streamflix', password: 'Fake-Stream-Pass-111' }];
const IMPORTANT = [{ name: 'Prairie Bank', password: 'Fake-Bank-Pass-999' }];
const QUESTIONS = [...SUGGESTED_QUESTIONS];
const ANSWERS = ['Biscuit', 'Ford F-150', 'Elm Street', 'Tommy', 'Mr Hale', 'Cubs game', 'Sparky', 'Mrs Ortiz', 'Paper route', 'Lake Okoboji'];
const OPTS = { kdf: TEST_ONLY_KDF, limits: TEST_LIMITS };

const roundTrip = (f: VaultFile) => parseVault(serializeVault(f), TEST_LIMITS);

async function vaultWithQuestions() {
  const { file } = await createVault(MASTER, { everyday: EVERYDAY, important: IMPORTANT }, TEST_ONLY_KDF, TEST_LIMITS);
  const withQ = await setRecoveryQuestions(file, MASTER, QUESTIONS, ANSWERS, OPTS);
  return roundTrip(withQ);
}

/** The answers with the given question numbers (0-based) answered wrongly. */
function withWrong(...wrong: number[]): string[] {
  return ANSWERS.map((a, i) => (wrong.includes(i) ? 'no idea' : a));
}

describe('answers are case neutral', () => {
  it('ignores capitals, extra spaces and accent encoding', () => {
    expect(normalizeAnswer('  Ford   F-150 ')).toBe('ford f-150');
    expect(normalizeAnswer('ELM STREET')).toBe(normalizeAnswer('elm street'));
    expect(normalizeAnswer('José')).toBe(normalizeAnswer('José'));
  });

  it('there are 45 different sets of 8 out of 10', () => {
    const sets = combinations(QUESTION_COUNT, ANSWERS_NEEDED);
    expect(sets).toHaveLength(45);
    expect(new Set(sets.map((s) => s.join())).size).toBe(45);
    expect(sets.every((s) => s.length === 8 && s.every((v, i) => i === 0 || v > s[i - 1]))).toBe(true);
  });
});

describe('opening with the recovery answers', () => {
  it('all 10 right opens both Everyday and Important', async () => {
    const file = await vaultWithQuestions();
    const { keys } = await unlockWithAnswers(file, ANSWERS);
    expect(await readSection(file, 'everyday', keys.everyday)).toEqual(EVERYDAY);
    expect(await readSection(file, 'important', keys.important)).toEqual(IMPORTANT);
  });

  it('typed in different capitals and spacing still works', async () => {
    const file = await vaultWithQuestions();
    const shouty = ANSWERS.map((a) => `  ${a.toUpperCase()} `);
    await expect(unlockWithAnswers(file, shouty)).resolves.toBeDefined();
  });

  it('any 8 right is enough, whichever 2 are wrong', async () => {
    const file = await vaultWithQuestions();
    for (const wrong of [[0, 1], [8, 9], [3, 7], [0, 9]]) {
      const { keys } = await unlockWithAnswers(file, withWrong(...wrong));
      expect(await readSection(file, 'everyday', keys.everyday)).toEqual(EVERYDAY);
    }
  });

  it('9 right works, and 2 left blank works', async () => {
    const file = await vaultWithQuestions();
    await expect(unlockWithAnswers(file, withWrong(4))).resolves.toBeDefined();
    const blanks = ANSWERS.map((a, i) => (i === 2 || i === 5 ? '' : a));
    await expect(unlockWithAnswers(file, blanks)).resolves.toBeDefined();
  });

  it('only 7 right fails cleanly, with no answers in the message', async () => {
    const file = await vaultWithQuestions();
    const err = await unlockWithAnswers(file, withWrong(0, 4, 9)).catch((e) => e);
    expect(err).toBeInstanceOf(WrongAnswersError);
    for (const a of ANSWERS) expect(String(err.message)).not.toContain(a);
  });

  it('all wrong fails', async () => {
    const file = await vaultWithQuestions();
    await expect(unlockWithAnswers(file, ANSWERS.map(() => 'wrong'))).rejects.toBeInstanceOf(WrongAnswersError);
  });

  it('reports progress through the 45 sets', async () => {
    const file = await vaultWithQuestions();
    const seen: number[] = [];
    await expect(unlockWithAnswers(file, ANSWERS.map(() => 'x'), (d) => seen.push(d))).rejects.toThrow();
    expect(seen.at(-1)).toBe(45);
  });

  it('a vault with no questions set up says so', async () => {
    const { file } = await createVault(MASTER, { everyday: [], important: [] }, TEST_ONLY_KDF, TEST_LIMITS);
    await expect(unlockWithAnswers(file, ANSWERS)).rejects.toBeInstanceOf(VaultFormatError);
  });

  it('the master password still works after questions are set up', async () => {
    const file = await vaultWithQuestions();
    const keys = await unlock(file, MASTER);
    expect(await readSection(file, 'important', keys.important!)).toEqual(IMPORTANT);
  });
});

describe('setting up the questions', () => {
  it('needs the right master password', async () => {
    const { file } = await createVault(MASTER, { everyday: [], important: [] }, TEST_ONLY_KDF, TEST_LIMITS);
    await expect(setRecoveryQuestions(file, 'wrong', QUESTIONS, ANSWERS, OPTS)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('refuses blank answers, blank or repeated questions, or the wrong number', async () => {
    const { file } = await createVault(MASTER, { everyday: [], important: [] }, TEST_ONLY_KDF, TEST_LIMITS);
    const blankAnswer = ANSWERS.map((a, i) => (i === 3 ? '   ' : a));
    await expect(setRecoveryQuestions(file, MASTER, QUESTIONS, blankAnswer, OPTS)).rejects.toThrow(/answer every/);
    const blankQ = QUESTIONS.map((q, i) => (i === 3 ? ' ' : q));
    await expect(setRecoveryQuestions(file, MASTER, blankQ, ANSWERS, OPTS)).rejects.toThrow();
    const repeated = QUESTIONS.map((q, i) => (i === 3 ? QUESTIONS[0].toUpperCase() : q));
    await expect(setRecoveryQuestions(file, MASTER, repeated, ANSWERS, OPTS)).rejects.toThrow(/same/);
    await expect(setRecoveryQuestions(file, MASTER, QUESTIONS.slice(1), ANSWERS.slice(1), OPTS)).rejects.toThrow();
  });

  it('never writes the answers or entries into the saved file; the questions are readable', async () => {
    const file = await vaultWithQuestions();
    const text = serializeVault(file);
    for (const a of ANSWERS) {
      expect(text).not.toContain(a);
      expect(text).not.toContain(normalizeAnswer(a));
    }
    expect(text).not.toContain('Fake-Bank-Pass-999');
    expect(text).not.toContain(MASTER);
    expect(file.recovery?.questions).toEqual(QUESTIONS);
  });

  it('moves the lock version forward so other devices pick it up', async () => {
    const { file } = await createVault(MASTER, { everyday: [], important: [] }, TEST_ONLY_KDF, TEST_LIMITS);
    const withQ = await setRecoveryQuestions(file, MASTER, QUESTIONS, ANSWERS, OPTS);
    expect(withQ.lockVersion).toBe(file.lockVersion + 1);
    expect(withQ.sections).toBe(file.sections);
    await expect(unlock(withQ, MASTER)).resolves.toBeDefined();
  });

  it('replacing the questions makes the old answers stop working', async () => {
    const file = await vaultWithQuestions();
    const newAnswers = ANSWERS.map((a) => `${a} 2`);
    const replaced = await setRecoveryQuestions(file, MASTER, QUESTIONS, newAnswers, OPTS);
    await expect(unlockWithAnswers(replaced, ANSWERS)).rejects.toBeInstanceOf(WrongAnswersError);
    await expect(unlockWithAnswers(replaced, newAnswers)).resolves.toBeDefined();
  });

  it('can be removed with the master password', async () => {
    const file = await vaultWithQuestions();
    await expect(removeRecoveryQuestions(file, 'wrong', { limits: TEST_LIMITS })).rejects.toBeInstanceOf(WrongPasswordError);
    const removed = roundTrip(await removeRecoveryQuestions(file, MASTER, { limits: TEST_LIMITS }));
    await expect(unlock(removed, MASTER)).resolves.toBeDefined();
    expect(removed.recovery).toBeNull();
    await expect(unlockWithAnswers(removed, ANSWERS)).rejects.toBeInstanceOf(VaultFormatError);
  });
});

describe('changing one question without retyping the rest', () => {
  const NEW_Q = 'What was the name of your first fishing boat?';
  const keepAllBut = (i: number, answer: string | null) => ANSWERS.map((_, j) => (j === i ? answer : null));

  it('keeps the other answers: only the changed question needs typing', async () => {
    const file = await vaultWithQuestions();
    expect(canKeepAnswers(file)).toBe(true);
    const qs = QUESTIONS.map((q, i) => (i === 4 ? NEW_Q : q));
    const changed = roundTrip(await setRecoveryQuestions(file, MASTER, qs, keepAllBut(4, 'Lazy Susan'), OPTS));
    const newAnswers = ANSWERS.map((a, i) => (i === 4 ? 'Lazy Susan' : a));
    await expect(unlockWithAnswers(changed, newAnswers)).resolves.toBeDefined();
    // The old answer to question 5 no longer counts: with two others wrong, it fails.
    const oldFifth = ANSWERS.map((a, i) => (i === 0 || i === 1 ? 'no idea' : a));
    await expect(unlockWithAnswers(changed, oldFifth)).rejects.toBeInstanceOf(WrongAnswersError);
    expect(changed.recovery?.questions[4]).toBe(NEW_Q);
  });

  it('a changed question with no new answer is refused', async () => {
    const file = await vaultWithQuestions();
    const qs = QUESTIONS.map((q, i) => (i === 2 ? NEW_Q : q));
    await expect(setRecoveryQuestions(file, MASTER, qs, keepAllBut(2, null), OPTS)).rejects.toThrow(/question 3/);
    await expect(setRecoveryQuestions(file, MASTER, qs, keepAllBut(2, '  '), OPTS)).rejects.toThrow(/question 3/);
  });

  it('can change just an answer, keeping the question', async () => {
    const file = await vaultWithQuestions();
    const changed = await setRecoveryQuestions(file, MASTER, QUESTIONS, keepAllBut(0, 'Rufus'), OPTS);
    await expect(unlockWithAnswers(changed, ANSWERS.map((a, i) => (i === 0 ? 'rufus' : a)))).resolves.toBeDefined();
  });

  it('still needs the master password to read the saved answers', async () => {
    const file = await vaultWithQuestions();
    await expect(setRecoveryQuestions(file, 'wrong', QUESTIONS, keepAllBut(0, 'Rufus'), OPTS)).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('keeps working after the master password changes', async () => {
    const file = await vaultWithQuestions();
    const NEW_PW = 'Barn-Pickup-Maple-Fence-42';
    const moved = roundTrip((await changeMasterPassword(file, MASTER, NEW_PW, TEST_ONLY_KDF, TEST_LIMITS)).file);
    const changed = await setRecoveryQuestions(moved, NEW_PW, QUESTIONS, keepAllBut(9, 'Clear Lake'), OPTS);
    await expect(unlockWithAnswers(changed, ANSWERS.map((a, i) => (i === 9 ? 'Clear Lake' : a)))).resolves.toBeDefined();
  });

  it('older vaults without saved answers still need all ten', async () => {
    const file = await vaultWithQuestions();
    const older: VaultFile = { ...file, recovery: { ...file.recovery!, answers: undefined } };
    const reread = roundTrip(older);
    expect(canKeepAnswers(reread)).toBe(false);
    await expect(setRecoveryQuestions(reread, MASTER, QUESTIONS, keepAllBut(0, 'Rufus'), OPTS)).rejects.toThrow(/answer every/);
    const fresh = await setRecoveryQuestions(reread, MASTER, QUESTIONS, ANSWERS, OPTS);
    expect(canKeepAnswers(fresh)).toBe(true);
  });

  it('tampered saved answers are caught, not used', async () => {
    const file = await vaultWithQuestions();
    const data = file.recovery!.answers!.data.slice();
    data[0] ^= 1;
    const bad: VaultFile = { ...file, recovery: { ...file.recovery!, answers: { ...file.recovery!.answers!, data } } };
    await expect(setRecoveryQuestions(bad, MASTER, QUESTIONS, keepAllBut(0, 'Rufus'), OPTS)).rejects.toBeInstanceOf(TamperedVaultError);
    // Saved answers from another vault don't fit either.
    const other = await vaultWithQuestions();
    const swapped: VaultFile = { ...file, recovery: { ...file.recovery!, answers: other.recovery!.answers } };
    await expect(setRecoveryQuestions(swapped, MASTER, QUESTIONS, keepAllBut(0, 'Rufus'), OPTS)).rejects.toBeInstanceOf(TamperedVaultError);
  });
});

describe('tampering with the recovery questions is caught', () => {
  it('an edited question makes the answers fail (so a swapped question can’t trick him)', async () => {
    const file = await vaultWithQuestions();
    const questions = [...file.recovery!.questions];
    questions[0] = 'What is your bank PIN?';
    const edited: VaultFile = { ...file, recovery: { ...file.recovery!, questions } };
    await expect(unlockWithAnswers(edited, ANSWERS)).rejects.toBeInstanceOf(WrongAnswersError);
  });

  it('swapped sealed pieces fail', async () => {
    const file = await vaultWithQuestions();
    const combos = [...file.recovery!.combos.slice(1), file.recovery!.combos[0]];
    const edited: VaultFile = { ...file, recovery: { ...file.recovery!, combos } };
    await expect(unlockWithAnswers(edited, ANSWERS)).rejects.toBeInstanceOf(WrongAnswersError);
  });

  it('damaged sealed tier keys are reported as a damaged vault', async () => {
    const file = await vaultWithQuestions();
    const r = file.recovery!;
    const edited: VaultFile = { ...file, recovery: { ...r, keys: { everyday: r.keys.important, important: r.keys.everyday } } };
    await expect(unlockWithAnswers(edited, ANSWERS)).rejects.toBeInstanceOf(TamperedVaultError);
  });

  it('recovery pieces from another vault don’t fit', async () => {
    const a = await vaultWithQuestions();
    const b = await vaultWithQuestions();
    const mixed: VaultFile = { ...a, recovery: b.recovery };
    await expect(unlockWithAnswers(mixed, ANSWERS)).rejects.toBeInstanceOf(WrongAnswersError);
  });

  it('a file with the wrong number of questions or pieces is refused', () => {
    return vaultWithQuestions().then((file) => {
      const json = JSON.parse(serializeVault(file));
      const fewer = structuredClone(json);
      fewer.recovery.questions.pop();
      expect(() => parseVault(JSON.stringify(fewer), TEST_LIMITS)).toThrow(VaultFormatError);
      const lessNeeded = structuredClone(json);
      lessNeeded.recovery.need = 2;
      expect(() => parseVault(JSON.stringify(lessNeeded), TEST_LIMITS)).toThrow(VaultFormatError);
      const missingPiece = structuredClone(json);
      missingPiece.recovery.combos.pop();
      expect(() => parseVault(JSON.stringify(missingPiece), TEST_LIMITS)).toThrow(VaultFormatError);
    });
  });
});

describe('changing the master password', () => {
  it('the new one works, the old one stops working, entries untouched', async () => {
    const { file } = await createVault(MASTER, { everyday: EVERYDAY, important: IMPORTANT }, TEST_ONLY_KDF, TEST_LIMITS);
    const NEW = 'Barn-Pickup-Maple-Harbor-42';
    const changed = roundTrip((await changeMasterPassword(file, MASTER, NEW, TEST_ONLY_KDF, TEST_LIMITS)).file);
    await expect(unlock(changed, MASTER)).rejects.toBeInstanceOf(WrongPasswordError);
    const keys = await unlock(changed, NEW);
    expect(await readSection(changed, 'important', keys.important!)).toEqual(IMPORTANT);
    expect(changed.lockVersion).toBe(file.lockVersion + 1);
    expect(changed.vaultId).toEqual(file.vaultId);
  });

  it('needs the current password', async () => {
    const { file } = await createVault(MASTER, { everyday: [], important: [] }, TEST_ONLY_KDF, TEST_LIMITS);
    await expect(changeMasterPassword(file, 'wrong', 'Another-Fake-Pass-77', TEST_ONLY_KDF, TEST_LIMITS)).rejects.toBeInstanceOf(
      WrongPasswordError,
    );
  });

  it('recovery questions keep working after a password change', async () => {
    const file = await vaultWithQuestions();
    const changed = roundTrip((await changeMasterPassword(file, MASTER, 'Barn-Pickup-Maple-Harbor-42', TEST_ONLY_KDF, TEST_LIMITS)).file);
    const { keys } = await unlockWithAnswers(changed, withWrong(1, 2));
    expect(await readSection(changed, 'everyday', keys.everyday)).toEqual(EVERYDAY);
  });

  it('after getting in with the answers, a new master password can be set without the old one', async () => {
    const file = await vaultWithQuestions();
    const { forRelock } = await unlockWithAnswers(file, ANSWERS);
    const NEW = 'Barn-Pickup-Maple-Harbor-42';
    const result = await relockWithPassword(file, forRelock, NEW, TEST_ONLY_KDF, TEST_LIMITS);
    const saved = roundTrip(result.file);
    const keys = await unlock(saved, NEW);
    expect(await readSection(saved, 'important', keys.important!)).toEqual(IMPORTANT);
    expect(result.keys.important.extractable).toBe(false);
  });

  it('the keys handed back for normal use can never be read out', async () => {
    const file = await vaultWithQuestions();
    const { keys } = await unlockWithAnswers(file, ANSWERS);
    expect(keys.everyday.extractable).toBe(false);
    expect(keys.important.extractable).toBe(false);
  });
});
