// Talking to Google Drive. Only locked text ever passes through here: the vault,
// and documents kept with items (each locked with its own key).
//
// Scope is drive.file: the app can only see files it created itself.

export interface DriveFileMeta {
  id: string;
  name: string;
  headRevisionId: string;
}

export interface DriveApi {
  /** The main vault file, or null if there isn't one yet. */
  findVault(): Promise<DriveFileMeta | null>;
  /** Latest info for a file, or null if it's gone (deleted or trashed). */
  getMeta(id: string): Promise<DriveFileMeta | null>;
  download(id: string): Promise<string>;
  createVault(text: string): Promise<DriveFileMeta>;
  updateVault(id: string, text: string): Promise<DriveFileMeta>;
  listBackups(): Promise<DriveFileMeta[]>;
  copyAsBackup(id: string, name: string): Promise<DriveFileMeta>;
  deleteFile(id: string): Promise<void>;
  /** Every locked document file, with the document id it belongs to. */
  listAttachments(): Promise<Array<{ id: string; attId: string }>>;
  createAttachment(attId: string, text: string): Promise<{ id: string }>;
}

export const VAULT_FILE_NAME = 'Vault (locked).pwvault';
export const BACKUP_PREFIX = 'Vault backup ';
const MIME = 'application/octet-stream';
const KIND_VAULT = 'vault';
const KIND_BACKUP = 'backup';
const KIND_ATTACHMENT = 'attachment';
/** Drive only ever sees this name: the real file name stays inside the locked vault. */
export const ATTACHMENT_FILE_NAME = 'Vault document (locked).pwdoc';

export class DriveAuthError extends Error {
  constructor() {
    super('Google Drive needs you to sign in again.');
    this.name = 'DriveAuthError';
  }
}

export class DriveError extends Error {
  constructor(public readonly status: number) {
    super(`Google Drive didn’t respond as expected (error ${status}).`);
    this.name = 'DriveError';
  }
}

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FIELDS = 'id,name,headRevisionId';

type Fetch = typeof fetch;

export class GoogleDrive implements DriveApi {
  constructor(
    private readonly getToken: () => Promise<string>,
    private readonly fetchImpl: Fetch = (...args) => fetch(...args),
  ) {}

  private async call(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.getToken();
    const res = await this.fetchImpl(url, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    if (res.status === 401) throw new DriveAuthError();
    if (res.status === 403) {
      // 403 can mean "too many requests" rather than "signed out".
      const reason = await res
        .clone()
        .json()
        .then((b: { error?: { errors?: { reason?: string }[] } }) => b.error?.errors?.[0]?.reason ?? '')
        .catch(() => '');
      if (/rateLimit/i.test(reason)) throw new DriveError(403);
      throw new DriveAuthError();
    }
    if (!res.ok && res.status !== 404) throw new DriveError(res.status);
    return res;
  }

  private async list(kind: string): Promise<DriveFileMeta[]> {
    const q = `appProperties has { key='kind' and value='${kind}' } and trashed = false`;
    const url = `${API}/files?spaces=drive&pageSize=100&orderBy=name%20desc&fields=files(${FIELDS})&q=${encodeURIComponent(q)}`;
    const res = await this.call(url);
    if (res.status === 404) return [];
    const body = (await res.json()) as { files?: DriveFileMeta[] };
    return body.files ?? [];
  }

  async findVault(): Promise<DriveFileMeta | null> {
    const files = await this.list(KIND_VAULT);
    return files[0] ?? null;
  }

  async getMeta(id: string): Promise<DriveFileMeta | null> {
    const res = await this.call(`${API}/files/${encodeURIComponent(id)}?fields=${FIELDS},trashed`);
    if (res.status === 404) return null;
    const body = (await res.json()) as DriveFileMeta & { trashed?: boolean };
    return body.trashed ? null : { id: body.id, name: body.name, headRevisionId: body.headRevisionId };
  }

  async download(id: string): Promise<string> {
    const res = await this.call(`${API}/files/${encodeURIComponent(id)}?alt=media`);
    if (res.status === 404) throw new DriveError(404);
    return res.text();
  }

  async createVault(text: string): Promise<DriveFileMeta> {
    return this.createFile({ name: VAULT_FILE_NAME, mimeType: MIME, appProperties: { kind: KIND_VAULT } }, text);
  }

  async listAttachments(): Promise<Array<{ id: string; attId: string }>> {
    const out: Array<{ id: string; attId: string }> = [];
    let pageToken = '';
    do {
      const q = `appProperties has { key='kind' and value='${KIND_ATTACHMENT}' } and trashed = false`;
      const url =
        `${API}/files?spaces=drive&pageSize=1000&fields=nextPageToken,files(id,appProperties)&q=${encodeURIComponent(q)}` +
        (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
      const res = await this.call(url);
      if (res.status === 404) break;
      const body = (await res.json()) as { nextPageToken?: string; files?: Array<{ id: string; appProperties?: Record<string, string> }> };
      for (const f of body.files ?? []) {
        const attId = f.appProperties?.att;
        if (attId) out.push({ id: f.id, attId });
      }
      pageToken = body.nextPageToken ?? '';
    } while (pageToken);
    return out;
  }

  async createAttachment(attId: string, text: string): Promise<{ id: string }> {
    const meta = await this.createFile(
      { name: ATTACHMENT_FILE_NAME, mimeType: MIME, appProperties: { kind: KIND_ATTACHMENT, att: attId } },
      text,
    );
    return { id: meta.id };
  }

  private async createFile(metadata: object, text: string): Promise<DriveFileMeta> {
    const boundary = `vault${crypto.randomUUID().replace(/-/g, '')}`;
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: ${MIME}\r\n\r\n${text}\r\n--${boundary}--`;
    const res = await this.call(`${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
    return (await res.json()) as DriveFileMeta;
  }

  async updateVault(id: string, text: string): Promise<DriveFileMeta> {
    const res = await this.call(`${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, {
      method: 'PATCH',
      headers: { 'Content-Type': MIME },
      body: text,
    });
    if (res.status === 404) throw new DriveError(404);
    return (await res.json()) as DriveFileMeta;
  }

  listBackups(): Promise<DriveFileMeta[]> {
    return this.list(KIND_BACKUP);
  }

  async copyAsBackup(id: string, name: string): Promise<DriveFileMeta> {
    const res = await this.call(`${API}/files/${encodeURIComponent(id)}/copy?fields=${FIELDS}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, appProperties: { kind: KIND_BACKUP } }),
    });
    if (res.status === 404) throw new DriveError(404);
    return (await res.json()) as DriveFileMeta;
  }

  async deleteFile(id: string): Promise<void> {
    await this.call(`${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
}
