import {
  FOLDER_MIME_TYPE,
  fileByNameQuery,
  filesInFolderQuery,
  folderQuery,
  multipartUploadBlob,
  multipartUploadBody,
} from './driveQuery';
import { grantsWriteAccess, type StoredToken } from './storedToken';

/**
 * Google Drive access straight from the browser: Google Identity Services issues a short-lived access token,
 * the Drive REST API is called with fetch. No client secret is involved; the client ID is public.
 */

/** Sees only files this app created or that were opened with it. */
export const SCOPE_APP_FILES = 'https://www.googleapis.com/auth/drive.file';
/** Sees all files read-only, including recipes created on the PC. Restricted scope, fine in testing mode. */
export const SCOPE_READ_ALL = 'https://www.googleapis.com/auth/drive.readonly';

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const FILE_FIELDS = 'id,name,modifiedTime';

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  /** Granted scopes, space-separated. */
  scope?: string;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void;
}

interface GoogleIdentity {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (response: TokenResponse) => void;
        error_callback?: (error: { type: string; message?: string }) => void;
      }): TokenClient;
    };
  };
}

let gisLoading: Promise<GoogleIdentity> | null = null;

/** Loads the Google Identity script; call early so the sign-in popup opens within the user gesture. */
export function loadGoogleIdentity(): Promise<GoogleIdentity> {
  gisLoading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const google = (window as unknown as { google?: GoogleIdentity }).google;
      if (google) resolve(google);
      else reject(new Error('Google-Anmeldung konnte nicht geladen werden.'));
    };
    script.onerror = () => {
      gisLoading = null;
      reject(new Error('Google-Anmeldung nicht erreichbar. Besteht eine Internetverbindung?'));
    };
    document.head.append(script);
  });
  return gisLoading;
}

export class DriveClient {
  private accessToken: string | null = null;
  private expiresAt = 0;
  private grantedScope = '';
  /** Called when a token is issued or turns out to be invalid (null), so it can be stored. */
  onTokenChange: ((token: StoredToken | null) => void) | null = null;

  constructor(private readonly clientId: string) {
    if (!clientId) throw new Error('Keine Google-Client-ID konfiguriert (VITE_GOOGLE_CLIENT_ID).');
  }

  /** Uses a token kept from an earlier sign-in; no popup needed while it is valid. */
  restoreToken(token: StoredToken): void {
    this.accessToken = token.accessToken;
    this.expiresAt = token.expiresAt;
    this.grantedScope = token.scope;
  }

  get isSignedIn(): boolean {
    return this.accessToken !== null && Date.now() < this.expiresAt;
  }

  /** Signed in with a scope that allows creating files. */
  get canWrite(): boolean {
    return this.isSignedIn && grantsWriteAccess(this.grantedScope);
  }

  /** Opens the Google consent popup if needed. Must be called from a user gesture. */
  async signIn(scope: string): Promise<void> {
    const google = await loadGoogleIdentity();
    const response = await new Promise<TokenResponse>((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope,
        callback: resolve,
        error_callback: (error) => reject(new Error(`Anmeldung abgebrochen (${error.type}).`)),
      });
      client.requestAccessToken();
    });
    if (!response.access_token) {
      throw new Error(
        `Anmeldung fehlgeschlagen: ${response.error_description ?? response.error ?? 'unbekannt'}`,
      );
    }
    this.accessToken = response.access_token;
    this.expiresAt = Date.now() + (response.expires_in ?? 3600) * 1000;
    this.grantedScope = response.scope ?? scope;
    this.onTokenChange?.({
      accessToken: this.accessToken,
      expiresAt: this.expiresAt,
      scope: this.grantedScope,
    });
  }

  async findFolder(name: string, parentId?: string): Promise<DriveFile | null> {
    const files = await this.search(folderQuery(name, parentId));
    return files[0] ?? null;
  }

  listFiles(folderId: string): Promise<DriveFile[]> {
    return this.search(filesInFolderQuery(folderId));
  }

  async findFile(name: string, folderId: string): Promise<DriveFile | null> {
    const files = await this.search(fileByNameQuery(name, folderId));
    return files[0] ?? null;
  }

  /** Creates a text file in the folder (multipart upload: name and content in one request). */
  async createTextFile(folderId: string, name: string, content: string): Promise<DriveFile> {
    const boundary = `stirwise-${crypto.randomUUID()}`;
    const response = await this.request(
      `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=${FILE_FIELDS}`,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipartUploadBody(
          { name, parents: [folderId], mimeType: 'text/plain' },
          content,
          'text/plain; charset=UTF-8',
          boundary,
        ),
      },
    );
    return (await response.json()) as DriveFile;
  }

  async createFolder(name: string, parentId: string): Promise<DriveFile> {
    const response = await this.request(`${DRIVE_API}/files?fields=${FILE_FIELDS}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, parents: [parentId], mimeType: FOLDER_MIME_TYPE }),
    });
    return (await response.json()) as DriveFile;
  }

  /** Creates a binary file (e.g. a picture) in the folder, name and content in one request. */
  async createBlobFile(folderId: string, name: string, content: Blob): Promise<DriveFile> {
    const boundary = `stirwise-${crypto.randomUUID()}`;
    const response = await this.request(
      `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=${FILE_FIELDS}`,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipartUploadBlob({ name, parents: [folderId], mimeType: content.type }, content, boundary),
      },
    );
    return (await response.json()) as DriveFile;
  }

  /** Replaces the content of an existing binary file; name and folder stay. */
  async updateBlobFile(fileId: string, content: Blob): Promise<DriveFile> {
    const response = await this.request(
      `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=media&fields=${FILE_FIELDS}`,
      { method: 'PATCH', headers: { 'Content-Type': content.type }, body: content },
    );
    return (await response.json()) as DriveFile;
  }

  async readBlob(fileId: string): Promise<Blob> {
    const response = await this.request(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
    return response.blob();
  }

  async getFile(fileId: string): Promise<DriveFile> {
    const response = await this.request(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=${FILE_FIELDS}`,
    );
    return (await response.json()) as DriveFile;
  }

  /** Replaces the content of an existing file; name and folder stay. */
  async updateTextFile(fileId: string, content: string): Promise<DriveFile> {
    const response = await this.request(
      `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=media&fields=${FILE_FIELDS}`,
      { method: 'PATCH', headers: { 'Content-Type': 'text/plain; charset=UTF-8' }, body: content },
    );
    return (await response.json()) as DriveFile;
  }

  /** Changes metadata such as the name, or moves the file to the trash ({ trashed: true }). */
  async updateMetadata(fileId: string, metadata: { name?: string; trashed?: boolean }): Promise<DriveFile> {
    const response = await this.request(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=${FILE_FIELDS}`,
      { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(metadata) },
    );
    return (await response.json()) as DriveFile;
  }

  async readText(fileId: string): Promise<string> {
    const response = await this.request(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
    return response.text();
  }

  private async search(query: string): Promise<DriveFile[]> {
    const params = new URLSearchParams({
      q: query,
      fields: `files(${FILE_FIELDS})`,
      orderBy: 'name',
      pageSize: '1000',
      spaces: 'drive',
    });
    const response = await this.request(`${DRIVE_API}/files?${params.toString()}`);
    const body = (await response.json()) as { files?: DriveFile[] };
    return body.files ?? [];
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    if (!this.isSignedIn) throw new Error('Nicht bei Google angemeldet.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${this.accessToken}`);
    const response = await fetch(url, { ...init, headers });
    if (response.status === 401) {
      // Revoked or expired early: forget it, the next sync signs in again.
      this.accessToken = null;
      this.expiresAt = 0;
      this.grantedScope = '';
      this.onTokenChange?.(null);
      throw new Error('Die Google-Anmeldung ist abgelaufen. Bitte neu abgleichen.');
    }
    if (response.status === 403 && init.method !== undefined && init.method !== 'GET') {
      throw new Error(
        'Google Drive erlaubt das Speichern nicht. Bitte die Anmeldung mit Schreibzugriff bestätigen.',
      );
    }
    if (!response.ok) {
      throw new Error(`Drive-Anfrage fehlgeschlagen (HTTP ${response.status}).`);
    }
    return response;
  }
}
