import { build } from "../../ui/build";
import { mode } from "../../ui/session";
import { CloudPage } from "../cloud-subscription/CloudPage";
import { confirmReset } from "./bot-dialogs";
import { HomePage, HomeSettings, SharedWorkspaceLink } from "./home-settings";
import { CloudNetwork } from "./permissions";
import { Page } from "./setting-parts";
import { Row, Section } from "./setting-rows";
import type { PageProps } from "./settings";

/** What `find` calls the Skydocked Home sign-in inside Account. */
export const HOME = "home";

const LocalAccount = ({ go }: PageProps) => (
  <Page title="Account">
    <CloudPage />
    <CloudNetwork />
    {build.desktopSettings && <SharedWorkspaceLink open={() => go("account", HOME)} />}
    <Section>
      <Row label={build.reset.label} note={build.reset.note}>
        <button className="pill is-quiet" onClick={confirmReset}>
          Reset
        </button>
      </Row>
    </Section>
  </Page>
);

export function Account({ go, find }: PageProps) {
  if (mode.kind === "home") return <Page title="Account"><HomeSettings /><CloudNetwork /></Page>;
  return build.desktopSettings && find === HOME ? <HomePage back={() => go("account")} /> : <LocalAccount go={go} />;
}

