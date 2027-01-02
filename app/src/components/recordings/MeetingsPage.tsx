import { useState } from "react";
import { lengthOf, nameOf, stageOf } from "../../core/meeting-report";
import type { Meeting, Recordings } from "../../core/recordings";
import { closeOverlays } from "../../ui/overlay-state";
import { useWorld } from "../../ui/session";
import { IconButton, Loading, None, Page, Sure, Tell } from "../dialogs/setting-parts";
import { Row, Section, SwitchRow } from "../dialogs/setting-rows";
import { openMeeting } from "../pages/state";
import { askToDelete, change, overview } from "./state";

export function MeetingsPage() {
  overview.usePolling();
  const data = overview.useValue((value) => value);
  const trouble = overview.useTrouble();
  return (
    <Page title="Meetings">
      {trouble && (
        <Tell kind="bad" side={<button type="button" className="pill" onClick={() => void overview.refresh()}>Try again</button>}>Your meetings could not be read. {trouble}</Tell>
      )}
      {data ? <Meetings {...data} /> : !trouble && <Loading what="your meetings" />}
    </Page>
  );
}

const Meetings = ({ keepLocal, history, profiles }: Recordings) => (
  <>
    <Section title="Privacy">
      <SwitchRow
        label="Keep every call on this computer" note="You get a transcript and no report. Nothing that is said in a call goes to your Bot’s provider."
        on={keepLocal} onToggle={() => void change({ kind: "keepLocal", on: !keepLocal })}
      />
    </Section>
    <Section title="Past meetings">
      {history.length ? history.map((meeting) => <PastMeeting key={meeting.id} meeting={meeting} />)
        : <None>No meetings yet. In a chat, type “join the meeting” with the link. Skydocked records the call, and the report appears in that chat.</None>}
    </Section>
    {profiles.length > 0 && (
      <Section title="Saved Google profiles" about="Skydocked used these to join calls. It no longer does, so you can remove them.">
        {profiles.map((profile) => <Profile key={profile.id} {...profile} />)}
      </Section>
    )}
  </>
);

const STATUS = { live: "", ready: "", none: "", writing: "Writing the report…", local: "Transcript only", failed: "The report could not be written" } as const;

function PastMeeting({ meeting }: { meeting: Meeting }) {
  const bot = useWorld(({ bots }) => bots.find(({ id }) => id === meeting.bot)?.name);
  const name = nameOf(meeting);
  const at = new Date(meeting.startedAt).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  const open = () => {
    closeOverlays();
    openMeeting(meeting.id);
  };
  return (
    <Row label={name} note={[at, lengthOf(meeting), bot, STATUS[stageOf(meeting)]].filter(Boolean).join(" · ")}>
      <IconButton icon="trash" label={`Delete ${name}`} title="Delete" onClick={() => askToDelete(meeting)} />
      <button type="button" className="pill" aria-label={`Open ${name}`} onClick={open}>Open</button>
    </Row>
  );
}

function Profile({ id, bot }: { id: string; bot: string | null }) {
  const name = useWorld(({ bots }) => bots.find((each) => each.id === bot)?.name) ?? "Deleted Bot";
  const [asks, setAsks] = useState(false);
  return (
    <>
      <Row label={name}>
        <IconButton icon="trash" label={`Remove the Google profile of ${name}`} title="Remove" onClick={() => setAsks(true)} />
      </Row>
      {asks && (
        <Sure
          confirm="Remove" onCancel={() => setAsks(false)}
          onConfirm={() => {
            setAsks(false);
            void change({ kind: "removeProfile", id });
          }}
        >
          Remove the Google profile of {name}? Skydocked no longer uses it.
        </Sure>
      )}
    </>
  );
}
