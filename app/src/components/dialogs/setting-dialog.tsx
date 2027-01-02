import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import { openDialog } from "../../ui/overlay-state";
import "./setting-dialog.css";

interface SettingDialog {
  readonly className?: string;
  readonly title: string;
  readonly body: ReactNode;
  readonly onClose?: () => void;
}
/** A part of Settings that also opens on its own, outside the Settings window. */
export const openSettingDialog = ({ className, body, ...dialog }: SettingDialog) =>
  openDialog({ ...dialog, className: cx("setting-dialog settings-look", className), body: <div className="setting-dialog-body scrolls">{body}</div> });
