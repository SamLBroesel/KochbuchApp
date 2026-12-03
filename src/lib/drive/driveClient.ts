import { filesInFolderQuery, folderQuery } from './driveQuery';
import type { StoredToken } from './storedToken';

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

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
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
  /** Called when a token is issued or turns out to be invalid (null), so it can be stored. */
  onTokenChange: ((token: StoredToken | null) => void) | null = null;

  constructor(private readonly clientId: string) {
    if (!clientId) throw new Error('Keine Google-Client-ID konfiguriert (VITE_GOOGLE_CLIENT_ID).');
  }

  /** Uses a token kept from an earlier sign-in; no popup needed while it is valid. */
  restoreToken(token: StoredToken): void {
    this.accessToken = token.accessToken;
    this.expiresAt = token.expiresAt;
  }

  get isSignedIn(): boolean {
    return this.accessToken !== null && Date.now() < this.expiresAt;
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
    this.onTokenChange?.({ accessToken: this.accessToken, expiresAt: this.expiresAt });
  }

  async findFolder(name: string, parentId?: string): Promise<DriveFile | null> {
    const files = await this.search(folderQuery(name, parentId));
    return files[0] ?? null;
  }

  listFiles(folderId: string): Promise<DriveFile[]> {
    return this.search(filesInFolderQuery(folderId));
  }

  async readText(fileId: string): Promise<string> {
    const response = await this.request(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
    return response.text();
  }

  private async search(query: string): Promise<DriveFile[]> {
    const params = new URLSearchParams({
      q: query,
      fields: 'files(id,name,modifiedTime)',
      orderBy: 'name',
      pageSize: '1000',
      spaces: 'drive',
    });
    const response = await this.request(`${DRIVE_API}/files?${params.toString()}`);
    const body = (await response.json()) as { files?: DriveFile[] };
    return body.files ?? [];
  }

  private async request(url: string): Promise<Response> {
    if (!this.isSignedIn) throw new Error('Nicht bei Google angemeldet.');
    const response = await fetch(url, { headers: { Authorization: `Bearer ${this.accessToken}` } });
    if (response.status === 401) {
      // Revoked or expired early: forget it, the next sync signs in again.
      this.accessToken = null;
      this.expiresAt = 0;
      this.onTokenChange?.(null);
      throw new Error('Die Google-Anmeldung ist abgelaufen. Bitte neu abgleichen.');
    }
    if (!response.ok) {
      throw new Error(`Drive-Anfrage fehlgeschlagen (HTTP ${response.status}).`);
    }
    return response;
  }
}
