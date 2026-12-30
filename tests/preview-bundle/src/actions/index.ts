import { defineAction } from "astro:actions";

export const server = { hello: defineAction({ handler: async () => "hello" }) };
