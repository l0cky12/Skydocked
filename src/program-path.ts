import { existsSync, realpathSync } from 'node:fs';
import { delimiter, dirname, isAbsolute } from 'node:path';
import { isInside } from './config.js';

function leadsInto(root: string, path: string): boolean {
  if (existsSync(path) && isInside(root, realpathSync(path))) return true;
  const parent = dirname(path);
  return parent !== path && leadsInto(root, parent);
}

/** The folders of `path` that a sandboxed command cannot write to. A program that runs outside the sandbox must come from one of them. */
export function pathOutside(workspace: string, path = ''): string {
  const folders = path.split(delimiter).filter((folder) => isAbsolute(folder) && !leadsInto(workspace, folder));
  return folders.join(delimiter) || '/usr/bin:/bin';
}
