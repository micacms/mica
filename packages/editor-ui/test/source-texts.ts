/** Reads the texts in the source of the editor, for the tests of its languages. */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { parse } from "vue/compiler-sfc";

const SRC = join(import.meta.dirname, "../src");

export interface SourceFile {
  name: string;
  /** Its TypeScript: the scripts, and the expressions of the template. */
  code: string[];
  /** The words that stand in the template as they are, outside an expression. */
  plain: string[];
  /** The `text` attributes of `<Words>`: keys of a translation. */
  wordsTexts: string[];
}

/** Attributes that a person reads or hears. */
const SPOKEN = new Set(["alt", "aria-description", "aria-label", "aria-roledescription", "aria-valuetext", "label", "message", "placeholder", "subtitle", "title"]);

interface TemplateNode {
  type: number;
  content?: string | { content: string };
  children?: TemplateNode[];
  tag?: string;
  props?: Array<{ type: number; name: string; value?: { content: string }; exp?: { content: string }; arg?: { content: string } }>;
}

/** The node types of Vue's template parser. */
const [TEXT, EXPRESSION, ATTRIBUTE, DIRECTIVE] = [2, 5, 6, 7];

const words = (text: string): boolean => /\p{L}{2}/u.test(text);

export function sourceFiles(): SourceFile[] {
  return readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(vue|ts)$/.test(name) && name !== "lib/german.ts")
    .map((name) => {
      const source = readFileSync(join(SRC, name), "utf8");
      if (name.endsWith(".ts")) return { name, code: [source], plain: [], wordsTexts: [] };

      const { descriptor } = parse(source);
      const code = [descriptor.script?.content, descriptor.scriptSetup?.content].filter((part): part is string => !!part);
      const plain: string[] = [];
      const wordsTexts: string[] = [];
      const visit = (node: TemplateNode): void => {
        if (node.type === TEXT && words(String(node.content))) plain.push(String(node.content).trim());
        if (node.type === EXPRESSION) code.push((node.content as { content: string }).content);
        for (const prop of node.props ?? []) {
          if (node.tag === "Words" && prop.type === ATTRIBUTE && prop.name === "text") wordsTexts.push(prop.value!.content);
          if (prop.type === ATTRIBUTE && SPOKEN.has(prop.name) && words(prop.value?.content ?? "")) plain.push(prop.value!.content);
          // A slot's or a loop's own syntax is no expression, and a class is no text.
          if (prop.type === DIRECTIVE && prop.exp && !["slot", "for"].includes(prop.name) && prop.arg?.content !== "class") code.push(`(${prop.exp.content})`);
        }
        node.children?.forEach(visit);
      };
      if (descriptor.template?.ast) visit(descriptor.template.ast as unknown as TemplateNode);
      return { name, code, plain, wordsTexts };
    });
}

/** The string literals of a piece of TypeScript. A template has `{…}` for each value. */
export function literalsOf(code: string): string[] {
  const file = ts.createSourceFile("code.ts", code, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isStringLiteralLike(node)) found.push(node.text);
    if (ts.isTemplateExpression(node)) found.push([node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join("{…}"));
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}
