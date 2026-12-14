export function getPageSegments(): string[] {
  if (typeof window === 'undefined') return [];
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('page') || params.get('/page');
  if (!raw) return [];
  return raw
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function getPrimaryPage(): string {
  return getPageSegments()[0] || '';
}

export function buildPageUrl(segments: string | string[]): string {
  const list = (Array.isArray(segments) ? segments : segments.split('/'))
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0) return '/';
  const encoded = list.map((s) => encodeURIComponent(s)).join('/');
  return `/?page=${encoded}`;
}

export function pushPageRoute(segments: string | string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const nextUrl = buildPageUrl(segments);
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== nextUrl) {
      window.history.pushState(null, '', nextUrl);
    }
  } catch {
    // ignore history errors
  }
}

export function replacePageRoute(segments: string | string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const nextUrl = buildPageUrl(segments);
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  } catch {
    // ignore history errors
  }
}
