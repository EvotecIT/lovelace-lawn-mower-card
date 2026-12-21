import { summaryConfig } from "./card-customization.ts";
import type { HomeAssistant, LawnMowerCardConfig } from "./card-config";

function configuredEntities(config: LawnMowerCardConfig): Set<string> {
  return new Set([
    config.entity, config.map_entity, config.camera_entity, config.schedule_calendar_entity, config.status_entity,
    config.battery_entity, config.progress_entity, config.coverage_entity, config.notification_entity,
    config.coverage_total_entity, ...(config.control_entities || []),
    ...(config.summary_entities || []).flatMap(item => { const tile = summaryConfig(item); return [tile.entity, tile.visibility?.entity]; }),
    ...(config.tiles || []).flatMap(tile => [tile.entity, tile.visibility?.entity]),
    ...(config.actions || []).flatMap(action => [action.entity, action.visibility?.entity]),
  ].filter((value): value is string => Boolean(value)));
}

/** Ignore unrelated state updates without freezing discovery or renamed helpers. */
export function mowerHassChanged(
  previous: HomeAssistant | undefined,
  next: HomeAssistant | undefined,
  config: LawnMowerCardConfig | undefined,
): boolean {
  if (!previous || !next || !config) return true;
  if (
    previous.connection !== next.connection || previous.user?.id !== next.user?.id ||
    previous.user?.is_admin !== next.user?.is_admin ||
    previous.language !== next.language || previous.locale !== next.locale ||
    previous.entities !== next.entities || previous.services !== next.services ||
    previous.themes !== next.themes
  ) return true;
  if (previous.states === next.states) return false;

  const explicit = configuredEntities(config);
  for (const source of [previous, next]) {
    const automation = source.states[config.entity]?.attributes.mowing_automation;
    if (automation && typeof automation === "object" && !Array.isArray(automation)) {
      for (const key of [
        "enable_entity", "permission_entity", "schedule_entity",
        "target_entity", "rest_days_entity", "max_area_entity",
      ]) {
        const id = (automation as Record<string, unknown>)[key];
        if (typeof id === "string") explicit.add(id);
      }
    }
  }
  const objectId = config.entity.split(".", 2)[1];
  const owner = next.entities?.[config.entity]?.device_id;
  const ids = new Set([...Object.keys(previous.states), ...Object.keys(next.states)]);
  for (const id of ids) {
    if (previous.states[id] === next.states[id]) continue;
    // Mower additions/removals can change longest-name companion ownership.
    if (id.startsWith("lawn_mower.") && (!previous.states[id] || !next.states[id])) {
      return true;
    }
    if (explicit.has(id)) return true;
    if (owner && next.entities?.[id]?.device_id === owner) return true;
    const candidate = id.split(".", 2)[1];
    // Mirrors legacy prefix and integration-prefixed helper discovery. This
    // deliberately over-includes ambiguous names rather than missing an update.
    if (objectId && candidate && (
      candidate === objectId || candidate.startsWith(`${objectId}_`) ||
      candidate.includes(`_${objectId}_`)
    )) return true;
  }
  return false;
}
