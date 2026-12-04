import type { RecipeSource, RemoteRecipeFile } from '../recipes/sync';
import { DriveClient, type DriveFile } from './driveClient';
import { parseStoredToken, SCOPE_FULL, serializeToken } from './storedToken';

/**
 * One Drive client for the whole app. Full Drive scope: the narrower drive.file scope cannot see recipes
 * created on the PC (prototype result, see docs/konzept.md), and saving imported recipes needs write access.
 * Read-only tokens from before keep working for syncing until they expire.
 */

const ROOT_FOLDER = 'Kochbuch';
const RECIPE_FOLDER = 'rezepte';
const TOKEN_KEY = 'kochbuch.driveToken';

let client: DriveClient | null = null;

export function isDriveConfigured(): boolean {
  return Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
}

export function driveClient(): DriveClient {
  if (!client) {
    client = new DriveClient(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '');
    const stored = parseStoredToken(readStorage(), Date.now());
    if (stored) client.restoreToken(stored);
    client.onTokenChange = (token) => writeStorage(token ? serializeToken(token) : null);
  }
  return client;
}

/** A sync without popup is possible: a token from an earlier sign-in is still valid. */
export function canSyncSilently(): boolean {
  return isDriveConfigured() && driveClient().isSignedIn;
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStorage(value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(TOKEN_KEY);
    else localStorage.setItem(TOKEN_KEY, value);
  } catch (error) {
    console.warn('Drive token could not be stored', error);
  }
}

/**
 * Signs in if the token is missing, expired or (for writing) read-only.
 * Must run inside a user gesture (opens a popup).
 */
export async function ensureSignedIn(options: { write?: boolean } = {}): Promise<DriveClient> {
  const drive = driveClient();
  if (!drive.isSignedIn || (options.write && !drive.canWrite)) await drive.signIn(SCOPE_FULL);
  return drive;
}

async function findRecipeFolder(drive: DriveClient): Promise<DriveFile> {
  const root = await drive.findFolder(ROOT_FOLDER);
  const recipes = root ? await drive.findFolder(RECIPE_FOLDER, root.id) : null;
  if (!recipes) {
    throw new Error(`Ordner „${ROOT_FOLDER}/${RECIPE_FOLDER}“ in Google Drive nicht gefunden.`);
  }
  return recipes;
}

/**
 * Overwrites a recipe file with edited text. Refuses if the file changed in Drive since the local copy was
 * synced (e.g. edited on the PC meanwhile), so no change is lost silently.
 */
export async function updateRecipeFile(
  fileId: string,
  text: string,
  expectedModifiedTime: string,
): Promise<DriveFile> {
  const drive = await ensureSignedIn({ write: true });
  const current = await drive.getFile(fileId);
  if (current.modifiedTime !== expectedModifiedTime) {
    throw new Error(
      'Das Rezept wurde inzwischen in Drive geändert. Bitte erst mit Drive abgleichen und dann erneut bearbeiten.',
    );
  }
  return drive.updateTextFile(fileId, text);
}

/** Renames a recipe file; refuses if another file in the folder already has that name. */
export async function renameRecipeFile(fileId: string, newName: string): Promise<DriveFile> {
  const drive = await ensureSignedIn({ write: true });
  const folder = await findRecipeFolder(drive);
  const existing = await drive.findFile(newName, folder.id);
  if (existing && existing.id !== fileId) {
    throw new Error(`In Drive gibt es schon „${newName}“. Bitte einen anderen Namen wählen.`);
  }
  return drive.updateMetadata(fileId, { name: newName });
}

/** Moves a recipe file to the Drive trash; it can be restored there for 30 days. */
export async function trashRecipeFile(fileId: string): Promise<void> {
  const drive = await ensureSignedIn({ write: true });
  await drive.updateMetadata(fileId, { trashed: true });
}

/** Saves a new recipe file into Kochbuch/rezepte. Never overwrites: an existing name is an error. */
export async function saveNewRecipeFile(fileName: string, text: string): Promise<DriveFile> {
  const drive = await ensureSignedIn({ write: true });
  const folder = await findRecipeFolder(drive);
  if (await drive.findFile(fileName, folder.id)) {
    throw new Error(`In Drive gibt es schon „${fileName}“. Bitte einen anderen Dateinamen wählen.`);
  }
  return drive.createTextFile(folder.id, fileName, text);
}

export class DriveRecipeSource implements RecipeSource {
  constructor(private readonly drive: DriveClient) {}

  async listRecipeFiles(): Promise<RemoteRecipeFile[]> {
    return this.drive.listFiles((await findRecipeFolder(this.drive)).id);
  }

  readText(id: string): Promise<string> {
    return this.drive.readText(id);
  }
}
