import type { Directory, SelectedTarget } from "./placement";

/** The pages one level below Boxes. */
export type Place =
  | { readonly kind: "host" }
  | { readonly kind: "new"; readonly bot?: string }
  | { readonly kind: "bot"; readonly id: string; readonly onto?: SelectedTarget }
  | { readonly kind: "assign"; readonly target: SelectedTarget }
  /** Without a target, the page shows the default of now. */
  | { readonly kind: "default"; readonly target?: SelectedTarget | null };

/** What `useDeep` and `data-way` call it. */
export function wayTo(place: Place): string {
  switch (place.kind) {
    case "host": return "host";
    case "new": return "new";
    case "bot": return `bot:${place.id}`;
    case "assign": return `assign:${place.target.host}/${place.target.box}`;
    case "default": return place.target ? `default:${place.target.host}/${place.target.box}` : "default";
  }
}

export interface Shown {
  readonly data: Directory;
  /** `item` is the row that leads there. It is open again after the way back. */
  readonly open: (place: Place, item?: string) => void;
}

/** A page below Boxes. */
export interface Below extends Shown {
  readonly leave: () => void;
}
