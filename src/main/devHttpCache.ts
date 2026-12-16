// Configure Chromium's HTTP cache before Electron is ready.
export function configureDevHttpCache(
  isDev: boolean,
  appendSwitch: (name: string) => void
): void {
  if (isDev) appendSwitch('disable-http-cache');
}
