import { useEffect, useRef, useState, type FormEvent } from "react";
import { describeDetails, hasHiddenCharacters, isEmail, looksPrivate, reportText, trimLog, type BugReport, type Progress, type ReportDetails, type Submission } from "../../core/bug-report";
import { list, number, object, text as string } from "../../lib/parse";
import { openDocument } from "../../lib/storage";
import { createStore, useStore } from "../../lib/store";
import { isNative, shell } from "../../native/bridge";
import { copyText, saveFile } from "../../ui/actions";
import { closeDialog } from "../../ui/overlay-state";
import { savedToDisk, uiStorage } from "../../ui/session";
import "./bug-report.css";
import { readDiagnostics, serviceDetails } from "./computer-status";
import { openSettingDialog } from "./setting-dialog";
import { Buttons, SettingField, Status, Tell } from "./setting-parts";
import { Row, Section, SwitchRow } from "./setting-rows";

/** The random id proves to the reporting service that this device sent the report. */
interface Receipt {
  readonly id: string;
  readonly number: number;
}

const newIssue = "https://github.com/l0cky12/Skydocked/issues/new";
const reportSecurity = "https://github.com/l0cky12/Skydocked-site/security/advisories/new";
const historyKey = "problem-reports";
const history = openDocument({ storage: uiStorage, key: historyKey, version: 1, parse: list(object<Receipt>({ id: string, number }, {})), onTrouble() {} });

type Attempt =
  | { status: "sending"; report: BugReport }
  | { status: "sent"; number: number; saved: boolean }
  | { status: "failed"; report: BugReport; reason: Exclude<Submission["status"], "sent"> };

const reports = createStore<{ attempt: Attempt | null; receipts: readonly Receipt[] }>({
  attempt: null,
  receipts: isNative ? history.read() ?? [] : [],
});

const problems = {
  invalid: "Skydocked could not send this report. Change the description and try again.",
  sensitive: "Remove passwords, keys and other private details.",
  throttled: "Too many reports were sent. Wait a few minutes, then try again.",
  uncertain: "Your report may have arrived. Wait a minute, then try again. Skydocked won’t send it twice.",
  unavailable: "Reports can’t be received right now. Try again later.",
  offline: "Skydocked could not reach the reporting service. Check your connection and try again.",
};
const hidden = "Remove hidden characters. Try typing the text instead of pasting it.";

async function submit(report: BugReport) {
  if (reports.get().attempt?.status === "sending") return;
  reports.set({ attempt: { status: "sending", report } });
  const result = await shell.submitBugReport(report).catch(() => ({ status: "offline" }) as const);
  if (result.status !== "sent") {
    reports.set({ attempt: { status: "failed", report, reason: result.status } });
    return;
  }
  const receipts = [{ id: report.id, number: result.number }, ...reports.get().receipts.filter(({ id }) => id !== report.id)].slice(0, 20);
  const saved = history.write(receipts) && await savedToDisk(historyKey);
  reports.set({ receipts, attempt: { status: "sent", number: result.number, saved } });
}

const progressWords: Record<Progress | "checking", string> = {
  checking: "Checking…",
  received: "Received",
  accepted: "Accepted",
  fixed: "Fixed",
  closed: "Closed",
  unknown: "Status unavailable",
};

function ReceiptRow({ id, number }: Receipt) {
  const [state, setState] = useState<Progress | "checking" | null>(null);
  const check = async () => {
    setState("checking");
    setState(await shell.bugReportStatus(id).catch(() => "unknown" as const));
  };
  return (
    <Row label={`Report ${number}`}>
      <span role="status">{state && <Status>{progressWords[state]}</Status>}</span>
      <button type="button" className="pill" disabled={state === "checking"} aria-label={`Check status of report ${number}`} onClick={check}>Check status</button>
    </Row>
  );
}

function ReportHistory() {
  const receipts = useStore(reports, (state) => state.receipts);
  return (
    <>
      <p className="s-about">The latest reports from this device.</p>
      <div className="setting-card">{receipts.map((receipt) => <ReceiptRow key={receipt.id} {...receipt} />)}</div>
    </>
  );
}

/** What the app adds to a report. Each part arrives on its own, because a hung agentd takes longer than a person who types. */
function useFacts(frozen: BugReport | null) {
  const [details, setDetails] = useState<ReportDetails>(frozen?.diagnostics ?? {});
  const [log, setLog] = useState<string | null | undefined>(frozen ? frozen.log ?? null : undefined);
  useEffect(() => {
    if (!isNative || frozen) {
      if (!isNative) setLog(null);
      return;
    }
    const add = (more: ReportDetails) => setDetails((known) => ({ ...known, ...more }));
    void shell.problemReport().then((text) => setLog(trimLog(text)), () => setLog(null));
    void shell.reportFacts().then(add, () => {});
    void readDiagnostics(shell.collectDiagnostics).then((diagnostics) => add(serviceDetails(diagnostics)));
    void shell.checkSandbox().then((works) => add({ sandbox: works ? "works" : "fails" }), () => {});
  }, []);
  return { details, log };
}

interface Answers {
  readonly description: string;
  readonly steps: string;
  readonly email: string;
  readonly withLog: boolean;
}

type Field = Exclude<keyof Answers, "withLog">;

const answersOf = (report: BugReport): Answers =>
  ({ description: report.description, steps: report.steps ?? "", email: report.email ?? "", withLog: report.log !== undefined });

function findProblem({ description, steps, email }: Answers): { field: Field; message: string } | null {
  if (!description) return { field: "description", message: "Describe what went wrong." };
  for (const [field, words] of [["description", description], ["steps", steps]] as const) {
    if (hasHiddenCharacters(words)) return { field, message: hidden };
    if (looksPrivate(words)) return { field, message: problems.sensitive };
  }
  return email && !isEmail(email) ? { field: "email", message: "Enter an email address such as name@example.com, or leave this empty." } : null;
}

function forgetSent() {
  if (reports.get().attempt?.status === "sent") reports.set({ attempt: null });
}

const ABOUT = {
  /** The build has the reporting service. */
  sends: "Only the Skydocked team can read this. Leave out passwords.",
  saves: "Saves one file with your description, facts about this computer and, if you want, the recent log. Nothing is sent. The file stays on this computer until you share it. Leave out passwords.",
  copies: "The browser can’t send reports itself. Copy the report and paste it on GitHub. Leave out passwords.",
};

export function ReportForm({ onDone = closeDialog }: { onDone?: () => void }) {
  const attempt = useStore(reports, (state) => state.attempt);
  const [previous, setPrevious] = useState(attempt && attempt.status !== "sent" ? attempt.report : null);
  const [draft, setDraft] = useState<Answers>(previous ? answersOf(previous) : { description: "", steps: "", email: "", withLog: true });
  const [checked, setChecked] = useState(false);
  const [showsMore, setShowsMore] = useState(Boolean(draft.steps || draft.email));
  const [enabled, setEnabled] = useState<boolean | null>(isNative ? null : false);
  const { details, log } = useFacts(previous);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (isNative) void shell.bugReportingEnabled().then(setEnabled, () => setEnabled(false));
  }, []);

  if (attempt?.status === "sent") {
    const done = () => {
      onDone();
      forgetSent();
    };
    return (
      <Tell kind={attempt.saved ? "good" : "warn"} side={<button type="button" className="pill" autoFocus onClick={done}>Done</button>}>
        Report {attempt.number} was received. Thank you.{" "}
        {attempt.saved ? "To see how far it is, open About Skydocked, My reports." : "Skydocked could not save this number on this device, so write it down."}
      </Tell>
    );
  }

  const answers: Answers = { ...draft, description: draft.description.trim(), steps: draft.steps.trim(), email: draft.email.trim() };
  const build = (): BugReport => ({
    id: crypto.randomUUID(),
    description: answers.description,
    ...(answers.steps && { steps: answers.steps }),
    ...(answers.email && { email: answers.email }),
    ...(answers.withLog && log && { log }),
    diagnostics: details,
  });
  /* The same answers send the same report again, with the log and the facts of the first attempt, so that the service can tell it is a retry. */
  const same = previous && Object.entries(answersOf(previous)).every(([name, value]) => answers[name as keyof Answers] === value) ? previous : null;
  const shown = same ?? build();
  const sending = attempt?.status === "sending";
  const waitsForLog = log === undefined && answers.withLog;
  const problem = findProblem(answers);
  /* A secret is named at once. An empty field is named when the user wants to send. */
  const visible = problem && (checked || (problem.field !== "email" && answers.description)) ? problem : null;
  const failure = !visible && same && attempt?.status === "failed" ? problems[attempt.reason] : null;
  const change = (change: Partial<Answers>) => setDraft((known) => ({ ...known, ...change }));

  const isReady = (): boolean => {
    setChecked(true);
    if (!problem) return true;
    if (problem.field !== "description") setShowsMore(true);
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[name="${problem.field}"]`)?.focus());
    return false;
  };
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!enabled || sending || waitsForLog || !isReady()) return;
    setPrevious(shown);
    /* The log can be missing although the switch is on. The answers then have to match what was sent, or a retry gets a new id. */
    setDraft(answersOf(shown));
    void submit(shown);
  };
  const save = () => {
    if (!isReady()) return;
    const name = `skydocked-report-${new Date().toLocaleDateString("en-CA")}.txt`;
    saveFile({ name, type: "text/plain", text: reportText(shown) });
  };
  const troubleOf = (field: Field) => (visible?.field === field ? visible.message : undefined);
  const copy = () => {
    if (isReady()) void copyText([answers.description, answers.steps, describeDetails(details).join("\n")].filter(Boolean).join("\n\n"), "Copied report without the log");
  };
  const cancel = () => {
    reports.set({ attempt: null });
    onDone();
  };
  const savesOnly = enabled === false;
  const saveButton = (look: string) => <button className={look} type="button" data-action="save-report" disabled={waitsForLog} onClick={save}>Save report</button>;
  const security = (
    <Row label="A security problem" note="Report it in private, so that nobody can use it before it is fixed">
      <a className="pill" href={reportSecurity} target="_blank" rel="noreferrer">Report privately</a>
    </Row>
  );

  return (
    <>
      <form className="s-sheet report-form" aria-label="Report a problem" ref={form} noValidate onSubmit={send}>
        <SettingField label="What went wrong?" trouble={troubleOf("description")}>
          {(ids) => (
            <textarea {...ids} autoFocus rows={5} maxLength={4000} disabled={sending} value={draft.description} name="description"
              placeholder="What you did, and what happened instead" onChange={(event) => change({ description: event.target.value })} />
          )}
        </SettingField>
        <p className="s-about">{ABOUT[!savesOnly ? "sends" : isNative ? "saves" : "copies"]}</p>
        {isNative && (
          <>
            <SwitchRow
              label="Include the recent log" on={draft.withLog} disabled={sending} onToggle={() => change({ withLog: !draft.withLog })}
              note={`Helps find the cause. Messages, names and keys are left out.${savesOnly ? "" : " Deleted after 90 days."}`}
            />
            {waitsForLog && <p className="s-about" role="status">Reading the log…</p>}
            {log === null && draft.withLog && <p className="s-about" role="status">The log could not be read. You can still report the problem.</p>}
          </>
        )}
        <details className="s-log" open={showsMore} onToggle={(event) => setShowsMore(event.currentTarget.open)}>
          <summary>{savesOnly ? "Add steps" : "Add steps or an email for a reply"}</summary>
          <SettingField label="Steps to make it happen again (optional)" trouble={troubleOf("steps")}>
            {(ids) => (
              <textarea {...ids} rows={3} maxLength={4000} disabled={sending} value={draft.steps} name="steps" onChange={(event) => change({ steps: event.target.value })} />
            )}
          </SettingField>
          {!savesOnly && (
            <SettingField label="Email for a reply (optional)" note="Used only to answer this report. Deleted after 90 days." trouble={troubleOf("email")}>
              {(ids) => (
                <input {...ids} type="email" autoComplete="email" maxLength={254} disabled={sending} value={draft.email} name="email"
                  placeholder="name@example.com" onChange={(event) => change({ email: event.target.value })} />
              )}
            </SettingField>
          )}
        </details>
        <details className="s-log report-whole">
          <summary>{!savesOnly ? "See what is sent" : isNative ? "See what is saved" : "See the whole report"}</summary>
          <pre className="s-code" tabIndex={0} role="region" aria-label="What the report contains">{reportText(shown)}</pre>
        </details>
        {failure && <Tell kind="bad">{failure}</Tell>}
        <Buttons>
          <button type="button" className="pill" data-action="cancel-report" disabled={sending} onClick={cancel}>{attempt?.status === "failed" ? "Discard report" : "Cancel"}</button>
          {savesOnly ? isNative && saveButton("pill is-solid") : (
            <>
              {failure && saveButton("pill")}
              <button type="submit" className="pill is-solid" disabled={!enabled || sending || waitsForLog}>{sending ? "Sending…" : "Send report"}</button>
            </>
          )}
        </Buttons>
      </form>
      {savesOnly ? (
        <Section title="Post on GitHub instead">
          <Tell kind="warn">Anyone can read this issue on GitHub, and it never includes the log. Leave out private information.</Tell>
          <Row label="Write it yourself" note="Copy the report and paste it on GitHub. GitHub asks you to sign in.">
            <button type="button" className="pill" data-action="copy-report" onClick={copy}>Copy report</button>
            <a className="pill" href={newIssue} target="_blank" rel="noreferrer">Open GitHub</a>
          </Row>
          {security}
        </Section>
      ) : <div className="setting-card">{security}</div>}
    </>
  );
}

export const openReport = () => openSettingDialog({
  className: "dialog-report",
  title: "Report a problem",
  body: <ReportForm />,
  onClose: forgetSent,
});

export function ReportActions() {
  const receipts = useStore(reports, (state) => state.receipts);
  return (
    <>
      <button className="pill is-solid" data-action="report-bug" onClick={openReport}>Report a problem</button>
      {receipts.length > 0 && (
        <button className="pill" data-action="my-reports"
          onClick={() => openSettingDialog({ className: "dialog-report", title: "My reports", body: <ReportHistory /> })}>My reports</button>
      )}
    </>
  );
}
