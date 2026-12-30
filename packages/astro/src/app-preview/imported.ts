/** The JSON files of the content that code imports itself. */

/** The exports of a module with JSON, from its value in `data`: all of it, and each key that can be a name. */
export const namesOf = (keys: string[]): string =>
  ["export default data;", ...keys.filter((key) => key !== "default" && /^[A-Za-z_$][\w$]*$/.test(key)).map((key, at) => `const _${at} = data[${JSON.stringify(key)}]; export { _${at} as ${key} };`)].join("\n");
