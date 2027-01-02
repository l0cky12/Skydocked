import { visible } from "../../core/text";
import type { Approval } from "./client";

/** The whole call, in view before the user allows it. A long one scrolls, also with the keyboard. */
export function CallDetail({ input }: Pick<Approval, "input">) {
  return <pre className="call-detail" role="region" aria-label="What will run" tabIndex={0}>{visible(JSON.stringify(input, null, 2))}</pre>;
}
