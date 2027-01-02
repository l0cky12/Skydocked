import { useState } from "react";
import { isSimulated } from "../../native/bridge";
import type { CloudAccount, CloudAction, CloudBox } from "../../core/cloud/types";
import { openMenu } from "../../ui/overlay-state";
import { allFilled, useEntry } from "../dialogs/entry";
import { Glyph, IconButton, Loading, Meter, Sheet, Status, Sure, Tell } from "../dialogs/setting-parts";
import { Fact, Row, Section } from "../dialogs/setting-rows";
import { act, useCloud } from "./state";
import { canRestart, describePlan, isSubscribed, nameOfPlan, newBoxName, nextPlan, noteOfBox, noteOfPlan, quotaOf, statusOf, whyNoBox } from "./words";

type Busy = CloudAction["kind"] | null;

const SHORTEST_PASSWORD = 12;

function SignIn({ busy }: { busy: Busy }) {
  const [isNew, setNew] = useState(false);
  const email = useEntry({ name: "email", label: "Email", type: "email", autoComplete: "username", maxLength: 254 });
  const password = useEntry({
    name: "password", label: isNew ? "Password, 12 characters or more" : "Password", type: "password",
    autoComplete: isNew ? "new-password" : "current-password", maxLength: 200,
    refuse: (value) => isNew && value.length < SHORTEST_PASSWORD ? "Use 12 characters or more." : undefined,
  });
  const submit = () => {
    if (allFilled(email, password)) void act({ kind: isNew ? "sign_up" : "sign_in", email: email.value.trim(), password: password.value });
  };
  const confirm = isNew ? "Create account" : "Sign in";
  return (
    <div className="cloud-sign-in">
      <Sheet
        title={isNew ? "Create an account" : "Sign in"} confirm={busy === "sign_in" || busy === "sign_up" ? "One moment" : confirm}
        disabled={busy !== null} onSubmit={submit}
        also={<button type="button" className="pill" data-action="cloud-other-way" onClick={() => setNew(!isNew)}>{isNew ? "I have an account" : "Create an account"}</button>}
      >
        <div className="s-two">{email.field}{password.field}</div>
      </Sheet>
    </div>
  );
}

const Who = ({ email, busy }: { email: string; busy: Busy }) => (
  <Row lead={<Glyph icon="person" />} label={email} note="Signed in to Skydocked Cloud">
    <button
      type="button" className="pill" data-action="cloud-sign-out" aria-label="Sign out of Skydocked Cloud" disabled={busy !== null}
      onClick={() => void act({ kind: "sign_out" })}
    >
      Sign out
    </button>
  </Row>
);

const Plans = ({ account: { plans, standing }, busy }: { account: CloudAccount; busy: Busy }) => (
  <>
    <h4 className="s-group">
      {standing === "ended" ? "Your plan has ended" : "Choose a plan"}
      <small>{standing === "ended" ? "Your boxes are paused and their files are kept." : "A plan opens in your browser. It starts when you finish the checkout there."}</small>
    </h4>
    {plans.map((plan) => (
      <Row key={plan.id} label={plan.name} note={describePlan(plan)}>
        <button
          type="button" className="pill" data-plan={plan.id} aria-label={`Choose ${plan.name}`} disabled={busy !== null}
          onClick={() => void act({ kind: "choose_plan", plan: plan.id })}
        >
          Choose
        </button>
      </Row>
    ))}
  </>
);

function Plan({ account, busy }: { account: CloudAccount; busy: Busy }) {
  const { boxes: { length }, quota, standing } = account;
  const isGood = standing === "good";
  const manage = () => void act({ kind: "manage_billing" });
  const note = noteOfPlan(account);
  return (
    <>
      <Row label={nameOfPlan(account)} note={isGood ? note : <span className="is-trouble">{note}</span>}>
        <button type="button" className={isGood ? "pill" : "pill is-solid"} data-action="cloud-billing" disabled={busy !== null} onClick={manage}>
          Manage billing
        </button>
        {isGood && nextPlan(account) && (
          <button type="button" className="pill" data-action="cloud-upgrade" aria-label="Upgrade the plan" disabled={busy !== null} onClick={manage}>
            Upgrade
          </button>
        )}
      </Row>
      {quota > 0 && (
        <>
          <Fact label="Boxes in use" value={quotaOf(account)} />
          <Meter label="Boxes in use" part={length} total={quota} kind={length >= quota ? "full" : undefined} />
        </>
      )}
    </>
  );
}

function BoxRow({ box, busy }: { box: CloudBox; busy: Busy }) {
  const [asks, setAsks] = useState(false);
  const { id, name, status, isHome, paymentDue } = box;
  const kind = status === "running" ? "on" : status === "failed" || paymentDue ? "ask" : undefined;
  return (
    <>
      <Row label={name} note={noteOfBox(box)}>
        <Status kind={kind}>{statusOf(box)}</Status>
        {status === "running" && !isHome && (
          <button type="button" className="pill" data-open-box={id} aria-label={`Open ${name}`} disabled={busy !== null} onClick={() => void act({ kind: "open_box", id })}>
            Open
          </button>
        )}
        <IconButton
          icon="more" label={`More for ${name}`} title="More" aria-haspopup="menu" disabled={busy !== null || status === "deleting"}
          onClick={(event) =>
            openMenu(event.currentTarget, [
              { label: "Restart", icon: "refresh", disabled: !canRestart(box), run: () => void act({ kind: "restart_box", id }) },
              ...(isHome ? [] : [{ label: "Delete", icon: "trash", danger: true, run: () => setAsks(true) } as const]),
            ], { side: "end", width: 170 })}
        />
      </Row>
      {asks && (
        <Sure
          confirm="Delete" busy={busy !== null} onCancel={() => setAsks(false)}
          onConfirm={() => {
            setAsks(false);
            void act({ kind: "delete_box", id });
          }}
        >
          Delete {name}? This deletes the box and every file on it. You cannot undo it.
        </Sure>
      )}
    </>
  );
}

function NewBox({ account, busy }: { account: CloudAccount; busy: Busy }) {
  const reason = whyNoBox(account);
  return (
    <Row label="New box" note={reason ?? "A Debian 13 computer, ready in a few minutes"}>
      <button
        type="button" className="pill" data-action="cloud-create" disabled={busy !== null || reason !== null}
        onClick={() => void act({ kind: "create_box", name: newBoxName(account.boxes) })}
      >
        Create box
      </button>
    </Row>
  );
}

function SignedIn({ account, busy }: { account: CloudAccount; busy: Busy }) {
  const subscribed = isSubscribed(account);
  return (
    <>
      <Who email={account.email} busy={busy} />
      {subscribed || account.standing === "on_hold" ? <Plan account={account} busy={busy} /> : <Plans account={account} busy={busy} />}
      {account.boxes.map((box) => <BoxRow key={box.id} box={box} busy={busy} />)}
      {subscribed && <NewBox account={account} busy={busy} />}
    </>
  );
}

const ABOUT = "A cloud box is a computer for your Bots that stays on when this one is off. Skydocked runs it for you.";

export function CloudPage() {
  const { view, trouble, away, busy } = useCloud();
  const problem = trouble ?? away;
  return (
    <Section title="Skydocked Cloud" about={view?.state === "signed_out" && ABOUT}>
      {problem ? <Tell kind="bad">{problem}</Tell> : !view && <Loading what="your account" />}
      {view?.state === "not_configured" && (
        <Tell>
          Skydocked Cloud is not set up on this computer. Put its address in <code>cloudUrl</code> in the config.json of agentd, then start agentd again.
        </Tell>
      )}
      {view?.state === "signed_out" && <SignIn busy={busy} />}
      {view?.state === "signed_in" && <SignedIn account={view.account} busy={busy} />}
      {isSimulated && <p className="s-about">Simulated. Nothing is sent or charged here, so do not type a real password.</p>}
    </Section>
  );
}
