import assert from "node:assert/strict";
import test from "node:test";
import { scheduleHistory, historyDays, historySummary, historyDirection, historyPreferenceRows, historyMapBounds, historyPath, readHistoryDetail, readHistoryList } from "../src/task-history-logic.ts";
import { availableHeroViews, resolveHeroView, tabColumns } from "../src/hero-views.ts";
import { fetchPrivateApi } from "../src/private-api.ts";

const path = "/api/dreame_lawn_mower/task-history/entry";
const id = "a".repeat(32);
const task = { id, mode: 2, started_at: 1793181600, reported_at: 1793185200,
  duration_minutes: 60, area_sqm: 120, result: 1, detail_path: `${path}/${id}` };
const detail = () => ({ schema_version: 1, id, started_at: task.started_at,
  ended_at: task.reported_at, duration_minutes: 60, area_sqm: 120, mode: 2, result: 1,
  features: [{ kind: 0, zone_id: 4, points: [[100, 200], [300, 200], [100, 600]],
    tracks: [[[120, 240], [200, 240]], [[200, 280], [120, 280]]] }],
  faults: [[1793181700, 27]], zone_results: [[4, 2]],
  recorded_settings: { mowing_height_cm: 5.5, efficient_mode: 1 },
  per_zone_settings: true, photo_paths: [`${path}/${id}/photo/0`], battery: null });

test("History is offered only when its own authenticated entry endpoint exists", () => {
  assert.equal(historyPath(path), path);
  for (const value of ["https://external/history", `${path}/../other`, `${path}?token=secret`, "//external/history"]) assert.equal(historyPath(value), undefined);
  assert.deepEqual(availableHeroViews({ map:false, camera:false, pointCloud:false, history:true }), ["overview", "history"]);
  assert.equal(resolveHeroView("history", ["overview"]), "overview");
});

test("the list rejects references to another entry or external detail URL", () => {
  const parsed = readHistoryList({ schema_version:1, tasks:[task], stale:true }, path);
  assert.equal(parsed.stale, true); assert.equal(parsed.tasks[0].area_sqm, 120);
  assert.throws(() => readHistoryList({schema_version:1,tasks:[{...task,detail_path:`${path}-other/${id}`}]},path));
  assert.throws(() => readHistoryList({schema_version:2,tasks:[]},path));
  assert.throws(() => readHistoryList({schema_version:1,tasks:[task,task]},path));
  assert.throws(() => readHistoryList({schema_version:1,tasks:Array(31).fill(task)},path));
});

test("detail keeps historical track breaks and rejects mismatched private media", () => {
  const parsed = readHistoryDetail(detail(),path,id);
  assert.equal(parsed.features[0].tracks.length,2);
  assert.deepEqual(parsed.faults,[[1793181700,27]]);
  assert.deepEqual(parsed.recorded_settings,{mowing_height_cm:5.5,efficient_mode:1});
  assert.equal(parsed.battery,null);
  assert.equal(parsed.battery_comparison,null);
  assert.throws(() => readHistoryDetail({...detail(),id:"b".repeat(32)},path,id));
  assert.throws(() => readHistoryDetail({...detail(),photo_paths:["https://vendor/private.jpg"]},path,id));
  assert.throws(() => readHistoryDetail({...detail(),photo_paths:[`${path}/another-task/photo/0`]},path,id));
  const bounds = historyMapBounds(parsed.features)!;
  assert.ok(bounds[0] < -300 && bounds[1] < 200);
});

test("invalid metrics, overlarge geometry, and unordered battery data cannot become measurements", () => {
  const raw = {...detail(),area_sqm:NaN,duration_minutes:true,
    features:[{...detail().features[0],points:Array(12001).fill([0,0])}],
    battery:{source:"observed",samples:[{at:200,level:75,charging:false,active:true,continuous:false},{at:100,level:60,charging:false,active:true,continuous:false}]}};
  const parsed = readHistoryDetail(raw,path,id);
  assert.equal(parsed.area_sqm,null); assert.equal(parsed.duration_minutes,null);
  assert.deepEqual(parsed.features[0].points,[]); assert.equal(parsed.battery,null);
});

test("signed reads accept only the requested local route and cancellation prevents a later fetch", async () => {
  const original = globalThis.fetch;
  const calls: unknown[][] = [];
  globalThis.fetch = async (...args) => { calls.push(args); return new Response("{}",{status:200}); };
  try {
    const hass = {callWS:async()=>({path:`${path}?authSig=private`}),hassUrl:(route:string)=>`http://ha.local${route}`} as any;
    await fetchPrivateApi(hass,path,new AbortController().signal);
    assert.equal(calls.length,1);
    assert.equal((calls[0][1] as RequestInit).cache,"no-store");
    hass.callWS=async()=>({path:`${path}-other?authSig=private`});
    await assert.rejects(fetchPrivateApi(hass,path,new AbortController().signal));
    assert.equal(calls.length,1);
    let finish!: (value:unknown)=>void;
    hass.callWS=()=>new Promise((resolve)=>{finish=resolve;});
    const controller=new AbortController();
    const pending=fetchPrivateApi(hass,path,controller.signal);
    controller.abort(); finish({path:`${path}?authSig=private`});
    await assert.rejects(pending,{name:"AbortError"});
    assert.equal(calls.length,1);
  } finally { globalThis.fetch=original; }
});

test("obstacle pins use only validated photo indices from a verified map", () => {
  const raw = { ...detail(), map_revision: "c".repeat(32),
    obstacle_photo_pins: [[0, 120, 200]],
  };
  assert.deepEqual(readHistoryDetail(raw, path, id).obstacle_photo_pins, [[0, 120, 200]]);
  assert.deepEqual(readHistoryDetail({ ...raw, map_revision: null }, path, id).obstacle_photo_pins, []);
  assert.deepEqual(readHistoryDetail({ ...raw, obstacle_photo_pins: [[1, 120, 200]] }, path, id).obstacle_photo_pins, []);
});

test("battery comparison is only shown for eligible history payloads", () => {
  const raw = { ...detail(),
    battery: { source: "observed", coverage: "complete", samples: [] },
    battery_comparison: { baseline_count: 5, increase_percent: 28 },
  };
  assert.deepEqual(readHistoryDetail(raw, path, id).battery_comparison,
    { baseline_count: 5, increase_percent: 28 });
  raw.battery.coverage = "partial";
  assert.equal(readHistoryDetail(raw, path, id).battery_comparison, null);
});

test("recorded direction mode gives a retained angle its meaning", () => {
  const battery = {source:"observed",coverage:"partial",samples:[],settings:{map_index:0,mode:1,zones:[
    {area_id:4,mowing_direction_mode:0,mowing_direction_degrees:45},
  ]}};
  const parsed=readHistoryDetail({...detail(),battery},path,id).battery!;
  assert.equal(parsed.settings.mode,1);
  assert.deepEqual(historyDirection(parsed.settings.zones[0]),{mode:0,degrees:null});
  assert.deepEqual(historyDirection({mowing_direction_mode:1,mowing_direction_degrees:45}),{mode:1,degrees:45});
  assert.deepEqual(historyDirection({mowing_direction_mode:2,mowing_direction_degrees:45}),{mode:2,degrees:45});
  assert.deepEqual(historyDirection({mowing_direction_degrees:45}),{mode:null,degrees:null});
});

test("global history preferences do not present inactive stored zone overrides", () => {
  const zones=[{area_id:0,mowing_height_cm:5.5},{area_id:4,mowing_height_cm:8}];
  assert.deepEqual(historyPreferenceRows({map_index:0,mode:0,zones}),[zones[0]]);
  assert.deepEqual(historyPreferenceRows({map_index:0,mode:1,zones}),zones);
  const parsed=readHistoryDetail({...detail(),battery:{source:"observed",samples:[],settings:{map_index:0,mode:0,zones}}},path,id).battery!;
  assert.equal(parsed.settings.mode,0);
  assert.deepEqual(historyPreferenceRows(parsed.settings),[zones[0]]);
});

test("tasks are grouped under their local day, newest first, with totals for the last week", () => {
  const now = new Date(2026, 9, 29, 9, 0);
  const at = (day: number, hour: number) => new Date(2026, 9, day, hour).getTime() / 1000;
  const row = (id: string, started: number | null, area: number, minutes: number) =>
    ({ ...task, id, started_at: started, reported_at: started, area_sqm: area, duration_minutes: minutes });
  const tasks = [row("a", at(29, 7), 100, 30), row("c", at(28, 11), 80, 20), row("b", at(28, 18), 50, 10),
    row("d", at(20, 11), 300, 90), row("e", null, 10, 5)];
  const days = historyDays(tasks, now);
  assert.deepEqual(days.map((day) => [day.date, day.offset, day.tasks.map((item) => item.id).join("")]),
    [["2026-10-29", 0, "a"], ["2026-10-28", 1, "bc"], ["2026-10-20", 9, "d"], ["", Number.POSITIVE_INFINITY, "e"]]);
  assert.deepEqual(historySummary(tasks, now), { runs: 3, area: { value: 230, partial: false }, minutes: { value: 60, partial: false } });
  assert.deepEqual(historySummary([], now), { runs: 0, area: null, minutes: null });
  // Unreported measurements are unknown, not zero; a measured zero stays a zero.
  const unknown = { ...row("u", at(29, 8), 0, 0), area_sqm: null, duration_minutes: null };
  assert.deepEqual(historySummary([unknown], now), { runs: 1, area: null, minutes: null });
  assert.deepEqual(historySummary([unknown, row("z", at(29, 6), 0, 0)], now),
    { runs: 2, area: { value: 0, partial: true }, minutes: { value: 0, partial: true } });
});

test("view tabs keep five views in one row and split six evenly", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(tabColumns), [1, 2, 3, 4, 5, 3]);
});
test("insights bind repeated locations to validated pins and ignore malformed observations", () => {
  const input = { ...detail(), map_revision: id, obstacle_photo_pins: [[0, 100, 200]],
    insights: { charging_stops: 0, scheduled_start: "bad", zone: 4,
      repeated_photos: [[0, 2], [1, 4], [0, -1]], changes: { efficient_mode: [1, 2], mowing_height_cm: [4, 5] },
      zone_rates: [[task.started_at, 9.71], [task.started_at, -1], [null, 8]] } };
  const info = readHistoryDetail(input, path, id).insights;
  assert.equal(info.stops, 0);
  assert.equal(info.scheduled, null);
  assert.deepEqual(info.repeated, [[0, 2]]);
  assert.deepEqual(info.rates, [[task.started_at, 9.71]]);
  assert.deepEqual(info.settings, [["mowing_height_cm", 4, 5]]);
  assert.equal(readHistoryDetail(detail(), path, id).insights.stops, null);
});

test("thirty days includes last fortnight but excludes old reports", () => {
  const now = new Date(2026, 8, 30, 12);
  const runs = [0, 14, 31].map(days => ({ ...task, started_at: now.getTime()/1000 - days*86400 }));
  assert.equal(historySummary(runs, now, 7).runs, 1);
  assert.equal(historySummary(runs, now, 30).runs, 2);
});

test("schedule history shows missed starts without a task and omits untrusted detail", () => {
  const row = { status:"skipped", reason:"low_battery", observed_at:"2026-01-01T00:00:00Z", detail:"private" };
  assert.deepEqual(scheduleHistory([row, {...row, status:"other"}, {...row,reason:"private text"}]),
    [{ at:1767225600, status:"skipped", reason:"low_battery" }]);
  assert.equal(scheduleHistory(Array(8).fill(row)).length,5);
});
