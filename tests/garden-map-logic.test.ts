import assert from "node:assert/strict";
import test from "node:test";
import {
  besideTools, duration, everyLawnDrawn, fittingLabels, gardenStage, gardenStart, gardenTarget, geometryPath, readGardenGeometry, readGardenSettings,
  selectableAreas, targetArea, targetNames, targetSettings, toggleArea,
} from "../src/garden-map-logic.ts";

const square = [[0, 0], [10, 0], [10, 10]];
const garden = readGardenGeometry({
  schema_version: 1,
  zones: [
    { id: 1, name: "Main", area: 412, label: [5, 5], points: square },
    { id: 2, name: "Side", area: 118, label: [5, 5], points: square },
    { id: 3, name: "Broken", label: [5, 5], points: [[0, "x"], [1, 1], [2, 2]] },
  ],
  spots: [{ id: 7, name: null, area: null, label: [1, 1], points: square }],
  contours: [{ id: [1, 0], points: square }, { id: [1, 1], points: square }, { id: [2, 0], points: square }, { id: [9, 0], points: square }],
  dock: [1, 2],
});
const attributes = { available_zone_ids: [1, 2], available_contour_ids: [[1, 0], [1, 1], [2, 0]], available_spot_ids: [7] };
const lawns = selectableAreas(garden, "lawn", attributes);
const edges = selectableAreas(garden, "edge", attributes);
const spots = selectableAreas(garden, "spot", attributes);

test("malformed shapes are skipped and only a known lawn's outer edge is offered", () => {
  assert.deepEqual(garden.areas.map((area) => area.key), ["lawn:1", "lawn:2", "edge:1", "edge:2", "spot:7"]);
  assert.throws(() => readGardenGeometry({ schema_version: 2, zones: [] }));
});

test("the mower's own ID lists decide what can be chosen", () => {
  assert.deepEqual(selectableAreas(garden, "lawn", { available_zone_ids: [2] }).map((area) => area.key), ["lawn:2"]);
  assert.deepEqual(selectableAreas(garden, "lawn", {}), []);
});

test("starts name exactly the chosen areas", () => {
  const id = "lawn_mower.demo";
  const one = gardenTarget(lawns, new Set(["lawn:2"]));
  assert.deepEqual(gardenStart(id, one), { domain: "dreame_lawn_mower", service: "start_zone_mowing", data: { entity_id: id, zone_ids: [2] } });
  const allEdges = gardenTarget(edges, new Set());
  assert.deepEqual(gardenStart(id, allEdges)?.data, { entity_id: id, contour_ids: [[1, 0], [2, 0]] });
  assert.deepEqual(gardenStart(id, gardenTarget(spots, new Set(["spot:7"])))?.data, { entity_id: id, spot_ids: [7] });
});

test("no choice or every lawn means the whole garden, but spots are never implied", () => {
  for (const chosen of [[], ["lawn:1", "lawn:2"], ["lawn:99"]]) {
    const target = gardenTarget(lawns, new Set(chosen));
    assert.equal(target.whole, true);
    assert.equal(gardenStart("lawn_mower.demo", target), undefined);
  }
  assert.deepEqual(gardenTarget(spots, new Set()), { areas: [], whole: false });
});

test("choosing the last lawn means the whole garden, and the next tap starts over", () => {
  const one = toggleArea(lawns, new Set(), "lawn:1");
  assert.deepEqual([...one], ["lawn:1"]);
  const all = toggleArea(lawns, one, "lawn:2");
  assert.equal(gardenTarget(lawns, all).whole, true);
  assert.deepEqual([...toggleArea(lawns, all, "lawn:1")], ["lawn:1"]);
  assert.deepEqual([...toggleArea(lawns, one, "lawn:1")], []);
  assert.deepEqual([...toggleArea(spots, new Set(), "spot:7")], ["spot:7"]);
});

test("a choice is not widened by a new area or narrowed by one that is briefly unavailable", () => {
  for (const [all, first, second] of [[lawns, "lawn:1", "lawn:2"], [edges.slice(0, 2), edges[0].key, edges[1].key]] as const) {
    const chosen = toggleArea(all, toggleArea(all, new Set(), first), second);
    assert.equal(gardenTarget(all, chosen).whole, true);
    const added = { ...all[0], key: "added" };
    assert.deepEqual(gardenTarget([...all, added], chosen), { areas: [...all], whole: false });
  }
  const third = { ...lawns[0], key: "lawn:3" };
  const kept = toggleArea([lawns[0], third], new Set(["lawn:2"]), "lawn:1");
  assert.deepEqual(gardenTarget([...lawns, third], kept).areas, lawns);
});

test("choosing every drawn lawn is not the whole garden while one is missing from the map", () => {
  const missing = { available_zone_ids: [1, 2, 3] };
  assert.equal(everyLawnDrawn(lawns, missing), false);
  assert.equal(everyLawnDrawn(lawns, attributes), true);
  assert.equal(everyLawnDrawn(edges, missing), true);
  const chosen = toggleArea(lawns, new Set(["lawn:1"]), "lawn:2", false);
  const target = gardenTarget(lawns, chosen, false);
  assert.deepEqual(gardenStart("lawn_mower.demo", target)?.data, { entity_id: "lawn_mower.demo", zone_ids: [1, 2] });
  assert.equal(gardenTarget(lawns, new Set(), false).whole, true);
});

test("a paused or resumable run is continued before anything new can start", () => {
  assert.equal(gardenStage("mowing", {}), "running");
  assert.equal(gardenStage("paused", {}), "resumable");
  assert.equal(gardenStage("docked", { task_resumable: true }), "resumable");
  assert.equal(gardenStage("docked", { task_resumable: false }), "idle");
});

test("saved settings are shared, per lawn, or mixed", () => {
  const custom = readGardenSettings({ 1: { height_cm: 4.5, direction: 30, stripe_angle: 30 }, 2: { height_cm: 6, direction: 30 }, nope: {} });
  assert.deepEqual(Object.keys(custom), ["1", "2"]);
  assert.equal(targetSettings(custom, lawns), "mixed");
  assert.equal((targetSettings(custom, [lawns[0]]) as { height?: number }).height, 4.5);
  assert.deepEqual(targetSettings({ all: { height: 5 } }, lawns), { height: 5 });
  assert.equal(targetSettings({}, lawns), undefined);
});

test("areas add up only when every one is known", () => {
  assert.equal(targetArea(lawns), 530);
  assert.equal(targetArea(spots), undefined);
});

test("names and times stay short", () => {
  assert.equal(targetNames(["Main", "Side"], "en"), "Main and Side");
  assert.equal(targetNames(["Main", "Side", "Orchard"], "en"), "Main, Side +1");
  assert.equal(duration(65, "en"), "1 hr 5 min");
  assert.equal(duration(60, "en"), "1 hr");
});

test("overlapping names give way to the larger area", () => {
  const label = { x: 50, y: 50, width: 60, height: 40 };
  assert.deepEqual(fittingLabels([{ ...label, weight: 1 }, { ...label, x: 70, weight: 9 }, { ...label, x: 500, weight: 5 }],
    { width: 200, height: 200 }), [false, true, false]);
});

test("a name slides past the corner buttons only when it nearly fits", () => {
  const tools = { x: 294, y: 248, width: 52, height: 52 };
  const label = { x: 240, y: 210, width: 80, height: 46 };
  assert.equal(besideTools(label, tools), 228);
  assert.equal(besideTools({ ...label, y: 150 }, tools), 240);
  assert.equal(besideTools({ ...label, x: 290 }, tools), 290);
});

test("shapes are only read from the scene's own path", () => {
  assert.equal(geometryPath("/api/x/geometry/abc", "/api/x", "abc"), "/api/x/geometry/abc");
  assert.equal(geometryPath("https://example.com/geometry/abc", "/api/x", "abc"), null);
});
