/* The modules of the bundle that only its build resolves. */

declare module "mica:model" {
  import type { Site } from "@micacms/core";
  export const site: Site;
}
declare module "mica:route-cache" {
  // Astro has no public type for it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export const getRouteCache: (manifest: unknown) => any;
}
declare module "astro/app/entrypoint" {
  export const createApp: (options: { streaming: boolean }) => {
    // Astro has no public types for these.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    manifest: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getComponentByRoute?: any;
    render(request: Request, options: { routeData: unknown }): Promise<Response>;
    renderError(request: Request, options: { status: number; error?: unknown }): Promise<Response>;
  };
}
declare module "astro:static-paths" {
  export class StaticPaths {
    constructor(app: unknown);
    getAll(): Promise<Array<{ pathname: string }>>;
  }
}
declare module "devalue" {
  export const parse: (text: string) => unknown;
  export const stringify: (value: unknown) => string;
}
