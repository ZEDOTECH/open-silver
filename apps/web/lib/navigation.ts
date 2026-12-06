import { get } from './api';

export async function loadNavigation(locale: string, version?: string) {
  const result = await get(
    `site/structure?locale=${encodeURIComponent(locale)}${version ? '&version=' + encodeURIComponent(version) : ''}`,
  );
  return result.data;
}
