/** Build timestamp, shown in the UI to verify that the tablet runs the latest deployment. */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_SPOTIFY_CLIENT_ID?: string;
}
