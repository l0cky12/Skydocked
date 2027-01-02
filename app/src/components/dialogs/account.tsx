import { useState } from "react";
import { startOver } from "../../ui/actions";
import { build } from "../../ui/build";
import { mode } from "../../ui/session";
import { CloudPage } from "../cloud-subscription/CloudPage";
import { CloudNetwork } from "./cloud-network";
import { HomeAccount, HomePage, SyncWay } from "./home-settings";
import { Page, Sure, useDeep } from "./setting-parts";
import { Row, Section } from "./setting-rows";
import type { PageProps } from "./settings";

/** What `find` calls the Skydocked Home sign-in inside Account. */
export const HOME = "home";

function StartOver() {
  const [asks, setAsks] = useState(false);
  return (
    <Section title="Start over">
      <Row label="Delete everything" note={build.reset.note}>
        <button type="button" className="pill" data-action="start-over" onClick={() => setAsks(true)}>Start over</button>
      </Row>
      {asks && (
        <Sure
          confirm="Delete and start over" onCancel={() => setAsks(false)}
          onConfirm={() => {
            setAsks(false);
            void startOver();
          }}
        >
          {build.reset.text}
        </Sure>
      )}
    </Section>
  );
}

function LocalAccount({ find }: PageProps) {
  const { deep, open, leave } = useDeep<typeof HOME>(build.desktopSettings && find === HOME ? HOME : undefined);
  if (deep) return <HomePage back={leave} />;
  return (
    <Page title="Account">
      <CloudPage />
      <CloudNetwork />
      {build.desktopSettings && <SyncWay to={HOME} open={() => open(HOME)} />}
      <StartOver />
    </Page>
  );
}

export const Account = (props: PageProps) =>
  mode.kind === "home" ? <Page title="Account"><HomeAccount /><CloudNetwork /></Page> : <LocalAccount {...props} />;
