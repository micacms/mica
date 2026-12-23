/**
 * Test harness: the composition of `src/index.ts` on a data directory whose
 * `repository/` is a plain Git repository. `managed.test.ts` covers the clone,
 * sync and publication against a real Git host.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createOidcAuth, type OidcAuth, type SessionIdentity } from "@micacms/auth-oidc";
import {
  collection,
  defineSite,
  media,
  number,
  relation,
  richText,
  select,
  singleton,
  id,
  text,
  type Site,
} from "@micacms/core/internal";
import {
  contentFiles,
  createApp,
  createLogger,
  createRuntimeContext,
  type OwnerPolicy,
  type RuntimeContext,
} from "@micacms/runtime";

import { agentRoutes } from "../src/agents.js";
import { loadConfig, type SelfHostedConfig } from "../src/config.js";
import { operationalInfo } from "../src/operational.js";

/** The harness has no clone that Mica keeps, and so it does not publish. `managed.test.ts` covers Publish. */
const noPublish: OwnerPolicy = {
  owner: "managed",
  publishAvailability: () => ({ enabled: false, reason: "The test harness does not publish." }),
  prepare: async () => {},
  commitAuthor: (editor) => editor,
  push: async () => {
    throw new Error("The test harness does not publish.");
  },
};

export const TEST_ORIGIN = "http://localhost:6422";
export const ISSUER = "https://id.example.test";

/** A deliberately small model, so assertions stay readable. */
export const testSite = defineSite({
  collections: {
    projects: collection({
      label: "Projects",
      sortable: true,
      fields: {
        title: text({ label: "Title", required: true, maxLength: 50, listed: true }),
        id: id({ from: "title" }),
        year: number({ integer: true, min: 1900 }),
        summary: richText(),
        category: select({
          options: [
            { label: "A", value: "a" },
            { label: "B", value: "b" },
          ],
        }),
        cover: media({ accept: "image" }),
        gallery: media({ multiple: true, accept: "image" }),
        lead: relation({ collection: "team" }),
      },
    }),
    team: collection({
      label: "Team",
      fields: {
        name: text({ label: "Name", required: true }),
        id: id({ from: "name" }),
      },
    }),
  },
  singletons: {
    settings: singleton({
      label: "Website",
      fields: {
        siteName: text({ label: "Site name" }),
        tagline: text({ label: "Tagline" }),
      },
    }),
  },
});

/** The claims a provider would return for somebody the rules let in. */
export const ADMITTED: SessionIdentity = {
  issuer: ISSUER,
  subject: "admitted-subject",
  email: "editor@example.com",
  emailVerified: true,
  name: "Ed Editor",
  groups: ["mica-editors"],
};

/** Authenticates perfectly well, and is in no group and no list. */
export const REFUSED: SessionIdentity = {
  issuer: ISSUER,
  subject: "refused-subject",
  email: "mallory@elsewhere.example",
  emailVerified: true,
  name: "Mallory",
  groups: ["everyone"],
};

export interface Session {
  cookie: string;
  csrfToken: string;
}

export interface TestHarness {
  ctx: RuntimeContext;
  config: SelfHostedConfig;
  auth: OidcAuth;
  /** The content root in the data directory's repository, so a test can assert on the files. */
  contentRoot: string;
  /** Issues a request; `session` carries cookies and the CSRF token. */
  request(path: string, init?: RequestInit & { session?: Session }): Promise<Response>;
  /**
   * Starts a session without a provider round trip: nothing below the cookie
   * cares how it was obtained.
   */
  signIn(identity?: SessionIdentity): Promise<Session>;
  close(): Promise<void>;
}

export async function createHarness(
  overrides: Partial<NodeJS.ProcessEnv> = {},
  options: { site?: Site; adminDir?: string } = {},
): Promise<TestHarness> {
  const dataDir = mkdtempSync(join(tmpdir(), "mica-test-data-"));

  const config = loadConfig({
    MICA_LOG_LEVEL: "silent",
    MICA_PUBLIC_URL: TEST_ORIGIN,
    MICA_SESSION_SECRET: "0".repeat(32),
    MICA_DATA_DIR: dataDir,
    MICA_REPOSITORY_URL: "https://git.example.test/acme/site.git",
    MICA_REPOSITORY_TOKEN: "unused-by-the-harness",
    // A real start finds the root in the clone; the harness has no clone to look in.
    MICA_CONTENT_PATH: "content",
    MICA_OIDC_ISSUER: ISSUER,
    MICA_OIDC_CLIENT_ID: "mica",
    MICA_ADMIT_GROUPS: "mica-editors",
    ...overrides,
  } as NodeJS.ProcessEnv);

  // The data directory's repository, without a remote: the harness never syncs.
  const contentRoot = config.contentRoot;
  mkdirSync(contentRoot, { recursive: true });
  execFileSync("git", ["init", "--quiet", join(dataDir, "repository")]);

  const logger = createLogger({ level: "silent", pretty: false });
  const files = contentFiles({ root: contentRoot });
  const auth = createOidcAuth({ config, logger });

  const ctx = createRuntimeContext({
    config,
    model: options.site ?? testSite,
    readOnly: new Map(),
    files,
    logger,
    operational: () => operationalInfo(config, { label: `oidc:${new URL(ISSUER).hostname}`, admission: auth.admission.summary }),
    policy: noPublish,
    health: { ready: () => ({ degraded: false, reasons: [], lastSyncAt: null }) },
    onShutdown: () => {
      auth.loginLimiter.stop();
    },
  });

  // No admin build in the test tree; point at a directory that cannot exist.
  const app = createApp(ctx, {
    auth: auth.surface,
    adminDir: options.adminDir ?? "/nonexistent",
    routes: agentRoutes(config, ctx, auth, logger),
  });

  return {
    ctx,
    config,
    auth,
    contentRoot,

    async request(path, init = {}) {
      const { session, ...rest } = init;
      const headers = new Headers(rest.headers);

      // A browser sets Origin on writes; the origin guard requires it.
      if (!headers.has("origin") && rest.method && rest.method !== "GET") {
        headers.set("origin", TEST_ORIGIN);
      }
      if (session) {
        headers.set("cookie", session.cookie);
        headers.set("x-csrf-token", session.csrfToken);
      }

      return app.request(`${TEST_ORIGIN}${path}`, { ...rest, headers });
    },

    async signIn(identity: SessionIdentity = ADMITTED) {
      const { record, cookie } = auth.sessions.create(identity);

      return {
        cookie: `${auth.sessions.names.session}=${cookie}; ${auth.sessions.names.csrf}=${record.csrfToken}`,
        csrfToken: record.csrfToken,
      };
    },

    async close() {
      await ctx.shutdown();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
