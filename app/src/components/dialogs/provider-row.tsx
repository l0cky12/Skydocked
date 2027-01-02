import type { ReactNode } from "react";
import { BrandLogo } from "../models/BrandLogo";

export type Tone = "good" | "wait" | "bad" | "quiet";

export const Chip = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className="provider-chip" data-tone={tone}>{children}</span>
);

interface ProviderRowProps {
  readonly provider: string;
  readonly name: string;
  readonly note: ReactNode;
  readonly tone: Tone;
  readonly status: string;
  readonly action?: ReactNode;
  readonly children?: ReactNode;
}

export function ProviderRow({ provider, name, note, tone, status, action, children }: ProviderRowProps) {
  return (
    <li className="provider" data-provider={provider}>
      <div className="setting-row provider-row">
        <BrandLogo provider={provider} />
        <span>
          <b>{name}</b>
          {note}
        </span>
        <Chip tone={tone}>{status}</Chip>
        {action}
      </div>
      {children}
    </li>
  );
}
