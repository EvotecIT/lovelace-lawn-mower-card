import type { HeroImagePosition } from "./hero-image";
import type { LocalePreference } from "./localization";
import type { MapFit, MapPosition } from "./map-presentation";

export type HassEntity = {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
};

export type HomeAssistant = {
  connection?: object;
  user?: { id: string; is_admin?: boolean };
  language?: string;
  locale?: { language?: string; time_format?: string; number_format?: string; date_format?: string };
  /** Active theme; `darkMode` is true when Home Assistant renders in dark mode. */
  themes?: { darkMode?: boolean; theme?: string };
  /** Home location; the starting point for aligning an unaligned map. */
  config?: { latitude?: number; longitude?: number };
  states: Record<string, HassEntity>;
  entities?: Record<
    string,
    {
      platform?: string;
      device_id?: string;
      name?: string;
      translation_key?: string;
    }
  >;
  /** Device registry; a device lists the config entries it belongs to. */
  devices?: Record<string, { config_entries?: string[] }>;
  services?: Record<string, Record<string, unknown>>;
  formatEntityState?(entity: HassEntity, state?: string): string;
  formatEntityAttributeValue?(
    entity: HassEntity,
    attribute: string,
    value?: unknown,
  ): string;
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
  ): Promise<void>;
  callWS<T>(message: Record<string, unknown>): Promise<T>;
  callApi?<T>(method: "GET" | "POST" | "DELETE", path: string, data?: Record<string, unknown>): Promise<T>;
  localize?(key: string, ...args: unknown[]): string;
  loadBackendTranslation?(category: string, integration?: string): Promise<unknown>;
  hassUrl(path: string): string;
};

export type ContentMode = "auto" | "append" | "custom" | "hidden";

/** A simple state condition; unavailable or missing entities never match. */
export type DisplayCondition = { entity: string; state: string };

export type LawnMowerTileConfig = {
  entity: string;
  label?: string;
  icon?: string;
  attribute?: string;
  unit?: string;
  show_unavailable?: boolean;
  visibility?: DisplayCondition;
};

export type LawnMowerActionConfig = {
  type?: "start" | "pause" | "dock" | "more-info" | "service";
  label?: string;
  icon?: string;
  entity?: string;
  service?: string;
  service_data?: Record<string, unknown>;
  visibility?: DisplayCondition;
  confirmation?: string;
};

/** An opt-in integration refresh while this card is being viewed. */
export type ViewingActionConfig = {
  service: string;
  service_data?: Record<string, unknown>;
  /** Seconds between attempts, from 10 to 86400. Defaults to 60. */
  interval?: number;
};

export type LawnMowerCardConfig = {
  type: string;
  entity: string;
  viewing_action?: ViewingActionConfig;
  locale?: LocalePreference;
  name?: string;
  layout?: "default" | "compact" | "wide" | "hero" | "map" | "tile";
  hero_label?: string;
  show_mowing_estimate?: boolean;
  show_hero_label?: boolean;
  hero_image?: string;
  hero_layout?: "cinematic" | "dashboard";
  hero_default_tab?: "overview" | "map";
  dashboard_panels?: Array<"camera" | "mission">;
  hero_image_position?: HeroImagePosition;
  map_entity?: string;
  map_fit?: MapFit;
  map_background?: "standard" | "real_scene" | "map" | "satellite";
  map_trail_color?: string;
  map_zone_label_color?: string;
  /** Tile template with {z}, {x}, {y} for the street map background. */
  map_tile_url?: string;
  map_tile_attribution?: string;
  map_tile_max_zoom?: number;
  /** Tile template with {z}, {x}, {y} for the satellite background. */
  satellite_tile_url?: string;
  satellite_tile_attribution?: string;
  satellite_tile_max_zoom?: number;
  /** real_size (default) draws the mower to scale when the map scale is known. */
  mower_marker?: "real_size" | "fixed";
  /** Top-down picture of the mower, nose up, from Home Assistant's www folder (/local/...). */
  mower_marker_image?: string;
  /** Softening of street map and satellite tiles, 0 (none) to 100; default 45. */
  world_background_dim?: number;
  /** Mower length and width in centimetres for the real-size marker. */
  mower_length?: number;
  mower_width?: number;
  map_position?: MapPosition;
  camera_entity?: string;
  schedule_calendar_entity?: string;
  notification_entity?: string;
  show_recent_conditions?: boolean;
  /** The strip with errors and what keeps the mower from mowing; shown by default. */
  show_alerts?: boolean;
  /** Optional weather entity whose daily forecast marks runs that rain will likely skip. */
  weather_entity?: string;
  show_map?: boolean;
  show_point_cloud?: boolean;
  status_entity?: string;
  battery_entity?: string;
  progress_entity?: string;
  coverage_entity?: string;
  coverage_total_entity?: string;
  show_default_actions?: boolean;
  show_helper_actions?: boolean;
  show_patrol_actions?: boolean;
  show_photos?: boolean;
  show_custom_action_label?: boolean;
  show_advanced_details?: boolean;
  control_entities?: string[];
  controls_mode?: ContentMode;
  /** Multi-select zone columns; automatic follows the available card width. */
  zone_picker_columns?: "auto" | 1 | 2;
  /** Where schedules, selects and device settings live; the zone picker always stays on the card. */
  controls_layout?: "sheet" | "inline";
  summary_mode?: ContentMode;
  summary_entities?: Array<string | LawnMowerTileConfig>;
  hero_sections?: Array<"tiles" | "actions" | "controls" | "details">;
  hero_density?: "comfortable" | "compact";
  hero_theme?: "dark" | "auto";
  appearance?: "native" | "modern" | "minimal";
  surface?: "solid" | "tinted" | "translucent";
  accent_color?: string;
  corner_radius?: number;
  card_shadow?: "theme" | "none" | "soft";
  surface_opacity?: number;
  hero_artwork?: "auto" | "image" | "none";
  hero_overlay?: number;
  tile_columns?: 1 | 2 | 3 | 4;
  actions?: LawnMowerActionConfig[];
  tiles?: LawnMowerTileConfig[];
};

export type ConfigChangedDetail = {
  config: LawnMowerCardConfig;
};

/** Geographic tile options for the interactive map, from the card configuration. */
export function worldTileConfig(config: LawnMowerCardConfig) {
  return {
    map: { url: config.map_tile_url, attribution: config.map_tile_attribution,
      maxZoom: config.map_tile_max_zoom },
    satellite: { url: config.satellite_tile_url, attribution: config.satellite_tile_attribution,
      maxZoom: config.satellite_tile_max_zoom },
  };
}

export function getStubConfig(): LawnMowerCardConfig {
  return {
    type: "custom:lawn-mower-card",
    entity: "lawn_mower.my_mower",
    appearance: "native",
  };
}
