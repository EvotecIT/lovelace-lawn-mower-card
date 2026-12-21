import assert from "node:assert/strict";
import test from "node:test";
import { remainingMinutes, mowingAreaProgress } from "../src/mowing-progress.ts";

const area = (state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: "sensor.area", state, attributes: { unit_of_measurement: "m²", ...attributes },
});

test("reported area distinguishes completed and remaining work without inventing geometry", () => {
  assert.deepEqual(mowingAreaProgress(area("25"), area("100")),
    { completed: 25, remaining: 75, total: 100, percent: 25, unit: "m²" });
  assert.equal(mowingAreaProgress(area("0"), area("100"))?.remaining, 100);
  assert.equal(mowingAreaProgress(area("100"), area("100"))?.remaining, 0);
});

test("cached, invalid, differently scoped or incompatible totals never produce remaining work", () => {
  for (const attributes of [{ cached: true }, { frame_valid: false }, { task_id: 9 },
    { region_id: 2 }, { map_index: 1 }, { unit_of_measurement: "ft²" }]) {
    assert.equal(mowingAreaProgress(area("25", attributes), area("100")), undefined);
    assert.equal(mowingAreaProgress(area("25"), area("100", attributes)), undefined);
  }
  for (const value of ["", " ", "unavailable", "Infinity", "NaN", "-1", "101"]) {
    assert.equal(mowingAreaProgress(area(value), area("100")), undefined);
  }
  assert.equal(mowingAreaProgress(area("0"), area("0")), undefined);
  assert.equal(mowingAreaProgress(area("10"), undefined), undefined);
  assert.equal(mowingAreaProgress(area("25", { task_id: 9 }), area("100", { task_id: 9 }))?.percent, 25);
});

test("remaining time requires enough current progress and numeric elapsed minutes", () => {
  const progress = mowingAreaProgress(area("25"),area("100"));
  assert.equal(remainingMinutes(progress,10),30);
  for (const value of [0,4,"5",null,Infinity]) assert.equal(remainingMinutes(progress,value),undefined);
  assert.equal(remainingMinutes(mowingAreaProgress(area("9"),area("100")),10),undefined);
  assert.equal(remainingMinutes(mowingAreaProgress(area("100"),area("100")),10),undefined);
});

test("region coverage remains visible without mixing in session-wide elapsed time", () => {
  const local = mowingAreaProgress(area("20", {region_id: 3}), area("80", {region_id: 3}));
  assert.equal(local?.remaining, 60);
  assert.equal(remainingMinutes(local, 40), undefined);
});
