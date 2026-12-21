import type { CommandPlan } from "./command-plan";
import type { SeasonSources } from "./season-logic";
import type { DisplayTile, DisplayAction, HeroSection } from "./card-customization";
import type { CardAppearance } from "./card-appearance";
import { styleMap } from "lit/directives/style-map.js";
import { looseTabColumns } from "./label-fit";
import { renderSummary, renderTiles, renderCustomActions } from "./customization-view";
import { html, nothing, type TemplateResult } from "lit";
import {
  type MapFit,
  type MapPosition,
} from "./map-presentation";
import { renderMowingMission } from "./mowing-mission";
import type { MowingAreaProgress } from "./mowing-progress";

import type { HeroImagePosition } from "./hero-image";
import type { WorldTileConfig } from "./mowing-map";
import type { MowerSize } from "./mowing-map-logic";
import { renderHeroMedia } from "./hero-media";
import { dashboardMainView, renderDashboardAside, renderDashboardHeader } from "./dashboard-layout";
import { renderHeroActions, renderHeroActionFeedback } from "./hero-actions";
export { heroLayoutStyles } from "./hero-layout-styles";
import type { SupportedLocale, Translator } from "./localization";
import {
  showHeroViewTabs,
  tabColumns,
  type HeroView,
} from "./hero-views";

export type { HeroView } from "./hero-views";

export type HeroLayoutModel = {
  dashboard?: boolean;
  dashboardPanels?: readonly ("camera" | "mission")[];
  t: Translator;
  locale: SupportedLocale;
  title: string;
  label?: string;
  subtitle: string;
  stateLabel: string;
  stateKey: string;
  battery?: string;
  progress?: string;
  progressLabel?: string;
  coverage?: string;
  nextRun?: string;
  coverageLabel?: string;
  remainingMinutes?: number;
  area?: MowingAreaProgress;
  mowingMapPath?: string;
  taskHistoryPath?: string;
  seasonSources?: SeasonSources;
  scheduleOutcomes?: unknown;
  mapBackground?: string;
  /** Mower entity for map services such as set_georeference. */
  mowerEntityId?: string;
  worldTiles?: WorldTileConfig;
  /** Real mower footprint in mm for the map marker; null keeps the fixed icon. */
  mowerSize?: MowerSize | null;
  markerImage?: string;
  worldDim?: number;
  /** Mower entity whose saved photos the Photos view lists. */
  photoEntityId?: string;
  mapSavedPreview?: boolean;
  heroImage?: string;
  heroImagePosition?: HeroImagePosition;
  activeView: HeroView;
  availableViews: readonly HeroView[];
  mapUrl?: string;
  mapFit: MapFit;
  mapPosition: MapPosition;
  mapStatus?: TemplateResult;
  pointCloudPath?: string;
  pointCloudNeedsConfirmation?: boolean;
  pointCloudMounted: boolean;
  mediaVisible?: boolean;
  pointCloudLoadError?: string;
  cameraEntity?: object;
  cameraMounted: boolean;
  cameraRenderKey?: string;
  cameraReconnecting: boolean;
  cameraBlockReason?: string;
  cameraPreviewUrl?: string;
  controls?: TemplateResult;
  /** Controls are one settings row, which reads best after the actions. */
  settingsSheet?: boolean;
  /** Errors and what keeps the mower from mowing; empty when nothing needs attention. */
  alerts?: TemplateResult | typeof nothing;
  recentConditions?: TemplateResult | typeof nothing;
  customSectionOrder?: boolean;
  summary: DisplayTile[];
  tiles: DisplayTile[];
  customActions: DisplayAction[];
  helperActions?: DisplayAction[];
  showCustomActionLabel?: boolean;
  confirmation?: TemplateResult;
  sections: HeroSection[];
  details?: TemplateResult;
  density?: "comfortable" | "compact";
  theme?: "dark" | "auto";
  appearance: CardAppearance;
  appearanceContext?: object;
  tileColumns?: number;
  hass: object;
  supportsStart: boolean;
  supportsPause: boolean;
  supportsDock: boolean;
  supportsCancelTask: boolean;
  supportsStop?: boolean;
  canStart: boolean;
  /** The Start button has opened the area menu; it then reads as Cancel. */
  startMenuOpen?: boolean;
  canPause: boolean;
  canDock: boolean;
  canCancelTask: boolean;
  canStop?: boolean;
  commands: CommandPlan;
  dockActionLabel: string;
  taskPreservingDockAction?: DisplayAction;
  maintenancePointAvailable?: boolean;
  actionFeedback?: {
    message: string;
    error: boolean;
  };
  showDefaultActions: boolean;
  showHelperActions: boolean;
  onView(view: HeroView): void;
  onStart(): void | Promise<void>;
  onPause(): void | Promise<void>;
  onDock(): void | Promise<void>;
  onCancelTask(): void | Promise<void>;
  onStop?(): void | Promise<void>;
  onMaintenancePoint?(): void | Promise<void>;
  /** Built-in Dreame patrols, shown after Dock when the integration offers them. */
  patrolActions?: Array<{ label: string; icon?: string; disabled: boolean; handler(): void | Promise<void> }>;
  onMoreInfo(): void;
  /** Opens the week plan; Next run is only a button when there is one to show. */
  onNextRun?(): void;
  /** The More menu holds helpers that don't fit on the action row. */
  moreMenuOpen?: boolean;
  /** Buttons that fit on the action row at the card's width; unknown keeps the default. */
  actionRowCapacity?: number;
  onMoreMenu?(open: boolean, restoreFocus?: boolean): void;
};

function renderMetric(icon: string, label: string, value: string, variant?: string, onClick?: () => void): TemplateResult {
  const content = html`
    <ha-icon .icon=${icon}></ha-icon>
    <span class="hero-metric-copy">
      <span class="hero-metric-label">${label}</span>
      <strong>${value}</strong>
    </span>`;
  // A metric with more behind it (the week plan behind Next run) is a button.
  return onClick
    ? html`<button type="button" class=${`hero-metric${variant ? ` ${variant}` : ""} actionable`} @click=${onClick}>${content}</button>`
    : html`<div class=${`hero-metric${variant ? ` ${variant}` : ""}`}>${content}</div>`;
}

function renderTab(
  model: HeroLayoutModel,
  view: HeroView,
  label: string,
  icon: string,
): TemplateResult {
  const selected = model.activeView === view;
  return html`
    <button
      class=${`hero-tab${selected ? " selected" : ""}`}
      role="tab"
      aria-selected=${selected ? "true" : "false"}
      aria-label=${label}
      @click=${() => model.onView(view)}
    >
      <ha-icon .icon=${icon}></ha-icon>
      <span>${label}</span>
    </button>
  `;
}

export function renderHeroLayout(model: HeroLayoutModel): TemplateResult {
  const cameraAside = model.dashboard && model.dashboardPanels?.includes("camera") !== false;
  const missionAside = model.dashboard && model.dashboardPanels?.includes("mission") !== false;
  const hasAside = (cameraAside && model.availableViews.includes("camera")) || missionAside;
  const mainView = model.dashboard && cameraAside ? dashboardMainView(model) : model.activeView;
  const mainModel = { ...model, activeView: mainView };
  const overview = mainView === "overview" && !model.dashboard;
  const tabs: ReadonlyArray<{
    view: HeroView;
    label: string;
    icon: string;
  }> = [
    {
      view: "overview",
      label: model.t("hero.overview"),
      icon: "mdi:view-dashboard-outline",
    },
    { view: "map", label: model.t("hero.map"), icon: "mdi:map-outline" },
    {
      view: "point-cloud",
      label: model.t("action.pointCloud"),
      icon: "mdi:rotate-3d-variant",
    },
    {
      view: "camera",
      label: model.t("hero.camera"),
      icon: "mdi:video-wireless-outline",
    },
    { view: "photos", label: model.t("hero.photos"), icon: "mdi:image-multiple-outline" },
    { view: "history", label: model.t("history.title"), icon: "mdi:history" },
  ];
  // Stats without a value are left out; an idle mower shows its next run in place of mission progress.
  const metrics = [
    model.battery ? renderMetric("mdi:battery-high", model.t("hero.battery"), model.battery) : undefined,
    model.nextRun
      ? renderMetric("mdi:calendar-clock", model.t("hero.nextRun"), model.nextRun, "next-run", model.onNextRun)
      : model.progress ? renderMetric("mdi:progress-clock", model.progressLabel || model.t("hero.mission"), model.progress) : undefined,
    model.coverage ? renderMetric("mdi:grass", model.coverageLabel || model.t("hero.coverage"), model.coverage) : undefined,
  ].filter((metric): metric is TemplateResult => Boolean(metric));
  // With an interactive map the mission sits inside the fixed-height stage, so
  // Overview and Map keep the same card height.
  const missionInStage = !model.dashboard && model.activeView === "map" && Boolean(model.mowingMapPath);
  const showControls = !model.customSectionOrder && Boolean(model.controls);
  const controlsAfterActions = showControls && model.settingsSheet && !model.dashboard;
  const controlsBeforeActions = showControls && !controlsAfterActions;
  const tabBar = showHeroViewTabs(model.availableViews)
    ? html`
        <nav
          class=${`hero-tabs${model.availableViews.length > 3 ? " many-views" : ""}`}
          style=${`--tab-columns:${tabColumns(model.availableViews.length)};--tab-columns-loose:${looseTabColumns(model.availableViews.length)}`}
          role="tablist"
          aria-label=${model.t("hero.viewLabel")}
        >
          ${tabs
            .filter(({ view }) => model.availableViews.includes(view))
            .map(({ view, label, icon }) =>
              renderTab(model, view, label, icon),
            )}
        </nav>
      `
    : nothing;
  const selectors = html`<div class=${`hero-selectors${controlsAfterActions ? " after-actions" : ""}`} aria-label=${model.t("hero.selectionsLabel")}>${model.controls}</div>`;
  return html`
    <ha-card class=${`hero-card${model.dashboard ? " dashboard-card" : ""}${model.dashboard && !hasAside ? " dashboard-no-aside" : ""}${model.density === "compact" ? " density-compact" : ""}${model.theme === "auto" ? " theme-auto" : ""}${model.appearance.classes}`} style=${styleMap(model.appearance.styles)} lang=${model.locale}>
      <div class="hero-shell">
        ${model.dashboard ? html`${renderDashboardHeader(model)}
          <div class="dashboard-command-panel">${model.alerts || nothing}${renderHeroActions(model)}${renderHeroActionFeedback(model)}</div>
          ${tabBar}` : nothing}
        <section class=${`hero-stage view-${mainView}${model.mowingMapPath ? " interactive-map" : ""}`}>
          ${renderHeroMedia(mainModel, model.dashboard && cameraAside ? ["overview", "map", "point-cloud", "photos", "history"] : undefined)}
          ${mainView === "map" && !model.mowingMapPath ? model.mapStatus : nothing}
          <div class="hero-scrim" aria-hidden="true"></div>

          ${!model.dashboard ? html`<div class="hero-heading">
            <div class="hero-title-block">
              ${model.label ? html`<span class="hero-eyebrow">${model.label}</span>` : nothing}
              <h2>${model.title}</h2>
              ${model.subtitle.trim().toLowerCase() !== model.stateLabel.trim().toLowerCase()
                ? html`<span class="hero-subtitle">${model.subtitle}</span>` : nothing}
            </div>
            <div class=${`hero-state state-${model.stateKey}`}>
              <span class="hero-state-dot" aria-hidden="true"></span>
              <span>${model.stateLabel}</span>
            </div>
          </div>` : nothing}

          ${overview && metrics.length
            ? html`<div class="hero-metrics" style=${`--hero-metric-count:${metrics.length}`}>${metrics}</div>`
            : nothing}
          ${missionInStage ? renderMowingMission(model) : nothing}
        </section>

        ${!model.dashboard && model.summary.length ? html`<div class="hero-summary">${renderSummary(model.summary)}</div>` : nothing}

        ${model.dashboard ? renderDashboardAside(model)
          : model.activeView === "map" && !missionInStage ? renderMowingMission(model) : nothing}

        ${!model.dashboard ? tabBar : nothing}

        ${!model.dashboard ? model.alerts || nothing : nothing}
        ${controlsBeforeActions ? selectors : nothing}
        ${!model.dashboard ? renderHeroActionFeedback(model) : nothing}
        ${!model.dashboard ? renderHeroActions(model) : nothing}
        ${controlsAfterActions ? selectors : nothing}
        ${model.recentConditions || nothing}
        ${model.sections.some(section => section === "tiles" ? model.tiles.length : section === "actions" ? model.customActions.length : section === "controls" ? model.customSectionOrder && model.controls : model.details)
          ? html`<div class="hero-customization">${model.sections.map(section => {
            if (section === "tiles") return renderTiles(model.tiles, model.tileColumns);
            if (section === "actions") return renderCustomActions(model.customActions, model.t("action.custom"), { showTitle: model.showCustomActionLabel });
            if (section === "details") return model.details || nothing;
            return model.customSectionOrder && model.controls ? html`<div class="hero-selectors" aria-label=${model.t("hero.selectionsLabel")}>${model.controls}</div>` : nothing;
          })}</div>` : nothing}
      </div>
    </ha-card>
  `;
}
