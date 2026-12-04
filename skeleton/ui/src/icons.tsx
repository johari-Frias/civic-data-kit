"use client";
import type { ReactNode } from "react";

/**
 * The icon set (design.md "Icons"). Line icons on a 24 by 24 grid, no fill, `currentColor` stroke, round caps and
 * joins. The nine designed icons copy their paths and stroke widths from the reference HTML (docs/design-reference).
 * The new icons of N24 are drawn on the same grid with the same caps and joins: stroke 2, and 2.25 for the check,
 * like the check inside the designed circled check.
 */
export interface IconShape {
  /** Stroke width in grid units. */
  stroke: 2 | 2.25;
  /** SVG children, in grid coordinates. */
  shapes: ReadonlyArray<{ path: string } | { circle: { cx: number; cy: number; r: number } } | { rect: { x: number; y: number; width: number; height: number; rx: number } }>;
}

export const ICONS = {
  // Designed (docs/design.md section 6.1, paths from the reference HTML)
  house: { stroke: 2, shapes: [{ path: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" }] },
  "map-pin": { stroke: 2, shapes: [{ path: "M12 21s7-6.1 7-11a7 7 0 0 0-14 0c0 4.9 7 11 7 11z" }, { circle: { cx: 12, cy: 10, r: 2.5 } }] },
  "chevron-down": { stroke: 2, shapes: [{ path: "M6 9l6 6 6-6" }] },
  "arrow-right": { stroke: 2.25, shapes: [{ path: "M5 12h14M13 6l6 6-6 6" }] },
  "arrow-left": { stroke: 2.25, shapes: [{ path: "M19 12H5M11 6l-6 6 6 6" }] },
  share: { stroke: 2, shapes: [{ path: "M12 15V4M8 7.5L12 4l4 3.5M6 12v7h12v-7" }] },
  "circled-check": { stroke: 2.25, shapes: [{ circle: { cx: 12, cy: 12, r: 9 } }, { path: "M8 12.5l2.8 2.8L16 9.5" }] },
  speech: { stroke: 2, shapes: [{ path: "M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" }] },
  "arrow-up-right": { stroke: 2.25, shapes: [{ path: "M7 17L17 7M9 7h8v8" }] },
  // New (N24), built in the approved look under decision 013, waiting for the maintainer's review
  alert: { stroke: 2, shapes: [{ circle: { cx: 12, cy: 12, r: 9 } }, { path: "M12 7.5v5.5M12 16.5h.01" }] },
  clock: { stroke: 2, shapes: [{ circle: { cx: 12, cy: 12, r: 9 } }, { path: "M12 7v5l3.5 2" }] },
  archive: { stroke: 2, shapes: [{ rect: { x: 3.5, y: 4.5, width: 17, height: 4.5, rx: 1 } }, { path: "M5 9v9.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" }] },
  "cloud-off": {
    stroke: 2,
    shapes: [{ path: "M7.5 18H17a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.5 4.25 4.25 0 0 0 7.5 18z" }, { path: "M4 4l16 16" }],
  },
  info: { stroke: 2, shapes: [{ circle: { cx: 12, cy: 12, r: 9 } }, { path: "M12 11v5.5M12 7.5h.01" }] },
  close: { stroke: 2, shapes: [{ path: "M6 6l12 12M18 6L6 18" }] },
  check: { stroke: 2.25, shapes: [{ path: "M5 12.5l4.5 4.5L19 7.5" }] },
  sun: {
    stroke: 2,
    shapes: [
      { circle: { cx: 12, cy: 12, r: 4 } },
      { path: "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" },
    ],
  },
  moon: { stroke: 2, shapes: [{ path: "M20 14.5A8 8 0 1 1 9.5 4a9 9 0 0 0 10.5 10.5z" }] },
  phone: { stroke: 2, shapes: [{ rect: { x: 7, y: 3, width: 10, height: 18, rx: 2 } }, { path: "M11 17.5h2" }] },
} as const satisfies Record<string, IconShape>;

export type IconName = keyof typeof ICONS;

/** The names of the icons the reference screens use, and of the new icons of N24. */
export const DESIGNED_ICONS: readonly IconName[] = ["house", "map-pin", "chevron-down", "arrow-right", "arrow-left", "share", "circled-check", "speech", "arrow-up-right"];
export const NEW_ICONS: readonly IconName[] = ["alert", "clock", "archive", "cloud-off", "info", "close", "check", "sun", "moon", "phone"];

export interface IconProps {
  name: IconName;
  /** Width and height in CSS pixels. */
  size?: number;
  /**
   * The icon's accessible name, only when the icon is the only thing that tells its meaning. Without it the icon is
   * hidden from screen readers, because the text beside it says what it means (requirement 5.7).
   */
  label?: string;
  className?: string;
}

export function Icon({ name, size = 24, label, className }: IconProps): ReactNode {
  const icon: IconShape = ICONS[name];
  const named = label !== undefined && label !== "";
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={icon.stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      className={["shrink-0", className].filter(Boolean).join(" ")}
      {...(named ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {icon.shapes.map((shape, i) =>
        "path" in shape ? (
          <path key={i} d={shape.path} />
        ) : "circle" in shape ? (
          <circle key={i} cx={shape.circle.cx} cy={shape.circle.cy} r={shape.circle.r} />
        ) : (
          <rect key={i} x={shape.rect.x} y={shape.rect.y} width={shape.rect.width} height={shape.rect.height} rx={shape.rect.rx} />
        ),
      )}
    </svg>
  );
}
