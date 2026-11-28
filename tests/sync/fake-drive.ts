import type { DriveApi, DriveFileMeta } from '../../src/sync/drive';
import { BACKUP_PREFIX, VAULT_FILE_NAME } from '../../src/sync/drive';

interface FakeFile extends DriveFileMeta {
  content: string;
  kind: 'vault' | 'backup' | 'attachment';
  attId?: string;
}

/** An in-memory Google Drive for tests. */
export class FakeDrive implements DriveApi {
  files = new Map<string, FakeFile>();
  private n = 0;
  calls: string[] = [];
  /** Runs once just before the next upload; lets a test simulate another device writing mid-sync. */
  beforeNextUpdate: (() => void) | null = null;
  offline = false;

  private check(name: string) {
    this.calls.push(name);
    if (this.offline) throw new TypeError('Failed to fetch');
  }
  private rev() {
    return `r${++this.n}`;
  }
  private meta(f: FakeFile): DriveFileMeta {
    return { id: f.id, name: f.name, headRevisionId: f.headRevisionId };
  }
  vault(): FakeFile | undefined {
    return [...this.files.values()].find((f) => f.kind === 'vault');
  }
  /** Simulate another device uploading. */
  overwrite(content: string) {
    const v = this.vault()!;
    v.content = content;
    v.headRevisionId = this.rev();
  }

  async findVault() {
    this.check('findVault');
    const v = this.vault();
    return v ? this.meta(v) : null;
  }
  async getMeta(id: string) {
    this.check('getMeta');
    const f = this.files.get(id);
    return f ? this.meta(f) : null;
  }
  async download(id: string) {
    this.check('download');
    return this.files.get(id)!.content;
  }
  async createVault(text: string) {
    this.check('createVault');
    const f: FakeFile = { id: `f${++this.n}`, name: VAULT_FILE_NAME, headRevisionId: this.rev(), content: text, kind: 'vault' };
    this.files.set(f.id, f);
    return this.meta(f);
  }
  async updateVault(id: string, text: string) {
    this.check('updateVault');
    if (this.beforeNextUpdate) {
      const hook = this.beforeNextUpdate;
      this.beforeNextUpdate = null;
      hook();
    }
    const f = this.files.get(id)!;
    f.content = text;
    f.headRevisionId = this.rev();
    return this.meta(f);
  }
  async listBackups() {
    this.check('listBackups');
    return [...this.files.values()].filter((f) => f.kind === 'backup').map((f) => this.meta(f));
  }
  async copyAsBackup(id: string, name: string) {
    this.check('copyAsBackup');
    const src = this.files.get(id)!;
    const f: FakeFile = { id: `f${++this.n}`, name, headRevisionId: this.rev(), content: src.content, kind: 'backup' };
    this.files.set(f.id, f);
    return this.meta(f);
  }
  async deleteFile(id: string) {
    this.check('deleteFile');
    this.files.delete(id);
  }
  async listAttachments() {
    this.check('listAttachments');
    return [...this.files.values()].filter((f) => f.kind === 'attachment').map((f) => ({ id: f.id, attId: f.attId! }));
  }
  async createAttachment(attId: string, text: string) {
    this.check('createAttachment');
    const f: FakeFile = { id: `f${++this.n}`, name: 'Vault document (locked).pwdoc', headRevisionId: this.rev(), content: text, kind: 'attachment', attId };
    this.files.set(f.id, f);
    return { id: f.id };
  }
  attachmentFiles() {
    return [...this.files.values()].filter((f) => f.kind === 'attachment');
  }
  backupNames() {
    return [...this.files.values()].filter((f) => f.kind === 'backup').map((f) => f.name).sort();
  }
}

export { BACKUP_PREFIX };
