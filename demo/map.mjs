import "../lawn-mower-card.js";
import "./ha-icon.mjs";
import { taskHistoryFixture } from "./task-history.mjs";

// Local fixture for the Map layout: a synthetic garden and no device connection.
const query = new URLSearchParams(location.search);
if (!query.has("history")) query.set("history", "ready");
const dark = query.get("theme") === "dark";
document.documentElement.classList.toggle("dark", dark);
document.documentElement.style.setProperty("--preview-width", `${Math.max(280, Math.min(1200, Number(query.get("width")) || 420))}px`);
customElements.define("ha-card", class extends HTMLElement { connectedCallback() {
  Object.assign(this.style, { display: "block", border: "1px solid var(--divider-color)", borderRadius: "12px", background: "var(--card-background-color)" });
} });

const path = "/api/dreame_lawn_mower/mowing-map/map-demo";
const revision = "c".repeat(64);
const running = ["mowing", "paused", "returning"].includes(query.get("state"));

/** Rounds a hand-drawn outline so it reads like a mapped lawn. */
function smooth(points, rounds = 3) {
  for (let i = 0; i < rounds; i += 1) points = points.flatMap(([x, y], n) => {
    const [u, v] = points[(n + 1) % points.length];
    return [[x * .8 + u * .2, y * .8 + v * .2], [x * .2 + u * .8, y * .2 + v * .8]];
  });
  return points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}
const main = smooth([[90, 90], [470, 60], [660, 110], [700, 330], [560, 420], [330, 400], [120, 420], [60, 250]]);
const side = smooth([[90, 520], [330, 490], [370, 640], [230, 730], [80, 690]]);
const orchard = smooth([[500, 520], [760, 440], [850, 560], [790, 720], [540, 710]]);
const geometry = {
  schema_version: 1,
  zones: [
    { id: 1, name: "Main lawn", area: 412, label: [370, 235], points: main },
    { id: 2, name: "Side lawn", area: 118, label: [220, 610], points: side },
    { id: 3, name: "Orchard", area: 164, label: [670, 600], points: orchard },
  ],
  spots: [{ id: 7, name: "", area: 9, label: [560, 290], points: [[520, 250], [600, 250], [600, 330], [520, 330]] }],
  contours: [{ id: [1, 0], points: main }, { id: [2, 0], points: side }, { id: [3, 0], points: orchard }],
  forbidden: [smooth([[190, 160], [270, 150], [280, 215], [200, 230]], 2)],
  paths: [[[230, 400], [220, 510]], [[590, 400], [640, 500]]],
  dock: [735, 215],
};
const lanes = Array.from({ length: 7 }, (_, i) => [[110 + i * 4, 120 + i * 24], [650, 120 + i * 24]]);
const trail = running ? [lanes.flatMap((lane, i) => i % 2 ? lane.toReversed() : lane)] : [];
const settings = query.get("mode") === "global"
  ? { all: { height_cm: 4.5, direction: 30, stripe_angle: 30 } }
  : { 1: { height_cm: 4.5, direction: 30, stripe_angle: 30 }, 2: { height_cm: 4.5, direction: 120, stripe_angle: 120 }, 3: { height_cm: 6, direction: 75, stripe_angle: 75 } };

const canvas = document.createElement("canvas");
canvas.width = 920; canvas.height = 790;
const context = canvas.getContext("2d");
context.fillStyle = "#8bbe70";
for (const zone of geometry.zones) { context.beginPath(); zone.points.forEach(([x, y]) => context.lineTo(x, y)); context.fill(); }
const png = canvas.toDataURL("image/png");
const taskHistory = taskHistoryFixture(query, png);
const json = (value) => URL.createObjectURL(new Blob([JSON.stringify(value)], { type: "application/json" }));

const calls = window.demoCalls = [];
const hass = {
  language: query.get("locale") || "en", themes: { darkMode: dark }, states: {}, entities: {},
  services: { lawn_mower: { start_mowing: {}, pause: {}, dock: {} },
    dreame_lawn_mower: { start_zone_mowing: {}, start_edge_mowing: {}, start_spot_mowing: {}, cancel_current_task: {} } },
  async callWS(message) { return message.path ? { path: message.path } : {}; },
  hassUrl(route) {
    const history = taskHistory.response(route);
    if (history) return history;
    if (route === `${path}/geometry/${revision}`) return json(geometry);
    if (route.startsWith(`${path}/background/`)) return png;
    if (route === path) return json({
      schema_version: 1, revision, map_index: 0, map_id: 1, name: "Garden", width: 920, height: 790,
      background_path: `${path}/background/${revision}`,
      ...(query.get("map") === "picture" ? {} : { geometry_path: `${path}/geometry/${revision}`, zone_settings: settings }),
      overlay: { position: running ? { x: 650, y: 264, heading: 90 } : null, trail, position_status: "current", docked: !running, position_observed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(), max_age_seconds: 90 },
    });
    return route;
  },
  async callService(domain, service, data) {
    calls.push([`${domain}.${service}`, data]);
    document.getElementById("events").textContent = `Simulated ${domain}.${service} ${JSON.stringify(data)}; no device connection.`;
    if (query.get("action") === "error") throw new Error("Simulated connection failure");
    if (service === "select_option") {
      entity(data.entity_id, data.option, hass.states[data.entity_id].attributes);
      if (data.entity_id === "select.demo_zone") showSettings();
    }
    if (service === "set_value") {
      const zone = settings.all ? "all" : hass.states["select.demo_zone"].state.match(/#(\d+)/)[1];
      if (data.entity_id.includes("direction")) settings[zone].direction = settings[zone].stripe_angle = data.value;
      else settings[zone].height_cm = data.value;
      showSettings();
    }
    card.hass = { ...hass, states: { ...hass.states } };
  },
};
/** The numbers follow the saved settings, as the integration's do. */
function showSettings() {
  const saved = settings.all ?? settings[hass.states["select.demo_zone"].state.match(/#(\d+)/)[1]];
  const set = (id, value) => entity(id, String(value), hass.states[id].attributes);
  set(`number.demo_selected_${settings.all ? "map" : "zone"}_mowing_height`, saved.height_cm);
  set("number.demo_selected_mowing_direction", saved.direction);
}
function entity(id, state, attributes) {
  hass.states[id] = { entity_id: id, state, attributes };
  hass.entities[id] = { platform: "dreame_lawn_mower", device_id: "map-demo" };
}
const zones = ["Main lawn (#1)", "Side lawn (#2)", "Orchard (#3)"];
entity("lawn_mower.demo", query.get("state") || "docked", {
  friendly_name: "Garden mower", supported_features: 7, battery_level: 87, task_resumable: query.get("state") === "paused",
  mowing_session_active: running, mowing_time: 58, available_zone_ids: [1, 2, 3], available_contour_ids: [[1, 0], [2, 0], [3, 0]],
  available_spot_ids: [7], selected_map_index: 0, app_current_map_index: 0, selected_map_matches_active_app_map: true,
  selected_mowing_action: "zone", task_history_api_path: taskHistory.path,
});
entity("image.demo_map", "ready", { friendly_name: "Garden", mowing_map_api_path: path, entity_picture: png });
entity("camera.demo", "idle", { friendly_name: "Mower camera", supported_features: 2, entity_picture: png });
entity("select.demo_zone", zones[0], { options: zones });
entity("select.demo_mowing_action", "Zone", { options: ["All area", "Edge", "Zone", "Spot"] });
const height = { min: 3, max: 7, step: .5, unit_of_measurement: "cm" };
entity("number.demo_selected_map_mowing_height", query.get("mode") === "global" ? "4.5" : "unavailable", height);
entity("number.demo_selected_zone_mowing_height", query.get("mode") === "global" ? "unavailable" : "4.5", height);
entity("number.demo_selected_mowing_direction", "30", { min: 0, max: 180, step: 1, unit_of_measurement: "°" });
entity("sensor.demo_area", "329", { unit_of_measurement: "m²" });
entity("sensor.demo_total", "694", { unit_of_measurement: "m²" });

const card = document.getElementById("mower");
card.setConfig({ type: "custom:lawn-mower-card", entity: "lawn_mower.demo", layout: "map", map_entity: "image.demo_map",
  camera_entity: "camera.demo", coverage_entity: "sensor.demo_area", coverage_total_entity: "sensor.demo_total" });
card.hass = hass;
export { hass, card };
