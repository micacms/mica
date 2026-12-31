/** Gives each h2 and h3 of a rendered text an id, so that a link can lead to a section, and lists them for the table of contents. */
export interface Heading {
  id: string;
  /** The heading's HTML without tags: its characters are still escaped. */
  label: string;
  level: 2 | 3;
}

export function withHeadingIds(html: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const used = new Map<string, number>();
  const out = html.replace(/<h([23])>(.*?)<\/h\1>/gs, (_match, level: string, inner: string) => {
    // Only the text between the tags: the label can contain no tag.
    const label = Array.from(inner.matchAll(/(?:^|>)([^<>]+)/g), (match) => match[1]).join("");
    const base = label
      .toLowerCase()
      .replace(/&[a-z0-9#]+;/g, "")
      .replace(/[^a-z0-9 -]/g, "")
      .trim()
      .replaceAll(" ", "-");
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count}`;
    headings.push({ id, label, level: Number(level) as 2 | 3 });
    return `<h${level} id="${id}"><a href="#${id}">${inner}</a></h${level}>`;
  });
  return { html: out, headings };
}
