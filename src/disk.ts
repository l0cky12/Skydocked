import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CODES = new Set(['SQLITE_FULL', 'ENOSPC', 'EDQUOT']);
const ENOUGH_BYTES = 1024 * 1024;

export const DISK_FULL = 'The disk is full. Free some space, then try again.';

export const isDiskFull = (error: unknown): boolean => error instanceof Error && 'code' in error && typeof error.code === 'string' && CODES.has(error.code);

/** Writes a file to find out, because free space does not show a quota. */
export function hasRoom(folder: string): boolean {
  const path = join(folder, 'room-check.tmp');
  try {
    writeFileSync(path, Buffer.alloc(ENOUGH_BYTES, 1), { mode: 0o600, flush: true });
    return true;
  } catch {
    return false;
  } finally {
    rmSync(path, { force: true });
  }
}
