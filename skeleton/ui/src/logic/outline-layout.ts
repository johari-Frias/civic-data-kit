/**
 * The building outline's geometry, copied from the reference HTML (design.md "Building outline", docs/design.md 6.2).
 * Pure data and one pure function, so property DS6 can check them.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
}

export interface Marker {
  cx: number;
  cy: number;
}

/** The home drawing, 350 by 150: fixed decoration with the reference's three markers. It takes no count. */
export const HOME_OUTLINE = {
  width: 350,
  height: 150,
  neighbours: [
    { x: 40, y: 70, width: 60, height: 72, rx: 8 },
    { x: 250, y: 50, width: 60, height: 92, rx: 8 },
  ] as const satisfies readonly Rect[],
  building: { x: 115, y: 14, width: 120, height: 128, rx: 12 } as const satisfies Rect,
  lines: "M115 46h120M115 78h120M115 110h120M155 14v128M195 14v128",
  ground: "M16 142h318",
  markers: [
    { cx: 135, cy: 62 },
    { cx: 175, cy: 94 },
    { cx: 215, cy: 62 },
  ] as const satisfies readonly Marker[],
  ringRadius: 11,
  dotRadius: 5,
} as const;

/** The report drawing, 104 by 140: two columns and four floors, so eight cells. */
export const REPORT_OUTLINE = {
  width: 104,
  height: 140,
  building: { x: 10, y: 6, width: 84, height: 128, rx: 10 } as const satisfies Rect,
  lines: "M10 38h84M10 70h84M10 102h84M52 6v128",
  /** Column edges (x 10 to 52 and 52 to 94) and floor edges (y 6, 38, 70, 102, 134). */
  columnEdges: [10, 52, 94] as const,
  floorEdges: [6, 38, 70, 102, 134] as const,
  ringRadius: 10,
  dotRadius: 4.5,
} as const;

/** The most markers the report drawing holds: one per cell. Above that, the text alternative carries the count (C35). */
export const MAX_MARKERS = 8;

/**
 * The fixed order of the cells, as (column, floor from the top). The first three are the reference's markers at
 * (31, 54), (73, 86) and (31, 118). Positions carry no meaning: they never say where a record is in the building.
 */
export const MARKER_ORDER: ReadonlyArray<readonly [column: 0 | 1, floor: 0 | 1 | 2 | 3]> = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 0],
  [0, 2],
  [1, 3],
  [0, 0],
  [1, 1],
];

/** The centre of a cell of the report drawing. */
export function cellCentre(column: number, floor: number): Marker {
  const { columnEdges: x, floorEdges: y } = REPORT_OUTLINE;
  return {
    cx: ((x[column] as number) + (x[column + 1] as number)) / 2,
    cy: ((y[floor] as number) + (y[floor + 1] as number)) / 2,
  };
}

/** A count from data, made safe to draw: a whole number, at least 0. Anything that is not a finite number is 0. */
export function openCountOf(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}

/** The markers of the report drawing for n open records: the first min(n, 8) cells of the fixed order. */
export function reportMarkers(n: number): Marker[] {
  return MARKER_ORDER.slice(0, Math.min(openCountOf(n), MAX_MARKERS)).map(([column, floor]) => cellCentre(column, floor));
}

/** Which text alternative the report drawing takes for n open records, and its values. */
export function outlineText(n: number): { key: "outline.none" | "outline.one" | "outline.some" | "outline.more"; params: { count: number; shown: number } } {
  const count = openCountOf(n);
  const shown = Math.min(count, MAX_MARKERS);
  const key = count === 0 ? "outline.none" : count === 1 ? "outline.one" : count <= MAX_MARKERS ? "outline.some" : "outline.more";
  return { key, params: { count, shown } };
}
