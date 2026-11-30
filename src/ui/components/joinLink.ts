/** Where a scanned Music Bingo QR code (or a typed code) should take a player, or null if it isn't one. */
export function joinRoute(text: string): string | null {
  const t = text.trim();
  if (/^\d{4,6}$/.test(t)) return `/join/${t}`;
  const hash = t.indexOf('#/');
  const route = hash >= 0 ? t.slice(hash + 1) : '';
  if (/^\/join(\/\d{4,6})?(\?.*)?$/.test(route) || /^\/phone\?/.test(route)) return route;
  return null;
}
