import type { Meta, StoryObj } from "@storybook/react-vite";
import { measure, measureNotRequired, readTokens, type Theme } from "../scripts/contrast-core";
import { DESIGNED_ICONS, ICONS, Icon, NEW_ICONS } from "../src/icons";
import tokensCss from "../src/styles/tokens.css?raw";

/**
 * The foundations: every colour token with its measured contrast, every type style and every icon. The ratios are
 * measured from tokens.css when the story renders, so they always show what ships.
 */

const TYPE_STYLES: Array<{ name: string; className: string; font: string; spec: string }> = [
  { name: "headline", className: "font-heading text-headline", font: "Nunito 800", spec: "32 px / 1.1" },
  { name: "address", className: "font-heading text-address", font: "Nunito 800", spec: "26 px / 1.1" },
  { name: "sentence", className: "font-heading text-sentence", font: "Nunito 800", spec: "26 px / 1.15" },
  { name: "section", className: "font-heading text-section", font: "Nunito 800", spec: "20 px / 1.3" },
  { name: "card-lg", className: "font-heading text-card-lg", font: "Nunito 800", spec: "18 px / 1.3" },
  { name: "card", className: "font-heading type-card", font: "Nunito 800", spec: "16 px / 1.35" },
  { name: "record", className: "font-heading text-record", font: "Nunito 800", spec: "17 px / 1.3" },
  { name: "intro", className: "font-body text-intro", font: "DM Sans 400", spec: "16 px / 1.5" },
  { name: "body", className: "font-body text-body", font: "DM Sans 400", spec: "15 px / 1.5" },
  { name: "button", className: "font-body text-button", font: "DM Sans 700", spec: "17 px" },
  { name: "link", className: "font-body type-link", font: "DM Sans 700", spec: "14 px" },
  { name: "chip", className: "font-body text-chip", font: "DM Sans 700", spec: "13 px" },
  { name: "small", className: "font-body text-small", font: "DM Sans 400", spec: "13 px / 1.5" },
  { name: "fresh", className: "font-body text-fresh", font: "DM Sans 500", spec: "13 px / 1.4" },
  { name: "mono", className: "font-mono text-mono", font: "JetBrains Mono 400", spec: "12 px / 1.4" },
];

const ratio = (n: number): string => n.toFixed(2);

function Foundations({ theme }: { theme: Theme }): React.ReactNode {
  const tokens = { light: readTokens(tokensCss, "light"), dark: readTokens(tokensCss, "dark") };
  const required = measure(tokens);
  const notRequired = measureNotRequired(tokens);
  const names = Object.keys(tokens[theme]);
  return (
    <div lang="en" className="flex flex-col gap-6">
      <section aria-labelledby="f-tokens" className="rounded-card bg-card p-5">
        <h2 id="f-tokens" className="font-heading text-section">
          Colour tokens ({theme} theme)
        </h2>
        <ul className="mt-3 grid grid-cols-1 gap-2">
          {names.map((name) => (
            <li key={name} className="flex items-center gap-3 text-small">
              <span aria-hidden="true" className="inline-block size-8 shrink-0 rounded-input border-2 border-line" style={{ background: `var(--${name})` }} />
              <span className="font-mono text-mono">--{name}</span>
              <span className="font-mono text-mono text-text-muted">{tokens[theme][name]}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="f-pairs" className="rounded-card bg-card p-5">
        <h2 id="f-pairs" className="font-heading text-section">
          Required pairs ({theme} theme)
        </h2>
        <table aria-labelledby="f-pairs" className="mt-3 w-full text-left text-small">
          <thead>
            <tr>
              <th scope="col">Pair</th>
              <th scope="col">Sample</th>
              <th scope="col">Minimum</th>
              <th scope="col">Measured</th>
            </tr>
          </thead>
          <tbody>
            {required.map((m) => (
              <tr key={m.id}>
                <th scope="row" className="py-1 pr-2 font-normal">
                  {m.id} {m.fg} on {m.bg}
                </th>
                <td className="py-1 pr-2">
                  {m.min >= 4.5 ? (
                    <span aria-hidden="true" className="inline-block rounded-input px-2 font-mono text-mono" style={{ color: `var(--${m.fg})`, background: `var(--${m.bg})` }}>
                      Aa
                    </span>
                  ) : (
                    // A 3:1 pair is for edges, rings and graphics, not text, so it is drawn as a shape.
                    <span aria-hidden="true" className="inline-block h-5 w-10 rounded-input" style={{ border: `2px solid var(--${m.fg})`, background: `var(--${m.bg})` }} />
                  )}
                </td>
                <td className="py-1 pr-2 font-mono text-mono">{m.min}:1</td>
                <td className="py-1 font-mono text-mono">{ratio(m[theme])}:1</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="f-notreq" className="rounded-card bg-card p-5">
        <h2 id="f-notreq" className="font-heading text-section">
          Measured, not required ({theme} theme)
        </h2>
        <ul className="mt-3 flex flex-col gap-1 text-small">
          {notRequired.map((m) => (
            <li key={`${m.fg}-${m.bg}`}>
              <span className="font-mono text-mono">
                {m.fg} on {m.bg}: {ratio(m[theme])}:1.
              </span>{" "}
              <span className="text-text-muted">{m.why}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="f-icons" className="rounded-card bg-card p-5">
        <h2 id="f-icons" className="font-heading text-section">
          Icons
        </h2>
        {[
          { title: "Designed (reference HTML)", list: DESIGNED_ICONS },
          { title: "New (N24, waiting for the maintainer's review)", list: NEW_ICONS },
        ].map((group) => (
          <div key={group.title} className="mt-3">
            <h3 className="font-heading type-card">{group.title}</h3>
            <ul className="mt-2 grid grid-cols-3 gap-3">
              {group.list.map((name) => (
                <li key={name} className="flex flex-col items-center gap-1 rounded-input bg-inset p-3 text-text">
                  <Icon name={name} size={24} />
                  <span className="font-mono text-mono text-text-muted">
                    {name} {ICONS[name].stroke}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section aria-labelledby="f-type" className="rounded-card bg-card p-5">
        <h2 id="f-type" className="font-heading text-section">
          Type styles
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          {TYPE_STYLES.map((s) => (
            <li key={s.name}>
              <p className={s.className}>The quick brown fox</p>
              <p className="font-mono text-mono text-text-muted">
                {s.name}: {s.font}, {s.spec}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

const meta = {
  title: "Foundations/Tokens and type",
  render: (_args, context) => <Foundations theme={context.globals.theme === "dark" ? "dark" : "light"} />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const TokensAndType: Story = {};
