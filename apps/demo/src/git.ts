/** Answers the Git commands of the runtime from the memory of the page. A commit is a pretended one: nobody gets it. */

import { GitError, type GitRunner, type GitTree } from "@micacms/runtime";

import { CONTENT, listOf, textOf, type Memory } from "./memory.ts";

const FOLDER = "content";
const FIRST = "0".repeat(40);
const inContent = (path: string): string => path.slice(FOLDER.length + 1);

export interface Commit {
  id: string;
  message: string;
  files: number;
}

export function memoryTree(memory: Memory, onCommit: (commit: Commit) => void): GitTree {
  let head: string | null = null;
  let committedAt = "2026-12-01T09:00:00Z";

  const answer = (args: string[]): string | null => {
    const [command, ...rest] = args.filter((arg) => arg !== "--literal-pathspecs");
    const paths = rest.includes("--") ? rest.slice(rest.indexOf("--") + 1) : [];
    switch (command) {
      case "status":
        return memory.changes().map(({ path, kind }) => `${{ new: "??", changed: " M", gone: " D" }[kind]} ${FOLDER}/${path}\0`).join("");
      case "show":
        return textOf(memory.published.get(inContent(rest[0]!.split(":")[1]!)));
      case "ls-tree":
        return listOf(memory.published, inContent(rest.at(-1)!.split(":")[1]!)).map(({ name, type }) => `100644 ${type === "file" ? "blob" : "tree"} ${FIRST}\t${name}\0`).join("");
      case "rev-parse":
        return rest.includes("--abbrev-ref") ? "main" : (head ?? FIRST);
      case "log":
        return `${committedAt} ${FIRST}`;
      case "add":
      case "rm":
        // The commit takes the files as they are.
        return "";
      case "commit": {
        memory.publish(paths.map(inContent));
        head = [...crypto.getRandomValues(new Uint8Array(20))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
        committedAt = new Date().toISOString();
        onCommit({ id: head, message: rest[rest.indexOf("-m") + 1]!.split("\n")[0]!, files: paths.length });
        return "";
      }
      case "restore":
        memory.restore(paths.map(inContent));
        return "";
      default:
        return null;
    }
  };
  const git: GitRunner = {
    async run(args) {
      const text = answer(args);
      if (text === null) throw new GitError(`The demo has no git ${args[0]}.`, "", 1);
      return text;
    },
    tryRun: async (args) => answer(args),
  };
  return { git, prefix: FOLDER, contentRoot: CONTENT };
}
