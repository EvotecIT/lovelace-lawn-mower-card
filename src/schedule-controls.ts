import { withoutDevicePrefix } from "./display-names.ts";
import { entityIndex } from "./entity-index.ts";

export type ScheduleEntity = {
  state: string;
  attributes?: Record<string, unknown>;
};

export type ScheduleControl = {
  entityId: string;
  label: string;
  mapLabel?: string;
  enabled: boolean;
  available: boolean;
  weekdays: string[];
  startTimes: string[];
  /** Exact weekday/start pairs supplied by newer integration schedule switches. */
  tasks?: Array<{ weekday: string; startTime: string }>;
  taskCount?: number;
};

/** Compare exact enabled starts. Separate weekday/time summaries cannot be paired. */
export function conflictingSchedules(controls: readonly ScheduleControl[]): Set<string> {
  const starts = new Map<string, string>(), conflicts = new Set<string>();
  for (const control of controls) {
    if (!control.enabled || !control.available) continue;
    for (const { weekday, startTime } of control.tasks ?? []) {
      const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(startTime.trim());
      if (!match || !weekday.trim()) continue;
      const key = `${weekday.trim().toLowerCase()}-${Number(match[1])}:${match[2]}`;
      const prior = starts.get(key);
      if (prior) {
        conflicts.add(prior);
        conflicts.add(control.entityId);
      }
      starts.set(key, control.entityId);
    }
  }
  return conflicts;
}

export function discoverScheduleControls(
  states: Record<string, ScheduleEntity>,
  mowerEntityId: string,
): ScheduleControl[] {
  const objectId = mowerEntityId.split(".", 2)[1];
  if (!objectId) {
    return [];
  }
  const index = entityIndex(states);
  const mowerObjectIds = index
    .byDomain("lawn_mower")
    .map((entityId) => entityId.split(".", 2)[1])
    .filter((candidate): candidate is string => Boolean(candidate))
    .sort((left, right) => right.length - left.length);
  return index.entries
    .filter(([entityId, entity]) => {
      if (!entityId.startsWith("switch.")) {
        return false;
      }
      if (entity.attributes?.schedule_control !== true) {
        return false;
      }
      const switchObjectId = entityId.split(".", 2)[1] || "";
      return matchingMowerObjectId(switchObjectId, mowerObjectIds) === objectId;
    })
    .map(([entityId, entity]) => scheduleControl(entityId, entity, states[mowerEntityId]?.attributes?.friendly_name))
    .sort((left, right) => {
      const mapOrder = (left.mapLabel || "").localeCompare(right.mapLabel || "");
      return mapOrder || left.label.localeCompare(right.label);
    });
}

export function matchingMowerObjectId(
  switchObjectId: string,
  mowerObjectIds: string[],
): string | undefined {
  return mowerObjectIds.find((candidate) =>
    switchObjectId.startsWith(`${candidate}_`) ||
    switchObjectId.includes(`_${candidate}_`)
  );
}

function scheduleControl(
  entityId: string,
  entity: ScheduleEntity,
  mowerName: unknown,
): ScheduleControl {
  const attributes = entity.attributes || {};
  const state = entity.state.trim().toLowerCase();
  const tasks = scheduleTasks(attributes.tasks);
  return {
    entityId,
    // A plan name is the user's own; only the entity name carries the device prefix.
    label: text(attributes.name) ||
      withoutDevicePrefix(text(attributes.friendly_name) || fallbackLabel(entityId), [text(mowerName)]),
    mapLabel: text(attributes.map_label),
    enabled: state === "on",
    available: !["unavailable", "unknown", ""].includes(state),
    weekdays: textArray(attributes.weekdays),
    startTimes: textArray(attributes.start_times),
    ...(tasks !== undefined ? { tasks } : {}),
    taskCount: finiteNumber(attributes.task_count),
  };
}

function scheduleTasks(value: unknown): ScheduleControl["tasks"] {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((item): NonNullable<ScheduleControl["tasks"]> => {
    if (!item || typeof item !== "object") return [];
    const task = item as Record<string, unknown>;
    const weekday = text(task.weekday);
    const startTime = text(task.start_time);
    return weekday && startTime ? [{ weekday, startTime }] : [];
  });
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function textArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && Boolean(item))
    : [];
}

function finiteNumber(value: unknown): number | undefined {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}

function fallbackLabel(entityId: string): string {
  return (entityId.split(".", 2)[1] || entityId)
    .split("_")
    .map((part) => part ? `${part[0].toUpperCase()}${part.slice(1)}` : part)
    .join(" ");
}
