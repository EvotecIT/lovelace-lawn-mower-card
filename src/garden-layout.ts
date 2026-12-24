import { css, html, nothing, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { CardAppearance } from "./card-appearance";
import type { DisplayAction } from "./card-customization";
import type { GardenAreaKind, GardenStage } from "./garden-map-logic";
import type { NumberControlSettings } from "./card-logic";
import type { TranslationKey } from "./localization";

export type GardenView = "map" | "camera" | "history";

/** One saved mower setting, with the limits its Home Assistant number reports. */
export type GardenAdjustment = {
  key: "height" | "direction";
  label: string;
  value: number;
  text: string;
  limits: Pick<NumberControlSettings, "min" | "max" | "step">;
};

export type GardenLayoutModel = {
  t(key: TranslationKey, params?: Record<string, string | number>): string;
  title: string;
  stateKey: string;
  subtitle: string;
  battery?: string;
  appearance: CardAppearance;
  locale: string;
  busy: boolean;
  stage: GardenStage;
  /** Map, camera or history; whichever the bottom row has chosen. */
  media: unknown;
  view: GardenView;
  aspect: number;
  /** Kinds of target this garden offers; empty when the map can't be used to choose. */
  kinds: GardenAreaKind[];
  kind: GardenAreaKind;
  notice?: string;
  settings?: {
    summary: string;
    open: boolean;
    adjustable: boolean;
    adjustments: GardenAdjustment[];
    hint: string;
  };
  progress?: { percent: number; percentText: string; left?: string; area?: string };
  main?: { label: string; icon: string; hint?: string; disabled: boolean; handler(): void | Promise<void> };
  secondary: DisplayAction[];
  links: Array<{ label: string; icon: string; pressed?: boolean; handler(event: Event): void }>;
  alerts: unknown;
  feedback?: { message: string; error: boolean };
  confirmation: unknown;
  /** Settings sheet and any configured tiles. */
  extra: unknown;
  onKind(kind: GardenAreaKind): void;
  onAdjustOpen(): void;
  onAdjustInput(key: GardenAdjustment["key"], value: number): void;
  onAdjust(key: GardenAdjustment["key"], value: number): void;
  onMoreInfo(): void;
};

const KIND_LABEL = { lawn: "garden.lawns", edge: "garden.edges", spot: "common.spots" } as const;

function renderChooser(model: GardenLayoutModel) {
  if (model.kinds.length < 2) return nothing;
  return html`<div class="garden-kinds" role="group" aria-label=${model.t("garden.choose")}>
    ${model.kinds.map((kind) => html`<button type="button" aria-pressed=${String(kind === model.kind)}
      @click=${() => model.onKind(kind)}>${model.t(KIND_LABEL[kind])}</button>`)}
  </div>`;
}

function renderSettings(model: GardenLayoutModel) {
  const settings = model.settings;
  if (!settings) return nothing;
  return html`<div class="garden-settings">
    <div class="garden-settings-line">
      <span>${settings.summary}</span>
      ${settings.adjustable ? html`<button type="button" class="garden-adjust" aria-expanded=${String(settings.open)} @click=${model.onAdjustOpen}>
        ${model.t("garden.adjust")}</button>` : nothing}
    </div>
    ${settings.adjustable && settings.open ? html`<div class="garden-adjustments">
      ${settings.adjustments.map((item) => html`<label>
        <span>${item.label}<strong>${item.text}</strong></span>
        <input type="range" min=${item.limits.min} max=${item.limits.max} step=${item.limits.step}
          .value=${String(item.value)} aria-valuetext=${item.text} ?disabled=${model.busy}
          @input=${(event: Event) => model.onAdjustInput(item.key, Number((event.currentTarget as HTMLInputElement).value))}
          @change=${(event: Event) => model.onAdjust(item.key, Number((event.currentTarget as HTMLInputElement).value))} />
      </label>`)}
      <p>${settings.hint}</p>
    </div>` : nothing}
  </div>`;
}

function renderProgress(model: GardenLayoutModel) {
  const progress = model.progress;
  if (!progress) return nothing;
  return html`<div class="garden-progress">
    <div class="garden-progress-line"><strong>${progress.percentText}</strong>
      ${progress.left ? html`<span>${progress.left}</span>` : nothing}</div>
    <div class="garden-bar" role="progressbar" aria-label=${model.t("garden.progress")} aria-valuemin="0" aria-valuemax="100"
      aria-valuenow=${Math.round(progress.percent)}><span style=${`width:${progress.percent}%`}></span></div>
    ${progress.area ? html`<span class="garden-muted">${progress.area}</span>` : nothing}
  </div>`;
}

export function renderGardenLayout(model: GardenLayoutModel): TemplateResult {
  const { main, feedback } = model;
  return html`
    <ha-card class=${`garden-card${model.appearance.classes}`} style=${styleMap(model.appearance.styles)} lang=${model.locale}>
      <div class="garden-layout">
        <button type="button" class="garden-header" @click=${model.onMoreInfo}>
          <span class=${`tile-icon state-${model.stateKey}`} aria-hidden="true"><ha-icon icon="mdi:robot-mower"></ha-icon></span>
          <span class="garden-title"><strong>${model.title}</strong><span>${model.subtitle}</span></span>
          ${model.battery ? html`<span class="garden-battery"><ha-icon icon="mdi:battery" aria-hidden="true"></ha-icon>${model.battery}</span>` : nothing}
        </button>
        <div class=${`garden-media view-${model.view}`} style=${`--garden-aspect:${model.aspect}`}>${model.media}</div>
        <div class="garden-controls">
          ${model.alerts}
          ${model.notice ? html`<p class="garden-notice">${model.notice}</p>` : nothing}
          ${model.stage === "idle" ? html`${renderChooser(model)}${renderSettings(model)}` : renderProgress(model)}
          ${main ? html`<div class="garden-main">
            <button type="button" class="garden-start" ?disabled=${main.disabled} @click=${main.handler}>
              <ha-icon icon=${main.icon} aria-hidden="true"></ha-icon><span>${main.label}</span></button>
            ${main.hint ? html`<span class="garden-muted">${main.hint}</span>` : nothing}
          </div>` : nothing}
          ${model.secondary.length ? html`<div class="garden-secondary">${model.secondary.map((action) => html`
            <button type="button" ?disabled=${action.disabled} @click=${action.handler}
              aria-expanded=${action.expanded === undefined ? nothing : String(action.expanded)}>
              ${action.icon ? html`<ha-icon icon=${action.icon} aria-hidden="true"></ha-icon>` : nothing}<span>${action.label}</span>
            </button>`)}</div>` : nothing}
          ${model.confirmation}
          ${feedback ? html`<div class=${`action-feedback${feedback.error ? " error" : ""}`} role=${feedback.error ? "alert" : "status"}>
            <ha-icon icon=${feedback.error ? "mdi:alert-circle-outline" : "mdi:wifi-sync"} aria-hidden="true"></ha-icon>
            <span>${feedback.message}</span></div>` : nothing}
          ${model.links.length ? html`<div class="garden-links">${model.links.map((link) => html`
            <button type="button" aria-pressed=${link.pressed === undefined ? nothing : String(link.pressed)} @click=${link.handler}>
              <ha-icon icon=${link.icon} aria-hidden="true"></ha-icon><span>${link.label}</span></button>`)}</div>` : nothing}
          ${model.extra}
        </div>
      </div>
    </ha-card>`;
}

export const gardenLayoutStyles = css`
  .garden-layout { display:grid; grid-template-columns:minmax(0,1fr); }
  .garden-layout button { margin:0; font:inherit; color:var(--mower-text); cursor:pointer; }
  .garden-layout button:disabled { cursor:default; opacity:.5; }
  .garden-layout button:focus-visible { outline:2px solid var(--mower-accent); outline-offset:2px; }
  .garden-header { display:flex; align-items:center; gap:12px; min-width:0; padding:14px 16px; border:0; border-radius:0;
    background:none; text-align:start; }
  .garden-layout .garden-header:focus-visible { outline-offset:-3px; }
  .garden-title { display:grid; flex:1; min-width:0; line-height:1.35; }
  .garden-title strong { overflow:hidden; font-size:1rem; font-weight:500; text-overflow:ellipsis; white-space:nowrap; }
  .garden-title span { color:var(--mower-muted); font-size:.875rem; }
  .garden-battery { display:flex; flex:none; align-items:center; gap:4px; font-size:.875rem; font-variant-numeric:tabular-nums; }
  .garden-battery ha-icon { --mdc-icon-size:18px; color:var(--mower-muted); }
  .garden-media { position:relative; min-width:0; overflow:hidden; aspect-ratio:var(--garden-aspect,1.2); max-height:560px; }
  .garden-media > * { height:100%; }
  .garden-media > img { display:block; width:100%; object-fit:contain; }
  .garden-media > img.map-fit-cover { object-fit:cover; }
  .garden-media > [hidden] { display:none; }
  .garden-media .camera-panel { aspect-ratio:auto; border:0; border-radius:0; }
  .garden-media lawn-mower-task-history { display:block; overflow:auto; overscroll-behavior:contain; }
  .garden-media.view-history { height:min(460px,70vh); aspect-ratio:auto; }
  .garden-controls { display:grid; grid-template-columns:minmax(0,1fr); align-content:start; gap:14px; min-width:0; padding:16px; }
  .garden-kinds { display:grid; grid-auto-columns:minmax(0,1fr); grid-auto-flow:column; gap:4px; padding:4px;
    border-radius:var(--mower-radius-inner); background:var(--mower-fill-strong); }
  .garden-kinds button { min-height:44px; padding:4px 8px; border:0; border-radius:var(--mower-radius-control);
    background:none; color:var(--mower-muted); }
  .garden-kinds button[aria-pressed="true"] { background:var(--mower-surface); color:var(--mower-text); font-weight:500; }
  .garden-settings { display:grid; gap:12px; }
  .garden-settings-line { display:flex; align-items:center; justify-content:space-between; gap:12px; }
  .garden-layout .garden-adjust { flex:none; min-height:44px; margin-inline-end:-8px; padding:4px 8px; border:0; background:none;
    color:var(--mower-accent); font-weight:500; }
  .garden-adjustments { display:grid; gap:14px; }
  .garden-adjustments label { display:grid; gap:6px; }
  .garden-adjustments label > span { display:flex; justify-content:space-between; gap:12px; }
  .garden-adjustments strong { font-weight:500; font-variant-numeric:tabular-nums; }
  .garden-adjustments input { width:100%; min-height:32px; margin:0; accent-color:var(--mower-accent); }
  .garden-adjustments p, .garden-notice { margin:0; color:var(--mower-muted); font-size:.8125rem; line-height:1.45; }
  .garden-muted { color:var(--mower-muted); font-size:.875rem; }
  .garden-main { display:grid; gap:8px; justify-items:center; text-align:center; }
  .garden-layout .garden-start { display:flex; align-items:center; justify-content:center; gap:8px; width:100%; min-height:52px;
    padding:8px 16px; border:0; border-radius:var(--mower-radius-inner); background:var(--mower-accent);
    color:var(--text-primary-color,#fff); font-size:1rem; font-weight:500; }
  .garden-start span { min-width:0; overflow-wrap:anywhere; }
  .garden-secondary { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr)); gap:8px; }
  .garden-secondary button { display:flex; align-items:center; justify-content:center; gap:8px; min-height:48px; padding:8px 12px;
    border:1px solid var(--mower-border); border-radius:var(--mower-radius-inner); background:none; }
  .garden-secondary button:hover:not(:disabled) { background:var(--mower-fill); }
  .garden-progress { display:grid; gap:8px; }
  .garden-progress-line { display:flex; align-items:baseline; justify-content:space-between; gap:12px; }
  .garden-progress-line strong { font-size:2rem; font-weight:500; line-height:1.1; font-variant-numeric:tabular-nums; }
  .garden-bar { height:8px; overflow:hidden; border-radius:4px; background:var(--mower-fill-strong); }
  .garden-bar span { display:block; height:100%; border-radius:4px; background:var(--mower-accent); }
  .garden-links { display:flex; justify-content:space-around; gap:4px; padding-top:6px; border-top:1px solid var(--mower-hairline); }
  .garden-links button { display:grid; flex:1; justify-items:center; gap:2px; min-width:0; min-height:52px; padding:6px 2px; border:0;
    border-radius:var(--mower-radius-control); background:none; color:var(--mower-muted); font-size:.8125rem; }
  .garden-links button[aria-pressed="true"] { color:var(--mower-accent); }
  .garden-links button span { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  @container (min-width:720px) {
    .garden-layout { grid-template-columns:minmax(0,1.6fr) minmax(300px,1fr); grid-template-rows:auto 1fr; }
    .garden-header { grid-column:2; grid-row:1; }
    .garden-media { grid-column:1; grid-row:1 / 3; aspect-ratio:auto; min-height:480px; max-height:none; }
    .garden-media.view-history { height:auto; }
    .garden-media.view-history lawn-mower-task-history { position:absolute; inset:0; }
    .garden-controls { grid-column:2; grid-row:2; padding-top:4px; }
  }
`;
