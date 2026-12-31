/** Names that the runtime imports for a server, and that nothing in the demo calls. */

const no = (name: string) => (): never => {
  throw new Error(`The demo has no ${name}.`);
};
export const execFile = no("execFile"), createServer = no("createServer"), getRequestListener = no("getRequestListener");
export const pipeline = no("pipeline"), pathToFileURL = no("pathToFileURL"), tmpdir = no("tmpdir");
export class Readable {}
export class Transform {}
