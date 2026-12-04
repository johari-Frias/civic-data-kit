"use client";
/**
 * The Method and sources screen (kit-ui design.md "Method and sources screen", S4): the report top bar, then one card
 * per section, in order: how the data is loaded, what severity means, the sources, and each city's terms of use. The
 * comparison section exists only with the `comparison` and `warehouse` switches on (requirement 11.5); its text comes
 * with the comparison statistic of spec 10 (kit-ui task 19.5), so until then a build with both switches on fails here
 * instead of shipping the screen without it.
 */
import type { Severity } from "@civic-data-kit/core";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Card } from "../components/card";
import { TextLink } from "../components/text-link";
import type { MessageKey } from "../messages/keys";
import { useUi } from "../provider";
import { checkAppWording, type AppMessages } from "./app-messages";
import { checkAppConfig, type AppConfig } from "./config";
import { useCities, type CityBundleJson } from "./data";
import { chooseCity } from "./home";
import { methodView, type MethodDataset, type MethodSeverity } from "./logic/method-view";
import { AppShell, METHOD_PATH, type ShellCity } from "./shell";

export interface MethodScreenProps {
  config: AppConfig;
  messages: AppMessages;
  bundles: readonly CityBundleJson[];
}

const LEVEL_NAME: Record<Severity, MessageKey> = {
  high: "severity.high",
  medium: "severity.medium",
  low: "severity.low",
  info: "severity.info",
  unknown: "severity.unknown",
};

const LEVEL_TEXT: Record<Severity, MessageKey> = {
  high: "screen.method.level.high",
  medium: "screen.method.level.medium",
  low: "screen.method.level.low",
  info: "screen.method.level.info",
  unknown: "screen.method.level.unknown",
};

const UPDATE_TEXT: Record<MethodDataset["expectedUpdate"], MessageKey> = {
  daily: "screen.method.update.daily",
  weekly: "screen.method.update.weekly",
  monthly: "screen.method.update.monthly",
  quarterly: "screen.method.update.quarterly",
  yearly: "screen.method.update.yearly",
  irregular: "screen.method.update.irregular",
};

const CARD_HEADING = "font-heading text-card-lg text-text";
const CITY_HEADING = "font-heading text-card text-text";
const DATASET_HEADING = "font-body text-body font-bold text-text";
const BODY = "font-body text-body text-text";
const LABEL = "font-body text-small font-bold text-text-muted";

function Pair({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className={LABEL}>{label}</dt>
      <dd className={BODY}>{children}</dd>
    </div>
  );
}

/** A card with its own heading, labelled by it. */
function Section({ heading, children }: { heading: string; children: ReactNode }): ReactNode {
  const id = useId();
  return (
    <Card as="section" padding={20} aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className={CARD_HEADING}>
        {heading}
      </h2>
      {children}
    </Card>
  );
}

function DatasetSeverity({ severity }: { severity: MethodSeverity }): ReactNode {
  const ui = useUi();
  if (severity.rule === "none") {
    return (
      <>
        <p className={BODY}>{ui.t("screen.method.severity.none", { level: ui.t("severity.unknown") })}</p>
        {severity.keepsLabel && <p className={BODY}>{ui.t("screen.method.severity.noneLabel")}</p>}
      </>
    );
  }
  return (
    <>
      <p className={BODY}>{ui.t("screen.method.severity.mapped")}</p>
      <dl className="flex flex-col gap-2">
        {severity.labels.map(({ label, level }) => (
          <Pair key={label} label={label}>
            {ui.t(LEVEL_NAME[level])}
          </Pair>
        ))}
        <Pair label={ui.t("screen.method.severity.other")}>{ui.t(LEVEL_NAME[severity.otherLevel])}</Pair>
      </dl>
    </>
  );
}

export function MethodScreen({ config: rawConfig, messages: rawMessages, bundles }: MethodScreenProps): ReactNode {
  const ui = useUi();
  // Checked while `next build` prerenders the page, so an invalid configuration or wording fails the build.
  const config = useMemo(() => checkAppConfig(rawConfig), [rawConfig]);
  const messages = useMemo(() => checkAppWording(config, rawMessages), [config, rawMessages]);
  const live = useCities(bundles);
  const view = useMemo(() => methodView(live, { config, messages, locale: ui.locale }), [live, config, messages, ui.locale]);
  const cities = useMemo<ShellCity[]>(() => view.cities.map((c) => ({ key: c.key, name: c.name, terms: c.terms })), [view]);
  // The back button returns to Home with the city of the address's ?city=, read in the browser (kit-ui K3).
  const [city, setCity] = useState<ShellCity | undefined>(cities[0]);
  useEffect(() => setCity(chooseCity(cities, window.location.search)), [cities]);
  // After the last hook, so the hooks run in the same order on every render.
  if (view.comparison) {
    throw new Error("The comparison and warehouse switches are on, but the Method and sources screen has no comparison section until kit-ui task 19.5 adds it with the comparison statistic of spec 10.");
  }

  return (
    <AppShell variant="screen" config={config} messages={messages} path={METHOD_PATH} title={ui.t("screen.method.title")} {...(city === undefined ? {} : { city })}>
      <Section heading={ui.t("screen.method.loading.heading")}>
        <p className={BODY}>{ui.t("screen.method.loading.live")}</p>
        <p className={BODY}>{ui.t("screen.method.loading.snapshot")}</p>
        <p className={BODY}>{ui.t("screen.method.loading.incomplete")}</p>
        <p className={BODY}>{ui.t("screen.method.loading.stale")}</p>
      </Section>

      <Section heading={ui.t("screen.method.severity.heading")}>
        <p className={BODY}>{ui.t("screen.method.severity.intro")}</p>
        <dl className="flex flex-col gap-2">
          {view.levels.map((level) => (
            <Pair key={level} label={ui.t(LEVEL_NAME[level])}>
              {ui.t(LEVEL_TEXT[level])}
            </Pair>
          ))}
        </dl>
        {view.cities.map((c) => (
          <section key={c.key} className="flex flex-col gap-3 border-t border-line pt-3" data-city={c.key}>
            <h3 className={CITY_HEADING}>{c.name}</h3>
            {c.datasets.map((d) => (
              <div key={d.datasetKey} className="flex flex-col gap-2" data-dataset={d.datasetKey}>
                <h4 className={DATASET_HEADING}>{d.name}</h4>
                <DatasetSeverity severity={d.severity} />
              </div>
            ))}
          </section>
        ))}
      </Section>

      <Section heading={ui.t("screen.method.sources.heading")}>
        {view.cities.map((c, i) => (
          <section key={c.key} className={i === 0 ? "flex flex-col gap-3" : "flex flex-col gap-3 border-t border-line pt-3"} data-city={c.key}>
            <h3 className={CITY_HEADING}>{c.name}</h3>
            {c.datasets.map((d) => (
              <div key={d.datasetKey} className="flex flex-col gap-2" data-dataset={d.datasetKey}>
                <h4 className={DATASET_HEADING}>{d.name}</h4>
                <dl className="flex flex-col gap-2">
                  <Pair label={ui.t("screen.method.sources.update")}>{ui.t(UPDATE_TEXT[d.expectedUpdate])}</Pair>
                  <Pair label={ui.t("screen.method.sources.stale")}>{ui.t("screen.method.sources.staleDays", { count: d.staleAfterDays })}</Pair>
                  <Pair label={ui.t("screen.method.sources.firstYear")}>
                    <span className="font-mono text-mono">{String(d.firstYear)}</span>
                  </Pair>
                </dl>
                <TextLink kind="action" href={d.landingUrl}>
                  {ui.t("screen.sources.cityPage")}
                </TextLink>
                {d.notice !== undefined && (
                  <div className="flex flex-col gap-1 rounded-input bg-inset p-3">
                    <p className={LABEL}>{ui.t("record.cityWrote")}</p>
                    <p className="font-body text-official text-text">{d.notice}</p>
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
      </Section>

      <Section heading={ui.t("screen.method.terms.heading")}>
        {view.cities.map((c, i) => (
          <section key={c.key} className={i === 0 ? "flex flex-col gap-2" : "flex flex-col gap-2 border-t border-line pt-3"} data-city={c.key}>
            <h3 className={CITY_HEADING}>{c.name}</h3>
            <p className="font-body text-small text-text">{ui.t("footer.cityDisclaimer", { disclaimer: c.terms.disclaimer })}</p>
            <TextLink kind="action" href={c.terms.url}>
              {ui.t("footer.cityTerms", { city: c.name })}
            </TextLink>
          </section>
        ))}
      </Section>
    </AppShell>
  );
}
