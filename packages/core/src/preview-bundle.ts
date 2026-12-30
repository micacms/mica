/**
 * Where a repository keeps the preview bundle for a branch of its content (ADR 60): `mica preview push` writes it, and
 * the self-hosted Mica and the app read it. It is no branch: a clone does not get it.
 */
export const previewRefOf = (branch: string): string => `refs/mica/previews/${branch}`;
