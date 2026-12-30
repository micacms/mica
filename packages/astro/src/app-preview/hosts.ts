/** The other hosts that a page loads from: the preview blocks the ones that the website does not name (`hosts`). */

const TAG = /<(script|img|iframe|source|video|audio|embed|link)\b[^>]*>/gi;
const ADDRESS = /\s(?:src|srcset|poster|href)=["']?([^"'>]+)/gi;
const HOST = /(?:https?:)?\/\/[\w.-]+\.\w+(?::\d+)?/gi;
const IN_STYLES = /(?:url\(|@import\s)\s*["']?((?:https?:)?\/\/[^"')\s]+)/gi;

/** The origins in the HTML of `pages` and in `styles` that `open` does not have. What a script asks for is not in it. */
export function closedHosts(pages: string[], styles: string[], open: string[]): string[] {
  const addresses = pages.flatMap((page) => [
    ...[...page.matchAll(TAG)]
      // A link to a page, a canonical address or a hint loads nothing.
      .filter(([tag, name]) => name!.toLowerCase() !== "link" || /rel=["']?[^"'>]*(?:stylesheet|preload|icon)/i.test(tag))
      .flatMap(([tag]) => [...tag.matchAll(ADDRESS)].flatMap(([, value]) => value!.match(HOST) ?? [])),
    ...[...page.matchAll(/<style\b[^>]*>(.*?)<\/style>/gis)].flatMap(([, style]) => inStyles(style!)),
  ]);
  const origins = new Set([...addresses, ...styles.flatMap(inStyles)].map((address) => new URL(address, "https://preview.invalid").origin));
  return [...origins].filter((origin) => !open.some((source) => allows(source, origin))).sort();
}

const inStyles = (style: string): string[] => [...style.matchAll(IN_STYLES)].flatMap(([, address]) => address!.match(HOST)?.slice(0, 1) ?? []);

/** Whether a source of a content security policy, such as `https://*.example.com`, is for an origin. */
function allows(source: string, origin: string): boolean {
  if (source === "*" || source === new URL(origin).protocol) return true;
  const [, scheme, host = ""] = /^(?:(https?):\/\/)?([^/]*)/.exec(source)!;
  const url = new URL(origin);
  if (scheme && `${scheme}:` !== url.protocol) return false;
  return host.startsWith("*.") ? url.host.endsWith(host.slice(1)) : host === url.host;
}
