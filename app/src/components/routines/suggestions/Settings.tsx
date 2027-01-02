import { useEffect } from "react";
import { useStore } from "../../../lib/store";
import { troubleOf } from "../../../native/bridge";
import type { RoutineSuggestions } from "../../../native/routine-suggestions";
import { toast } from "../../../ui/overlay-state";
import { Tell } from "../../dialogs/setting-parts";
import { Row, SwitchRow } from "../../dialogs/setting-rows";

export function RoutineSuggestionSettings({ suggestions }: { suggestions: RoutineSuggestions }) {
  const { settings, settingsError, changing } = useStore(suggestions.store, (state) => state);
  useEffect(() => { void suggestions.refresh(); }, [suggestions]);
  if (settings === null) return null;
  const clear = async () => {
    if (settings && await suggestions.changeSettings(settings.enabled, true)) toast("Dismissal history cleared.");
  };
  return (
    <>
      <SwitchRow
        label="Suggest routines" on={settings?.enabled ?? false} disabled={!settings || changing}
        note="Skydocked can suggest a schedule for repeated private reminders, open Google Tasks and today’s Google Calendar. It keeps times, source and a fingerprint of matching reminders for up to 21 days where your Bots run. This setting doesn’t copy messages or send anything to Google."
        onToggle={() => { if (settings) void suggestions.changeSettings(!settings.enabled); }}
      />
      {settingsError !== null && <Tell kind="bad">{troubleOf(settingsError)}</Tell>}
      {settings && (
        <Row label="Dismissed routine suggestions" note="Clear your dismissal history">
          <button className="pill" aria-label="Clear dismissed suggestions" disabled={changing} onClick={() => void clear()}>Clear</button>
        </Row>
      )}
    </>
  );
}
