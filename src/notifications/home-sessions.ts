import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { writePrivateJson } from '../config.js';

const Saved = z.record(z.string(), z.string());

/**
 * The Home sign-in that each phone registered with. It has its own file, because an older version refuses an unknown field in `notifications.json`
 * and would not start after an update is undone.
 */
export class HomeSessions {
  readonly #path: string;
  readonly #isSignedIn: (session: string) => boolean;
  #sessions: Readonly<Record<string, string>>;

  constructor(home: string, isSignedIn: (session: string) => boolean) {
    this.#path = join(home, 'notification-sessions.json');
    this.#isSignedIn = isSignedIn;
    this.#sessions = existsSync(this.#path) ? this.#read() : {};
  }

  /** A phone that registered without Home, or before Skydocked saved its sign-in, always gets its alerts. */
  allows(device: string): boolean {
    const session = this.#sessions[device];
    return session === undefined || this.#isSignedIn(session);
  }

  set(device: string, session: string | null): void {
    if (this.#sessions[device] === (session ?? undefined)) return;
    const { [device]: _, ...others } = this.#sessions;
    const next = session === null ? others : { ...others, [device]: session };
    writePrivateJson(this.#path, next);
    this.#sessions = next;
  }

  #read(): Record<string, string> {
    try {
      return Saved.parse(JSON.parse(readFileSync(this.#path, 'utf8')));
    } catch {
      throw new Error(`${this.#path} is not valid. Delete it, then start agentd again and open Skydocked on each iPhone.`);
    }
  }
}
