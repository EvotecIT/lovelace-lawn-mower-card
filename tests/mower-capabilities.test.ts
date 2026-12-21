import assert from "node:assert/strict";
import test from "node:test";

import type { HassEntity } from "../src/card-config.ts";
import {
  LawnMowerFeature,
  mowerAdvertisesFeature,
  needsStandardMowerView,
  standardStartAllowed,
  mowerSupportsFeature,
} from "../src/mower-capabilities.ts";

function mower(supportedFeatures?: unknown): HassEntity {
  return {
    entity_id: "lawn_mower.garden",
    state: "docked",
    attributes:
      supportedFeatures === undefined
        ? {}
        : { supported_features: supportedFeatures },
  };
}

test("feature constants match Home Assistant's lawn mower bit assignments", () => {
  assert.deepEqual(LawnMowerFeature, {
    START_MOWING: 1,
    PAUSE: 2,
    DOCK: 4,
    STOP: 8,
  });
});

test("Stop shows only when the integration advertises it", () => {
  const legacy = mower();
  assert.equal(mowerSupportsFeature(legacy, LawnMowerFeature.PAUSE), true);
  assert.equal(mowerAdvertisesFeature(legacy, LawnMowerFeature.STOP), false);
  assert.equal(mowerAdvertisesFeature(mower(LawnMowerFeature.START_MOWING | LawnMowerFeature.STOP), LawnMowerFeature.STOP), true);
  assert.equal(mowerAdvertisesFeature(mower(LawnMowerFeature.START_MOWING | LawnMowerFeature.DOCK), LawnMowerFeature.STOP), false);
});

test("standard mower actions follow Home Assistant supported_features", () => {
  const startOnly = mower(LawnMowerFeature.START_MOWING);

  assert.equal(
    mowerSupportsFeature(startOnly, LawnMowerFeature.START_MOWING),
    true,
  );
  assert.equal(mowerSupportsFeature(startOnly, LawnMowerFeature.PAUSE), false);
  assert.equal(mowerSupportsFeature(startOnly, LawnMowerFeature.DOCK), false);
});

test("explicit zero features hides every standard mower action", () => {
  const readOnly = mower(0);

  assert.equal(
    mowerSupportsFeature(readOnly, LawnMowerFeature.START_MOWING),
    false,
  );
  assert.equal(mowerSupportsFeature(readOnly, LawnMowerFeature.PAUSE), false);
  assert.equal(mowerSupportsFeature(readOnly, LawnMowerFeature.DOCK), false);
});

test("legacy custom mower entities without metadata retain existing controls", () => {
  const legacy = mower();

  assert.equal(
    mowerSupportsFeature(legacy, LawnMowerFeature.START_MOWING),
    true,
  );
  assert.equal(mowerSupportsFeature(legacy, LawnMowerFeature.PAUSE), true);
  assert.equal(mowerSupportsFeature(legacy, LawnMowerFeature.DOCK), true);
});

test("an unknown dashboard schema preserves native feature flags", () => {
  const entity = mower(LawnMowerFeature.PAUSE | LawnMowerFeature.DOCK);
  assert.equal(needsStandardMowerView(entity), false);
  entity.attributes.mower_dashboard_schema = 1;
  assert.equal(needsStandardMowerView(entity), false);
  entity.attributes.mower_dashboard_schema = 2;
  assert.equal(needsStandardMowerView(entity), true);
  assert.equal(mowerSupportsFeature(entity, LawnMowerFeature.PAUSE), true);
  assert.equal(mowerSupportsFeature(entity, LawnMowerFeature.DOCK), true);
  assert.equal(mowerSupportsFeature(entity, LawnMowerFeature.START_MOWING), false);
});

test("standard start requires both target sources to allow whole-area mowing", () => {
  const entity = mower(1);
  assert.equal(standardStartAllowed(entity), true);
  const selector = (state: string) => ({ ...entity, entity_id: "select.garden_mowing_action", state });
  for (const state of ["Zone", "Spot", "Edge", "unknown", "unavailable", ""]) {
    assert.equal(standardStartAllowed(entity, selector(state)), false);
  }
  assert.equal(standardStartAllowed(entity, selector("All area")), true);
  for (const action of ["zone", "edge", "spot"]) {
    entity.attributes.selected_mowing_action = action;
    assert.equal(standardStartAllowed(entity, selector("All area")), false);
  }
});
