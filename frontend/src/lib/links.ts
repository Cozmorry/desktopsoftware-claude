import { invoke } from './bridge';

/** Opens a web page in the user's browser. The app's own window refuses links that open a new one. */
export function openLink(url: `https://${string}`): void {
  void invoke('file_open', { path: url }).catch(() => {});
}
