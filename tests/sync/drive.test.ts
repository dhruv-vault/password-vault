import { describe, expect, it } from 'vitest';
import { DriveAuthError, DriveError, GoogleDrive } from '../../src/sync/drive';

function mockFetch(responses: Array<{ status?: number; json?: unknown; text?: string }>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses.shift() ?? { status: 200, json: {} };
    const status = r.status ?? 200;
    return new Response(r.text ?? JSON.stringify(r.json ?? {}), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('Google Drive client', () => {
  it('sends the pass in a header, never in the web address', async () => {
    const { fn, calls } = mockFetch([{ json: { files: [] } }]);
    await new GoogleDrive(async () => 'tok123', fn).findVault();
    expect(calls[0].url).not.toContain('tok123');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer tok123');
    expect(calls[0].url).toMatch(/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\?/);
    expect(decodeURIComponent(calls[0].url)).toContain("appProperties has { key='kind' and value='vault' }");
  });

  it('creates the vault file with a multipart upload tagged as ours', async () => {
    const { fn, calls } = mockFetch([{ json: { id: 'f1', name: 'x', headRevisionId: 'r1' } }]);
    const meta = await new GoogleDrive(async () => 't', fn).createVault('{"locked":true}');
    expect(meta.id).toBe('f1');
    expect(calls[0].url).toContain('/upload/drive/v3/files?uploadType=multipart');
    expect(calls[0].init.method).toBe('POST');
    const body = String(calls[0].init.body);
    expect(body).toContain('"kind":"vault"');
    expect(body).toContain('{"locked":true}');
  });

  it('updates with a plain upload', async () => {
    const { fn, calls } = mockFetch([{ json: { id: 'f1', name: 'x', headRevisionId: 'r2' } }]);
    await new GoogleDrive(async () => 't', fn).updateVault('f1', 'data');
    expect(calls[0].init.method).toBe('PATCH');
    expect(calls[0].url).toContain('/upload/drive/v3/files/f1?uploadType=media');
  });

  it('treats a missing or trashed file as gone', async () => {
    const { fn } = mockFetch([{ status: 404 }, { json: { id: 'f1', name: 'x', headRevisionId: 'r', trashed: true } }]);
    const d = new GoogleDrive(async () => 't', fn);
    expect(await d.getMeta('f1')).toBeNull();
    expect(await d.getMeta('f1')).toBeNull();
  });

  it('turns 401/403 into "sign in again" and other failures into a plain error', async () => {
    const { fn } = mockFetch([{ status: 401 }, { status: 500 }]);
    const d = new GoogleDrive(async () => 't', fn);
    await expect(d.findVault()).rejects.toBeInstanceOf(DriveAuthError);
    await expect(d.findVault()).rejects.toBeInstanceOf(DriveError);
  });

  it('backups are copies tagged as backups', async () => {
    const { fn, calls } = mockFetch([{ json: { id: 'b1', name: 'n', headRevisionId: 'r' } }]);
    await new GoogleDrive(async () => 't', fn).copyAsBackup('f1', 'Vault backup 2026-11.pwvault');
    expect(calls[0].url).toContain('/files/f1/copy');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ name: 'Vault backup 2026-11.pwvault', appProperties: { kind: 'backup' } });
  });
});
