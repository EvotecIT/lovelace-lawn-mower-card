import assert from "node:assert/strict";
import test from "node:test";
import { mowerHassChanged } from "../src/card-update-scope.ts";
import type { HomeAssistant, HassEntity } from "../src/card-config.ts";

const entity = (id: string): HassEntity => ({ entity_id: id, state: "on", attributes: {} });
const config = { type: "custom:lawn-mower-card", entity: "lawn_mower.bodzio" };
const base = (): HomeAssistant => ({
  states: {
    "lawn_mower.bodzio": entity("lawn_mower.bodzio"),
    "sensor.bodzio_battery": entity("sensor.bodzio_battery"),
    "sensor.kitchen": entity("sensor.kitchen"),
  },
  callService: async () => {}, callWS: async () => undefined as never,
  hassUrl: (path) => path,
});

test("unrelated updates do not redraw the mower; owned state does", () => {
  const old = base();
  const update = (id: string) => ({ ...old, states: { ...old.states, [id]: entity(id) } });
  assert.equal(mowerHassChanged(old, update("sensor.kitchen"), config), false);
  assert.equal(mowerHassChanged(old, update("sensor.bodzio_battery"), config), true);
  assert.equal(mowerHassChanged(old, update("lawn_mower.bodzio"), config), true);
  assert.equal(mowerHassChanged(old, update("switch.dreame_bodzio_schedule"), config), true);
});

test("configured and registry-renamed helpers remain reactive", () => {
  const old = base();
  const next = { ...old, states: { ...old.states, "sensor.renamed": entity("sensor.renamed") } };
  assert.equal(mowerHassChanged(old, next, { ...config, tiles: [{ entity: "sensor.renamed" }] }), true);
  const registry = {
    "lawn_mower.bodzio": { device_id: "one" },
    "sensor.renamed": { device_id: "one" },
  };
  assert.equal(mowerHassChanged({ ...old, entities: registry }, { ...next, entities: registry }, config), true);
});

test("an explicitly selected calendar reacts to addition, updates and removal", () => {
  const old = base();
  const calendarId = "calendar.front_garden";
  const selected = { ...config, schedule_calendar_entity: calendarId };
  const added = { ...old, states: { ...old.states, [calendarId]: entity(calendarId) } };
  const updated = { ...added, states: { ...added.states, [calendarId]: { ...entity(calendarId), state: "off" } } };
  assert.equal(mowerHassChanged(old, added, selected), true);
  assert.equal(mowerHassChanged(added, updated, selected), true);
  assert.equal(mowerHassChanged(updated, old, selected), true);
  assert.equal(mowerHassChanged(old, added, config), false);
});

test("discovery, removal, locale and service changes update the card", () => {
  const old = base();
  const removed = { ...old.states };
  delete removed["sensor.bodzio_battery"];
  assert.equal(mowerHassChanged(old, { ...old, states: removed }, config), true);
  assert.equal(mowerHassChanged(old, { ...old, language: "pl" }, config), true);
  assert.equal(mowerHassChanged(old, { ...old, services: {} }, config), true);
  assert.equal(mowerHassChanged(old, {
    ...old, states: { ...old.states, "lawn_mower.bodzio_two": entity("lawn_mower.bodzio_two") },
  }, config), true);
});

test("theme selection and same-name definition reloads render without state changes", () => {
  const old = { ...base(), themes: { theme: "Garden", darkMode: false } };
  assert.equal(mowerHassChanged(old, { ...old }, config), false);
  for (const themes of [
    { ...old.themes, theme: "Evening" },
    { ...old.themes, darkMode: true },
    { ...old.themes },
    undefined,
  ]) {
    assert.equal(mowerHassChanged(old, { ...old, themes }, config), true);
  }
});

test("explicit condition history updates redraw even when mower activity is unchanged", () => {
  const old = base();
  const id = "sensor.renamed_history";
  const next = { ...old, states: { ...old.states, [id]: entity(id) } };
  assert.equal(mowerHassChanged(old, next, { ...config, notification_entity: id }), true);
  assert.equal(mowerHassChanged(old, next, config), false);
});

test("custom summary values and visibility conditions react to unrelated garden entities", () => {
  const old = base();
  const next = { ...old, states: { ...old.states, "sensor.kitchen":entity("sensor.kitchen") } };
  assert.equal(mowerHassChanged(old,next,{ ...config, summary_entities:[{entity:"sensor.kitchen",label:"Weather"}] }),true);
  const visibility = {entity:"sensor.kitchen",state:"on"};
  assert.equal(mowerHassChanged(old,next,{ ...config, summary_entities:[{entity:"sensor.other",visibility}] }),true);
  assert.equal(mowerHassChanged(old,next,{ ...config, tiles:[{entity:"sensor.other",visibility}] }),true);
  assert.equal(mowerHassChanged(old,next,{ ...config, actions:[{type:"pause",visibility}] }),true);
});

test("session changes invalidate retained media with identical entity states", () => {
  const old = { ...base(), connection: {}, user: { id: "one", is_admin: false } };
  assert.equal(mowerHassChanged(old, { ...old, connection: {} }, config), true);
  assert.equal(mowerHassChanged(old, { ...old, user: { ...old.user, id: "two" } }, config), true);
  assert.equal(mowerHassChanged(old, { ...old, user: { ...old.user } }, config), false);
});
