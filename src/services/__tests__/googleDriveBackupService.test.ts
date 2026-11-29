import { describe, expect, it, vi } from 'vitest';
import {
  deleteDriveBackupFile,
  downloadDriveBackupContent,
  DRIVE_BACKUP_APP_TAG,
  DRIVE_BACKUP_FILE_NAME,
  DriveAuthExpiredError,
  findLifeedyDriveBackup,
  mapGoogleAuthError,
  MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX,
  parseMobileGoogleAuthCallbackUrl,
  uploadEncryptedBackupToDrive,
} from '../googleDriveBackupService';

describe('googleDriveBackupService', () => {
  it('mapeia erros comuns do Firebase Auth para mensagens claras em português', () => {
    expect(mapGoogleAuthError({ code: 'auth/popup-closed-by-user' })).toContain('Login cancelado');
    expect(mapGoogleAuthError({ code: 'auth/popup-blocked' })).toContain('pop-ups');
    expect(mapGoogleAuthError({ code: 'auth/network-request-failed' })).toContain('internet');
    expect(mapGoogleAuthError({ code: 'auth/unauthorized-domain' })).toContain('domínio');
    expect(mapGoogleAuthError({ code: 'auth/bad-request' })).toContain('Authorized domains');
    expect(mapGoogleAuthError(new Error('The requested action is invalid.'))).toContain(
      'não está autorizado'
    );
    expect(mapGoogleAuthError({ code: 'auth/operation-not-allowed' })).toContain('Firebase Authentication');
    expect(mapGoogleAuthError(new Error('Falha personalizada'))).toBe('Falha personalizada');
  });

  it('valida e extrai perfil e access_token do deep link de retorno OAuth no Android', () => {
    const validHash = new URLSearchParams({
      nonce: 'abc123def456',
      access_token: 'ya29.token-teste',
      uid: 'google-uid-1',
      name: 'Maria Silva',
      email: 'maria@example.com',
      photo: 'https://example.com/avatar.png',
    }).toString();

    expect(
      parseMobileGoogleAuthCallbackUrl(
        `${MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX}#${validHash}`,
        'abc123def456'
      )
    ).toEqual({
      ok: true,
      accessToken: 'ya29.token-teste',
      profile: {
        uid: 'google-uid-1',
        displayName: 'Maria Silva',
        email: 'maria@example.com',
        photoURL: 'https://example.com/avatar.png',
      },
    });

    expect(
      parseMobileGoogleAuthCallbackUrl(
        `${MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX}#${validHash}`,
        'nonce-diferente'
      )
    ).toEqual({
      ok: false,
      error: 'Retorno de autenticação Google inválido ou expirado. Tente novamente.',
    });

    expect(
      parseMobileGoogleAuthCallbackUrl(
        `${MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX}#nonce=abc123def456&error=Acesso+negado`,
        'abc123def456'
      )
    ).toEqual({
      ok: false,
      error: 'Acesso negado',
    });

    expect(
      parseMobileGoogleAuthCallbackUrl(
        `${MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX}#nonce=abc123def456&uid=u1`,
        'abc123def456'
      )
    ).toEqual({
      ok: false,
      error: 'O Google não retornou a autorização de acesso ao Google Drive.',
    });

    expect(parseMobileGoogleAuthCallbackUrl('https://outro-app.com/callback', 'abc123def456')).toBeNull();
  });

  it('consulta e encontra o arquivo Lifeedy_Backup.lifeedy no Google Drive', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      expect(url).toContain('https://www.googleapis.com/drive/v3/files?');
      expect(url).toContain(encodeURIComponent(DRIVE_BACKUP_APP_TAG));
      expect(init?.method).toBe('GET');
      expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer tok-123');

      return new Response(
        JSON.stringify({
          files: [
            {
              id: 'file-abc',
              name: DRIVE_BACKUP_FILE_NAME,
              modifiedTime: '2026-11-29T10:00:00.000Z',
              size: '4096',
            },
          ],
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const found = await findLifeedyDriveBackup('tok-123', mockFetch);
    expect(found).toEqual({
      id: 'file-abc',
      name: DRIVE_BACKUP_FILE_NAME,
      modifiedTime: '2026-11-29T10:00:00.000Z',
      size: 4096,
    });
  });

  it('lança DriveAuthExpiredError quando a API do Drive retorna 401 ou token vazio', async () => {
    await expect(findLifeedyDriveBackup('')).rejects.toBeInstanceOf(DriveAuthExpiredError);

    const mock401 = vi.fn(async () => new Response('{}', { status: 401 })) as unknown as typeof fetch;
    await expect(findLifeedyDriveBackup('expired', mock401)).rejects.toBeInstanceOf(
      DriveAuthExpiredError
    );
  });

  it('cria novo backup via POST multipart e atualiza backup existente via PATCH', async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method,
        body: typeof init?.body === 'string' ? init.body : undefined,
      });

      return new Response(
        JSON.stringify({
          id: init?.method === 'PATCH' ? 'existing-1' : 'new-1',
          name: DRIVE_BACKUP_FILE_NAME,
          modifiedTime: '2026-11-29T11:00:00.000Z',
          size: '2048',
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const created = await uploadEncryptedBackupToDrive({
      accessToken: 'tok-123',
      encryptedContent: '{"format":"lifeedy-encrypted-v1"}',
      fetchFn: mockFetch,
    });
    expect(created.id).toBe('new-1');
    expect(calls[0].method).toBe('POST');
    expect(calls[0].body).toContain('lifeedy-encrypted-backup');
    expect(calls[0].body).toContain('{"format":"lifeedy-encrypted-v1"}');

    const updated = await uploadEncryptedBackupToDrive({
      accessToken: 'tok-123',
      encryptedContent: '{"format":"lifeedy-encrypted-v1","v":2}',
      existingFileId: 'existing-1',
      fetchFn: mockFetch,
    });
    expect(updated.id).toBe('existing-1');
    expect(calls[1].method).toBe('PATCH');
    expect(calls[1].url).toContain('/files/existing-1?uploadType=multipart');
  });

  it('faz fallback para POST quando PATCH recebe HTTP 404 (arquivo apagado no Drive)', async () => {
    const methods: string[] = [];
    const mockFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      methods.push(init?.method || '');
      if (init?.method === 'PATCH') {
        return new Response(JSON.stringify({ error: { message: 'File not found' } }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          id: 'recreated-1',
          name: DRIVE_BACKUP_FILE_NAME,
          modifiedTime: '2026-11-29T12:00:00.000Z',
          size: '1024',
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const result = await uploadEncryptedBackupToDrive({
      accessToken: 'tok-123',
      encryptedContent: '{"encrypted":true}',
      existingFileId: 'stale-id',
      fetchFn: mockFetch,
    });

    expect(methods).toEqual(['PATCH', 'POST']);
    expect(result.id).toBe('recreated-1');
  });

  it('baixa e remove o arquivo cifrado no Google Drive corretamente', async () => {
    const mockDownload = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain('/files/file-abc?alt=media');
      return new Response('{"encrypted":"payload"}', { status: 200 });
    }) as unknown as typeof fetch;

    const text = await downloadDriveBackupContent({
      accessToken: 'tok-123',
      fileId: 'file-abc',
      fetchFn: mockDownload,
    });
    expect(text).toBe('{"encrypted":"payload"}');

    const mockDelete = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe('DELETE');
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;

    await expect(
      deleteDriveBackupFile({
        accessToken: 'tok-123',
        fileId: 'file-abc',
        fetchFn: mockDelete,
      })
    ).resolves.toBeUndefined();
  });
});
