import type { MowingMapScene } from "./mowing-map-logic.ts";

/** Garden shapes in the map's own pixels, and what a tap on them selects. */
export type GardenAreaKind = "lawn" | "edge" | "spot";
export type GardenPoint = [number, number];
export type GardenArea = {
  key: string;
  kind: GardenAreaKind;
  /** Zone or spot ID, or the edge's [zone, contour] pair. */
  id: number | [number, number];
  /** Empty when the mower has no name for it. */
  name: string;
  number: number;
  area?: number;
  label: GardenPoint;
  points: GardenPoint[];
};
export type GardenGeometry = {
  areas: GardenArea[];
  forbidden: GardenPoint[][];
  paths: GardenPoint[][];
  dock?: GardenPoint;
};
export type GardenZoneSettings = { height?: number; direction?: number; stripeAngle?: number };
/** Settings by zone ID; "all" when one record covers the whole garden. */
export type GardenSettings = Record<string, GardenZoneSettings>;

/** What the card needs to know about the map it is showing. */
export type GardenMap = {
  mapIndex: number;
  rotation: number;
  width: number;
  height: number;
  settings: GardenSettings;
  geometry: GardenGeometry;
};

const MAX_POINTS = 100_000;

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const positive = (value: unknown): number | undefined => finite(value) && value > 0 ? value : undefined;

/** The integration's shape list; malformed shapes are skipped, a malformed document is refused. */
export function readGardenGeometry(value: unknown): GardenGeometry {
  const data = record(value);
  if (data.schema_version !== 1 || !Array.isArray(data.zones)) throw new Error("Invalid garden geometry");
  let budget = MAX_POINTS;
  const point = (raw: unknown): GardenPoint | undefined =>
    Array.isArray(raw) && raw.length === 2 && finite(raw[0]) && finite(raw[1]) ? [raw[0], raw[1]] : undefined;
  const points = (raw: unknown, minimum: number): GardenPoint[] | undefined => {
    if (!Array.isArray(raw) || raw.length < minimum || raw.length > budget) return undefined;
    const result = raw.map(point);
    if (result.some((entry) => !entry)) return undefined;
    budget -= raw.length;
    return result as GardenPoint[];
  };
  const list = (raw: unknown): unknown[] => Array.isArray(raw) ? raw : [];
  const shapes = (raw: unknown, minimum: number) =>
    list(raw).flatMap((entry) => { const shape = points(entry, minimum); return shape ? [shape] : []; });
  const areas = (raw: unknown, kind: "lawn" | "spot"): GardenArea[] => list(raw).flatMap((entry) => {
    const shape = record(entry), outline = points(shape.points, 3), label = point(shape.label);
    if (!outline || !label || !Number.isInteger(shape.id) || (shape.id as number) < 0) return [];
    const id = shape.id as number;
    return [{
      key: `${kind}:${id}`, kind, id, number: id, label, points: outline,
      name: typeof shape.name === "string" ? shape.name.trim().slice(0, 64) : "",
      area: positive(shape.area),
    }];
  });
  const lawns = areas(data.zones, "lawn");
  // Only a lawn's outer edge (contour 0) is offered, as when tapping lawns in the mower's app.
  const edges = list(data.contours).flatMap((entry): GardenArea[] => {
    const shape = record(entry), id = Array.isArray(shape.id) ? shape.id : [];
    const lawn = lawns.find((candidate) => candidate.id === id[0]);
    const outline = lawn && id.length === 2 && id[1] === 0 ? points(shape.points, 3) : undefined;
    return lawn && outline ? [{
      key: `edge:${id[0]}`, kind: "edge", id: [id[0], 0], number: lawn.number,
      name: lawn.name, label: lawn.label, points: outline,
    }] : [];
  });
  return {
    areas: [...lawns, ...edges, ...areas(data.spots, "spot")],
    forbidden: shapes(data.forbidden, 3),
    paths: shapes(data.paths, 2),
    dock: point(data.dock),
  };
}

export function readGardenSettings(value: unknown): GardenSettings {
  const settings: GardenSettings = {};
  for (const [zone, raw] of Object.entries(record(value)).slice(0, 256)) {
    if (zone !== "all" && !/^\d+$/.test(zone)) continue;
    const entry = record(raw);
    settings[zone] = {
      height: positive(entry.height_cm),
      direction: finite(entry.direction) ? entry.direction : undefined,
      stripeAngle: finite(entry.stripe_angle) ? entry.stripe_angle : undefined,
    };
  }
  return settings;
}

export function geometryPath(value: unknown, path: string, revision: string): string | null {
  return value === `${path}/geometry/${revision}` ? value as string : null;
}

export function zoneSettings(settings: GardenSettings, zone: number): GardenZoneSettings | undefined {
  return settings.all ?? settings[String(zone)];
}

/** Areas the mower accepts right now. Its own ID lists decide; a map can briefly be older or newer. */
export function selectableAreas(
  geometry: GardenGeometry, kind: GardenAreaKind, attributes: Record<string, unknown>,
): GardenArea[] {
  const raw = attributes[{ lawn: "available_zone_ids", edge: "available_contour_ids", spot: "available_spot_ids" }[kind]];
  const available = new Set((Array.isArray(raw) ? raw : []).map((id) => String(id)));
  return geometry.areas.filter((area) => area.kind === kind && available.has(String(area.id)));
}

export type GardenTarget = { areas: GardenArea[]; whole: boolean };

/** Whether the map shows every lawn the mower would mow. An outline can be missing. */
export function everyLawnDrawn(areas: GardenArea[], attributes: Record<string, unknown>): boolean {
  if (areas[0]?.kind !== "lawn") return true;
  const ids = attributes.available_zone_ids;
  return !Array.isArray(ids) || new Set(ids.map(String)).size <= areas.length;
}

/**
 * The chosen areas, or every lawn or edge when none is chosen. Spots are always an
 * explicit choice, and so are the drawn lawns while another one is missing from the map.
 */
export function gardenTarget(areas: GardenArea[], chosen: ReadonlySet<string>, complete = true): GardenTarget {
  const picked = areas.filter((area) => chosen.has(area.key));
  const everything = areas.length > 0 && areas[0].kind !== "spot";
  if (everything && (!picked.length || complete && picked.length === areas.length)) return { areas, whole: true };
  return { areas: picked, whole: false };
}

/**
 * The choice after a tap. Choosing every lawn shows as the whole garden, so the next
 * tap picks one lawn again. The choice itself is kept, so a lawn that appears later is
 * not added to it, and one that is briefly unavailable is not dropped.
 */
export function toggleArea(
  areas: GardenArea[], chosen: ReadonlySet<string>, key: string, complete = true,
): ReadonlySet<string> {
  if (gardenTarget(areas, chosen, complete).whole && areas.some((area) => chosen.has(area.key))) return new Set([key]);
  const next = new Set(chosen);
  if (!next.delete(key)) next.add(key);
  return next;
}

/** Size of the target; a partial sum would understate the job. */
export function targetArea(areas: GardenArea[]): number | undefined {
  if (!areas.length || areas.some((area) => area.area === undefined)) return undefined;
  return areas.reduce((sum, area) => sum + (area.area ?? 0), 0);
}

/** One height and direction when the target's lawns agree, otherwise "mixed". */
export function targetSettings(
  settings: GardenSettings, areas: GardenArea[],
): GardenZoneSettings | "mixed" | undefined {
  if (settings.all) return settings.all;
  const all = areas.filter((area) => area.kind !== "spot").map((area) => settings[String(area.number)]);
  if (!all.length || !all[0]) return undefined;
  return all.every((entry) => entry?.height === all[0].height && entry?.direction === all[0].direction)
    ? all[0] : "mixed";
}

export type GardenStart = { domain: string; service: string; data: Record<string, unknown> };

/** The action for an explicit choice; the whole garden uses the mower's own all-area start instead. */
export function gardenStart(entityId: string, target: GardenTarget): GardenStart | undefined {
  const kind = target.areas[0]?.kind;
  if (!kind || (kind === "lawn" && target.whole)) return undefined;
  const ids = target.areas.map((area) => area.id);
  const [service, field] = {
    lawn: ["start_zone_mowing", "zone_ids"],
    edge: ["start_edge_mowing", "contour_ids"],
    spot: ["start_spot_mowing", "spot_ids"],
  }[kind];
  return { domain: "dreame_lawn_mower", service, data: { entity_id: entityId, [field]: ids } };
}

export type GardenStage = "idle" | "running" | "resumable";

/** A paused or interrupted run is continued, never silently replaced by another choice. */
export function gardenStage(state: string, attributes: Record<string, unknown>): GardenStage {
  if (["mowing", "returning"].includes(state)) return "running";
  return state === "paused" || attributes.task_resumable === true ? "resumable" : "idle";
}

/** Names of what will be mowed: two in full, then a count. */
export function targetNames(names: string[], locale: string): string {
  const shown = names.slice(0, 2);
  const rest = names.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} +${rest}`;
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(shown);
}

export function duration(minutes: number, locale: string): string {
  const total = Math.max(1, Math.round(minutes));
  const part = (value: number, unit: "hour" | "minute") =>
    new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short" }).format(value);
  const hours = Math.floor(total / 60), rest = total % 60;
  return [hours ? part(hours, "hour") : "", rest || !hours ? part(rest, "minute") : ""].filter(Boolean).join(" ");
}

type LabelBox = { x: number; y: number; width: number; height: number };

/** Moves a name a little to the left when it only just touches the map buttons in the corner. */
export function besideTools(label: LabelBox, tools: LabelBox, limit = 24): number {
  if (Math.abs(label.y - tools.y) >= (label.height + tools.height) / 2) return label.x;
  const x = Math.min(label.x, tools.x - (tools.width + label.width) / 2);
  return label.x - x <= limit && x - label.width / 2 >= 0 ? x : label.x;
}

/**
 * Which name buttons fit without covering each other, larger areas first. The
 * rest stay reachable by tapping the shape or with the keyboard.
 */
export function fittingLabels(
  labels: ReadonlyArray<{ x: number; y: number; width: number; height: number; weight: number }>,
  size: { width: number; height: number },
): boolean[] {
  const shown: number[] = [];
  const result = labels.map(() => false);
  for (const index of labels.map((_, i) => i).sort((a, b) => labels[b].weight - labels[a].weight)) {
    const label = labels[index];
    if (label.x < 0 || label.y < 0 || label.x > size.width || label.y > size.height) continue;
    if (shown.some((other) => Math.abs(labels[other].x - label.x) < (labels[other].width + label.width) / 2 &&
        Math.abs(labels[other].y - label.y) < (labels[other].height + label.height) / 2)) continue;
    shown.push(index);
    result[index] = true;
  }
  return result;
}

export function gardenMap(scene: MowingMapScene, geometry: GardenGeometry): GardenMap {
  return {
    mapIndex: scene.map_index, rotation: scene.projection?.rotation ?? 0,
    width: scene.width, height: scene.height, settings: scene.zone_settings ?? {}, geometry,
  };
}
