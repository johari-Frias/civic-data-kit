"use client";
import type { ReactNode } from "react";
import { HOME_OUTLINE, REPORT_OUTLINE, outlineText, reportMarkers, type Marker } from "../logic/outline-layout";
import { useUi } from "../provider";

export type BuildingOutlineProps =
  | { variant: "home" }
  | {
      variant: "report";
      /** The number of open records. The drawing marks up to 8 of them; the text alternative states the full number. */
      openCount: number;
      /** The main building's fill: `outline-fill` on the page, `outline-fill-card` on a card (requirement 7.6). */
      surface: "page" | "card";
    };

function Markers({ markers, ring, dot }: { markers: readonly Marker[]; ring: number; dot: number }): ReactNode {
  return markers.map(({ cx, cy }) => (
    <g key={`${cx}-${cy}`} data-marker="">
      <circle cx={cx} cy={cy} r={ring} strokeWidth={1.5} className="fill-none stroke-marker-ring" />
      <circle cx={cx} cy={cy} r={dot} className="fill-marker" />
    </g>
  ));
}

/**
 * The signature drawing (design.md 6.2). The home version is decoration and hidden from screen readers. The report
 * version marks one cell per open record, up to 8, in a fixed order that carries no meaning, and has a text
 * alternative that states the number (requirements 7.1 to 7.7, property DS6). No text near the drawing says where a
 * record is in the building.
 */
export function BuildingOutline(props: BuildingOutlineProps): ReactNode {
  const ui = useUi();
  if (props.variant === "home") {
    const h = HOME_OUTLINE;
    // Drawn at 350 by 150 in the 390 px column; in a narrower column it scales down with the column's width (reflow).
    return (
      <svg
        viewBox={`0 0 ${h.width} ${h.height}`}
        width={h.width}
        height={h.height}
        aria-hidden="true"
        fill="none"
        focusable="false"
        className="block h-auto w-full max-w-[350px] shrink-0"
      >
        {h.neighbours.map((r) => (
          <rect key={r.x} x={r.x} y={r.y} width={r.width} height={r.height} rx={r.rx} strokeWidth={1.5} className="fill-ground stroke-outline-far" />
        ))}
        <rect {...h.building} strokeWidth={2} className="fill-outline-fill stroke-outline" />
        <path d={h.lines} strokeWidth={1.5} strokeLinecap="round" className="fill-none stroke-outline-inner" />
        <path d={h.ground} strokeWidth={2} strokeLinecap="round" className="fill-none stroke-outline-ground" />
        <Markers markers={h.markers} ring={h.ringRadius} dot={h.dotRadius} />
      </svg>
    );
  }
  const r = REPORT_OUTLINE;
  const { key, params } = outlineText(props.openCount);
  return (
    <svg
      viewBox={`0 0 ${r.width} ${r.height}`}
      width={r.width}
      height={r.height}
      role="img"
      aria-label={ui.t(key, params)}
      fill="none"
      focusable="false"
      className="block shrink-0"
    >
      <rect
        {...r.building}
        strokeWidth={2}
        className={`${props.surface === "card" ? "fill-outline-fill-card" : "fill-outline-fill"} stroke-outline`}
      />
      <path d={r.lines} strokeWidth={1.5} strokeLinecap="round" className="fill-none stroke-outline-inner" />
      <Markers markers={reportMarkers(props.openCount)} ring={r.ringRadius} dot={r.dotRadius} />
    </svg>
  );
}
