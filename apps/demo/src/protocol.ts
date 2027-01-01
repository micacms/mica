/** What the parts of the demo say to each other. */

import type { Content, Page } from "@micacms/astro/app-preview/contract";

/** Where the editor finds the pages of the website. The service worker brings each other address of the website here. */
export const SITE = "/site";
/** The tab that has the demo, when somebody opens a second one: it stops. */
export const PAUSED = "paused";

/** A request that the service worker hands to the page of the demo, and the answer. */
export interface Asked {
  method: string;
  url: string;
  headers: Array<[string, string]>;
  body: ArrayBuffer | null;
  /** A page in a tab or in the preview, and no part of one. */
  isPage: boolean;
}
export type Answered =
  | { status: number; headers: Array<[string, string]>; body: ArrayBuffer | null }
  /** A file of the example: the service worker gets it itself. */
  | { file: string };

/** What a renderer needs at its start. */
export interface Start {
  entry: string;
  root: string;
  content: Content;
  /** What is no text: its bytes, or its address on the server. */
  media: Record<string, Uint8Array | string>;
}
export type Task = { start: Start } | { id: number; path: string };
export type Told = { ready: true } | { failed: string } | { id: number; page: Page } | { id: number; error: string };
