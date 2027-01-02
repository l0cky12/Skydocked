import { useState } from "react";
import { EFFORT_NAMES, modelsOf, type Model } from "../../core/providers/catalog";
import type { Overview } from "../../core/providers/types";
import { toggleModel, useDisabledModels } from "../../ui/models";
import type { ProviderGroup } from "./provider-entries";
import { Finder, None } from "./setting-parts";
import { Fact, Section, SwitchRow } from "./setting-rows";

const PLAN_PAGES: Readonly<Partial<Record<string, string>>> = {
  openai: "https://chatgpt.com/pricing/",
  anthropic: "https://claude.com/pricing",
  "github-copilot": "https://github.com/features/copilot/plans",
};
const PRICE_PAGES: Readonly<Partial<Record<string, string>>> = {
  openai: "https://openai.com/api/pricing/",
  anthropic: "https://platform.claude.com/docs/en/about-claude/pricing",
  gemini: "https://ai.google.dev/gemini-api/docs/pricing",
  openrouter: "https://openrouter.ai/models",
  zai: "https://docs.z.ai/guides/overview/pricing",
  minimax: "https://platform.minimax.io/docs/pricing/overview",
};

const FILTER_FROM = 3;

const price = (amount: number) => amount.toFixed(Math.round(amount * 1000) % 10 ? 3 : 2);
function costOf({ rates, provider }: Model) {
  if (rates) return `$${price(rates.input)} input, $${price(rates.output)} output per 1M tokens (USD)`;
  return provider === "ollama" ? "Runs on your computer, no charge" : "No price known. Check your provider’s billing page.";
}

const PageLink = ({ href, children }: { href: string; children: string }) => <a className="pill" href={href} target="_blank" rel="noreferrer noopener">{children}</a>;

export function Models({ group: { brand, entries }, overview }: { group: ProviderGroup; overview: Overview }) {
  const disabled = useDisabledModels();
  const [query, setQuery] = useState("");
  const models = modelsOf(overview).filter(({ provider }) => entries.some((entry) => entry.provider === provider));
  const wanted = query.trim().toLowerCase();
  const shown = models.filter((model) => `${model.name} ${model.selection?.model ?? ""}`.toLowerCase().includes(wanted));
  const parts = entries.flatMap(({ provider, cli, name }) => {
    const own = shown.filter((model) => model.provider === provider);
    return own.length ? [{ provider, title: cli ? name : "API key", own }] : [];
  });
  const configured = models.find(({ isConfigured }) => isConfigured);
  const { effort } = overview.configured;
  const plans = PLAN_PAGES[brand.id];
  const prices = PRICE_PAGES[brand.id];
  return (
    <Section title="Models" about="Models that are on show up in the model picker. Prices are standard API rates. A plan has its own limits.">
      {configured && <Fact label="Set in config.json" value={`${configured.name}${effort ? `, ${EFFORT_NAMES[effort].toLowerCase()} effort` : ""}`} />}
      {models.length >= FILTER_FROM && <div className="s-bar"><Finder label="Filter models" value={query} onType={setQuery} /></div>}
      {parts.map(({ provider, title, own }) => (
        <div key={provider} className="provider-models">
          {parts.length > 1 && <h4 className="s-group">{title}</h4>}
          {own.map((model) => (
            <SwitchRow key={model.key} label={model.name} note={costOf(model)} on={!disabled.includes(model.key)} data={{ "data-model-switch": model.key }} onToggle={() => toggleModel(model.key)} />
          ))}
        </div>
      ))}
      {!shown.length && <None>{models.length ? "No matching models" : "No models yet. They show up here when the default account works."}</None>}
      {(plans || prices) && <div className="s-under">
        {plans && <PageLink href={plans}>See plan prices</PageLink>}
        {prices && <PageLink href={prices}>See API prices</PageLink>}
      </div>}
    </Section>
  );
}
