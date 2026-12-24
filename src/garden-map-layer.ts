import { css, nothing, svg } from "lit";
import { zoneSettings, type GardenAreaKind, type GardenGeometry, type GardenPoint, type GardenSettings } from "./garden-map-logic";

/** An unsaved direction shown while its slider moves; no zone means the whole garden. */
export type StripePreview = { zone?: number; direction: number };

export type GardenLayerModel = {
  geometry: GardenGeometry;
  settings: GardenSettings;
  preview?: StripePreview;
  rotation: number;
  width: number;
  height: number;
  kind: GardenAreaKind;
  selected: ReadonlySet<string>;
  /** A run in progress shows stripes only along its route, so none until a route is known. */
  running: boolean;
  /** Route of the current run. Its lanes show as fresh stripes on longer grass. */
  trail: number[][][];
  laneWidth: number;
  unitsPerScreenPixel: number;
};

const outline = (points: GardenPoint[]) => `M${points.map((point) => point.join(" ")).join("L")}`;

export function renderGardenLayer(model: GardenLayerModel) {
  const { geometry, unitsPerScreenPixel: unit } = model;
  const lawns = geometry.areas.filter((area) => area.kind === "lawn");
  const lane = Math.max(model.width, model.height) / 30;
  const cutting = model.running;
  const angle = (zone: number) => {
    const preview = model.preview;
    if (preview && (preview.zone === undefined || preview.zone === zone)) return (preview.direction + model.rotation) % 180;
    return zoneSettings(model.settings, zone)?.stripeAngle;
  };
  const stripes = lawns.map((lawn) => svg`
    <path d=${`${outline(lawn.points)}Z`} fill=${angle(lawn.number) === undefined ? "var(--garden-grass)" : `url(#stripes-${lawn.number})`} />`);
  return svg`
    <defs>
      ${lawns.map((lawn) => svg`<pattern id=${`stripes-${lawn.number}`} patternUnits="userSpaceOnUse"
        width=${lane * 2} height=${lane * 2} patternTransform=${`rotate(${angle(lawn.number) ?? 0})`}>
        <rect class="stripe-light" width=${lane * 2} height=${lane * 2} />
        <rect class="stripe-dark" width=${lane * 2} height=${lane} /></pattern>`)}
      ${cutting ? svg`<mask id="fresh" maskUnits="userSpaceOnUse" x="0" y="0" width=${model.width} height=${model.height}>
        ${model.trail.map((segment) => svg`<polyline points=${segment.map((point) => point.join(",")).join(" ")}
          fill="none" stroke="#fff" stroke-width=${model.laneWidth} stroke-linecap="round" stroke-linejoin="round" />`)}
      </mask>` : nothing}
    </defs>
    ${geometry.paths.map((path) => svg`<path class="garden-path" d=${outline(path)} stroke-width=${10 * unit} />`)}
    ${lawns.map((lawn) => svg`<path class="lawn" data-area=${lawn.key} d=${`${outline(lawn.points)}Z`} />`)}
    <g class="stripes" mask=${cutting ? "url(#fresh)" : nothing}>${stripes}</g>
    ${lawns.map((lawn) => svg`<path class=${`lawn-rim${model.kind === "lawn" && model.selected.has(lawn.key) ? " selected" : ""}`}
      d=${`${outline(lawn.points)}Z`} />`)}
    ${geometry.forbidden.map((area) => svg`<path class="no-go" d=${`${outline(area)}Z`} />`)}
    ${model.kind === "lawn" ? nothing : geometry.areas.filter((area) => area.kind === model.kind).map((area) => svg`
      <path class=${`${area.kind}${model.selected.has(area.key) ? " selected" : ""}`}
        data-area=${area.kind === "spot" ? area.key : nothing} d=${`${outline(area.points)}Z`} />`)}
    ${geometry.dock ? svg`<g class="dock" transform=${`translate(${geometry.dock.join(" ")}) scale(${unit})`}>
      <rect x="-13" y="-13" width="26" height="26" rx="8" /><path d="M-6 0 0-6 6 0M-4-1V6H4V-1" /></g>` : nothing}`;
}

export const gardenMapStyles = css`
  :host([garden]) {
    --garden-ground:color-mix(in srgb, var(--map-surface) 84%, #7f9a62);
    --garden-long:#a9c48c; --garden-grass:#76ab4e; --garden-light:#7fb556; --garden-dark:#5f9a3e;
    --garden-rim:#4c7f31; --garden-path:color-mix(in srgb, var(--map-text) 18%, var(--garden-ground));
    min-height:0;
  }
  :host([garden][night]) {
    --garden-ground:color-mix(in srgb, var(--map-surface) 86%, #12402f);
    --garden-long:#24463a; --garden-grass:#33704a; --garden-light:#39784f; --garden-dark:#2b6143; --garden-rim:#79c795;
  }
  .garden .canvas { background:var(--garden-ground); }
  .garden .map-canvas { cursor:default; }
  .garden .map-canvas.at-fit { touch-action:pan-y; }
  .garden .lawn, .garden .spot { cursor:pointer; }
  .garden-path { fill:none; stroke:var(--garden-path); stroke-linecap:round; stroke-linejoin:round; }
  .lawn { fill:var(--garden-long); }
  .stripes { pointer-events:none; }
  .stripe-light { fill:var(--garden-light); }
  .stripe-dark { fill:var(--garden-dark); }
  .over-world .lawn, .over-world .stripes { opacity:.72; }
  .lawn-rim { fill:none; stroke:var(--garden-rim); stroke-width:1.5; stroke-opacity:.6;
    vector-effect:non-scaling-stroke; stroke-linejoin:round; pointer-events:none; }
  .lawn-rim.selected { stroke:var(--map-accent); stroke-width:4; stroke-opacity:1; }
  .no-go { fill:var(--garden-ground); fill-opacity:.75; stroke:var(--mower-error, #db4437); stroke-width:1.5;
    stroke-dasharray:5 4; vector-effect:non-scaling-stroke; pointer-events:none; }
  .edge, .spot { fill:none; stroke:var(--map-surface); stroke-width:2.5; stroke-dasharray:6 5;
    vector-effect:non-scaling-stroke; stroke-linejoin:round; pointer-events:none; }
  .spot { fill:var(--map-surface); fill-opacity:.18; pointer-events:auto; }
  .edge.selected, .spot.selected { stroke:var(--map-accent); stroke-width:5; stroke-dasharray:none; }
  .dock rect { fill:var(--map-surface); stroke:var(--garden-rim); stroke-width:1.5; }
  .dock path { fill:none; stroke:var(--map-text); stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
  .garden .mower { transition:transform 1.2s ease-out; }
  .garden .position-halo { fill-opacity:.1; stroke-opacity:.3; }
  .area-label { position:absolute; transform:translate(-50%,-50%); display:grid; gap:0; min-height:44px;
    width:max-content; max-width:200px; padding:4px 13px; border:2px solid transparent; border-radius:22px; line-height:1.25;
    font-size:13px; font-weight:500; white-space:nowrap; color:var(--map-text); background:var(--map-surface);
    pointer-events:auto; }
  .area-label:hover:not(:disabled) { background:var(--map-surface); }
  .area-label[aria-pressed="true"] { color:var(--map-text); border-color:var(--map-accent); background:var(--map-surface); }
  .area-label span { overflow:hidden; text-overflow:ellipsis; }
  .area-label span + span { font-weight:400; color:var(--map-muted); }
  .area-label.crowded:not(:focus-visible) { opacity:0; pointer-events:none; }
  .area-name { position:absolute; transform:translate(-50%,-50%); font-size:13px; font-weight:500; white-space:nowrap;
    color:var(--map-text); text-shadow:0 0 3px var(--map-surface), 0 0 6px var(--map-surface); }
  .garden-tools { position:absolute; right:8px; bottom:8px; display:flex; gap:6px; }
  .garden-tools button { min-width:44px; min-height:44px; border-radius:22px; background:var(--map-surface); }
  .garden-note { position:absolute; left:8px; top:8px; max-width:calc(100% - 16px); padding:4px 10px; border-radius:12px;
    box-sizing:border-box; font-size:12px; color:var(--map-text); background:var(--map-surface); pointer-events:none; }
  @media (prefers-reduced-motion:reduce) { .garden .mower { transition:none; } }
`;
