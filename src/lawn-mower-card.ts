import { clockOptions, formatNextRun, nextScheduledRun } from "./next-run";
import { actionRowCapacity } from "./hero-actions";
import { fitLabelRows, textOverflow } from "./label-fit";
import { renderMediaSwitch, resolveStandardMedia, standardMediaViews, type StandardMediaView } from "./media-switch";
import { renderCameraStream } from "./camera-stream";
import { keyed } from "lit/directives/keyed.js";
import { renderGardenLayout, type GardenAdjustment, type GardenView } from "./garden-layout";
import {
  duration, everyLawnDrawn, gardenStage, gardenStart, gardenTarget, selectableAreas, targetNames, targetSettings, targetArea,
  toggleArea, zoneSettings,
  type GardenArea, type GardenAreaKind, type GardenMap, type GardenTarget,
} from "./garden-map-logic";
import { cardGridOptions, renderTile, tileSecondary, type GridOptions } from "./tile-layout";
import { maintenanceParts, renderMaintenancePanel, type MaintenancePartKey } from "./maintenance";
import { ForecastSubscription, renderWeekPlan, weekPlan, type DayForecast } from "./week-plan";
import { withoutDevicePrefix } from "./display-names";
import { commandPlan, type CommandPlan } from "./command-plan";
import { cardAppearance } from "./card-appearance";
import { styleMap } from "lit/directives/style-map.js";
import "./action-confirmation";
import "./area-start-menu";
import { discoverAreaStartControl, type AreaStartControl } from "./area-controls";
import { areaStartContextMatches, type AreaStartContext } from "./area-start-context";
import { actionErrorDetail } from "./action-error";
import { summaryItems, controlGroups, configuredTile, configuredActionStillAvailable, conditionMatches, contentMode, selectContent, summaryConfig, heroSections, tileColumns, type DisplayTile, type DisplayAction } from "./card-customization";
import { customActionLabels, renderSummary, renderTiles } from "./customization-view";
import {
  homeAssistantAttributeValue,
  homeAssistantLocaleMatches,
  homeAssistantState,
  translatedDreameEntityValue,
} from "./entity-presentation";
import { LitElement, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";

import "./lawn-mower-card-editor";
import { mowerHassChanged } from "./card-update-scope";
import { MediaVisibility } from "./media-visibility";
import { ViewingAction, validateViewingAction } from "./viewing-action";
import { markerImageUrl, mowerMarkerSize, mowingMapPath } from "./mowing-map-logic";
import { photoAlbumAvailable } from "./photo-album-logic";
import { remainingMinutes, mowingAreaProgress, type MowingAreaProgress } from "./mowing-progress";

import {
  getStubConfig,
  worldTileConfig,
  type HassEntity,
  type HomeAssistant,
  type LawnMowerActionConfig,
  type LawnMowerCardConfig,
} from "./card-config";

import {
  cameraBlockReason,
  cameraCanBePresented,
  cameraImageUrl,
  cameraReconnectDelayMs,
  cameraRecoveryMarker,
  cameraRecoveryVerified,
  configuredCameraCanBePresented,
  dedicatedTaskCancellationVisible,
  defaultHelperEntities,
  type HelperEntity,
  entitySummaryLabel,
  firstAvailableEntity,
  heroViewRestorationAllowed,
  mowerCanCancelTask,
  mowerCanDock,
  mowerCanPatrol,
  mowerSessionActive,
  taskPreservingDockButton,
  numberControlSettings,
  resolvedControlEntities,
  resolvedCoverageEntityIds,
  resolvedMowerMapSelector,
  resolvedMowerCompanionEntity,
  resolvedOwnedMowerCompanionEntity,
  DREAME_LAWN_MOWER_SERVICE_DOMAIN,
  patrolServiceData,
  supportsDreamePatrol,
  supportsDreameTaskCancellation,
  taskCancellationStillAvailable,
  type DreamePatrolKind,
} from "./card-logic";
import {
  timeInputStep,
  timeInputValue,
  timeServiceValue,
} from "./device-settings-controls";
import { renderDeviceSettingsPanel } from "./device-settings-panel";
import { renderHeroLayout, type HeroView } from "./hero-layout";
import { resolveHeroLabel } from "./hero-label";
import { availableHeroViews, initialHeroView, resolveHeroView } from "./hero-views";
import { historyPath } from "./task-history-logic";
import { hasSeasonSources, seasonSources } from "./season-logic";
import { lawnMowerCardStyles } from "./lawn-mower-card-styles";
import {
  normalizeHeroImage,
  normalizeHeroImagePosition,
} from "./hero-image";
import {
  mapPresentationClasses,
  mapIsLive,
  normalizeMapFit,
  normalizeMapPosition,
} from "./map-presentation";
import {
  createTranslator,
  mowerNumberFormat,
  resolveLocale,
  type SupportedLocale,
  type TranslationKey,
} from "./localization";
import {
  acquireMowerMutation,
  currentMowerMutation,
  releaseMowerMutation,
  subscribeMowerMutations,
} from "./mower-mutation-lock";
import {
  LawnMowerFeature,
  mowerAdvertisesFeature,
  needsStandardMowerView,
  standardStartAllowed,
  mowerSupportsFeature,
} from "./mower-capabilities";
import {
  pointCloudActivationErrorIsCurrent,
  pointCloudPathFromEntity,
  pointCloudNeedsConfirmation,
} from "./point-cloud-logic";
import { loadPointCloudModule } from "./point-cloud-loader";
import type { PointCloudHomeAssistant } from "./point-cloud-view";
import {
  discoverScheduleControls,
  type ScheduleControl,
} from "./schedule-controls";
import { renderSchedulePanel } from "./schedule-panel";
import { mowingAutomationStatus, type MowingAutomationStatus } from "./mowing-automation";
import { controlsLayout, renderSettingsEntry, renderSettingsSheet, settingsSummary } from "./settings-sheet";
import {
  renderMowingAutomation, renderMowingAutomationDialog,
  type MowingAutomationControls, type ScheduleDialogState,
} from "./mowing-automation-panel";
import { AutomationDialogController } from "./automation-dialog-controller";
import { recentMowerConditions } from "./recent-conditions";
import { renderRecentConditions } from "./recent-conditions-panel";
import { mowerAlerts, renderMowerAlerts, type MowerAlert } from "./mower-alerts";
import { integrationStatus, type IntegrationStatus } from "./availability";
import {
  normalizedZoneSelection,
  reconciledZoneSelectionKeys,
  selectedMapIsCurrent,
  supportsDreameMultiZoneMowing,
  zoneChoices,
  zoneMowingServiceData,
  zonePreferenceChoice,
  zoneSelectionFallbackId,
  zoneSelectionKeys,
  zoneSelectionLabels,
  type ZoneChoice,
  type ZoneSelectionKeys,
} from "./zone-selection";
const CAMERA_VIEW_GRACE_MS = 15_000;
const HERO_VIEW_RECONNECT_TTL_MS = 30_000;

const transientHeroViews = new Map<
  string,
  { view: HeroView; route: string; storedAt: number }
>();

function transientHeroViewKey(
  entityId: string,
  route: string,
  cardSlot: string,
): string {
  return JSON.stringify([entityId, route, cardSlot]);
}

function connectedCardSlot(element: Element): string | undefined {
  if (!element.isConnected) {
    return undefined;
  }

  const segments: string[] = [];
  let current: Node | null = element;
  while (current && current !== document) {
    const parent: ParentNode | null = current.parentNode;
    if (
      !parent ||
      (!(parent instanceof Element) &&
        !(parent instanceof Document) &&
        !(parent instanceof ShadowRoot))
    ) {
      return undefined;
    }

    const currentElement = current instanceof Element ? current : undefined;
    if (!currentElement) {
      return undefined;
    }
    const index = Array.from(parent.children).indexOf(currentElement);
    if (index < 0) {
      return undefined;
    }
    segments.push(`${currentElement.localName}:${index}`);
    current = parent instanceof ShadowRoot ? parent.host : parent;
  }

  return segments.reverse().join("/");
}

type RuntimeSessionDetails = {
  observedTime?: string;
  observedTimePartial?: boolean;
  missionProgress?: string;
  currentArea?: string;
  totalArea?: string;
  currentZone?: string;
  bluetoothState?: string;
  trailLengthM?: number;
  pointCount?: number;
  segmentCount?: number;
  headingDeg?: number;
  positionX?: number;
  positionY?: number;
  source?: string;
};

type HeroMetric = {
  label: string;
  value?: string;
  area?: MowingAreaProgress;
};

type PlannedRunDetails = {
  action?: string;
  selectedMap?: string;
  activeMap?: string;
  target?: string;
  needsMapSwitch?: boolean;
  selectedMapPreferences?: SelectedMapPreferenceDetails;
  selectedZonePreferences?: SelectedZonePreferenceDetails;
};

type SelectedMapPreferenceDetails = {
  modeLabel?: string;
  modeKey?: string;
  areaCount?: string;
  preferenceCount?: string;
};

type SelectedZonePreferenceDetails = {
  zoneLabel?: string;
  mowingHeight?: string;
  efficiencyMode?: string;
  directionMode?: string;
  obstacleAvoidance?: string;
  obstacleDistance?: string;
  obstacleHeight?: string;
  obstacleClasses?: string;
};

type ZoneSelectionState = {
  keys: ZoneSelectionKeys;
  zoneIds: number[];
};

declare global {
  interface Window {
    customCards?: Array<Record<string, unknown>>;
  }
}

const FRIENDLY_STATE: Record<string, TranslationKey> = {
  mowing: "state.mowing",
  docked: "state.docked",
  paused: "state.paused",
  stopped: "state.stopped",
  returning: "state.returning",
  error: "common.error",
  unavailable: "common.unavailable",
  unknown: "common.unknown",
};

const VALUE_ALIASES: Record<string, string> = {
  "charging completed": "charging completed",
  "rain protection enabled": "rain protection enabled",
  "rain protection disabled": "rain protection disabled",
  "rain delay active": "rain delay active",
  "rain delay inactive": "rain delay inactive",
  "no error": "no error",
  "task unknown": "task unknown",
};

@customElement("lawn-mower-card")
export class LawnMowerCard extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _config?: LawnMowerCardConfig;
  @state() private _pendingCustomAction?: LawnMowerActionConfig;
  @state() private _cancelTaskConfirmationOpen = false;
  @state() private _scheduleDialog?: ScheduleDialogState;
  private _automationDialogTrigger?: HTMLElement;
  private _automationDialog = new AutomationDialogController({
    hass: () => this.hass,
    entityId: () => this._config?.entity,
    automation: () => this._config && this.hass
      ? mowingAutomationStatus(this.hass.states, this._config.entity) : undefined,
    changed: state => {
      this._scheduleDialog = state;
      if (!state && this._automationDialogTrigger) {
        const trigger = this._automationDialogTrigger;
        this._automationDialogTrigger = undefined;
        void this._restoreActionFocus(trigger);
      }
    },
    savedMessage: () => this._t("automation.savedReloading"),
    openHelper: entityId => this._showMoreInfo(entityId),
  });
  @state() private _settingsOpen = false;
  @state() private _gardenView: GardenView = "map";
  /** The garden the Map layout shows; undefined until loaded, null when only a picture is available. */
  @state() private _gardenMap?: GardenMap | null;
  /** Where the shapes above came from, and the last map shown even while its shapes are missing. */
  private _gardenSource?: string;
  private _gardenIndex?: number;
  @state() private _gardenKind: GardenAreaKind = "lawn";
  @state() private _gardenChosen: ReadonlySet<string> = new Set();
  @state() private _gardenAdjustOpen = false;
  /** A slider's value until the mower reports it back; no zone means the whole garden. */
  @state() private _gardenDraft?: { zone?: number; height?: number; direction?: number };
  private _settingsTrigger?: HTMLElement;
  @state() private _patrolMenu?: { kind: DreamePatrolKind; keys: ZoneSelectionKeys };
  @state() private _areaMenuContext?: AreaStartContext;
  private _customActionTrigger?: HTMLElement;
  private _cancelTaskTrigger?: HTMLElement;
  private _areaMenuTrigger?: HTMLElement;
  @state() private _heroView: HeroView = "overview";
  @state() private _heroViewChosen = false;
  @state() private _pointCloudMounted = false;
  @state() private _traditionalPointCloudActive = false;
  @state() private _standardMediaView: StandardMediaView = "map";
  /** What the switch resolved to on the last render; it falls back when the chosen view is gone. */
  private _shownStandardMedia?: StandardMediaView;
  @state() private _traditionalPointCloudLoading = false;
  @state() private _pointCloudLoadError?: string;
  @state() private _cameraMounted = false;
  @state() private _mediaVisible = true;
  private _viewingAction = new ViewingAction(this, (service, error) => {
    this._clearActionFeedbackTimer();
    this._actionFeedback = {
      message: this._t("card.notConfirmed", { action: service,
        detail: actionErrorDetail(error) || this._t("card.actionUnconfirmed") }),
      error: true,
    };
  });
  private _visibleMapUrl?: string;
  private _mediaVisibility = new MediaVisibility(this, (visible) => {
    this._mediaVisible = visible;
    if (!visible) this._resetCameraRecovery();
  });
  @state() private _cameraRenderGeneration = 0;
  @state() private _cameraReconnecting = false;
  @state() private _actionFeedback?: {
    message: string;
    error: boolean;
  };
  private _cameraUnmountTimer?: number;
  private _cameraReconnectTimer?: number;
  private _cameraReconnectAttempt = 0;
  private _lastCameraRecoveryMarker?: string;
  private _heroViewRoute?: string;
  private _heroViewSlot?: string;
  private _actionFeedbackTimer?: number;
  @state() private _heroMoreOpen = false;
  @state() private _integration?: IntegrationStatus;
  private _integrationCheckedAt?: number;
  /** The mower the cached status and its throttle belong to. */
  private _integrationFor?: string;
  private _integrationRequest = 0;
  @state() private _maintenanceConfirm?: { mower: string; key: MaintenancePartKey; resetId: string };
  @state() private _forecast?: Map<string, DayForecast>;
  private _forecastSubscription = new ForecastSubscription(days => { this._forecast = days; });
  private _midnightTimer?: number;

  /** The week plan and next run start from today, so re-render when the local day changes. */
  private _scheduleMidnight(): void {
    window.clearTimeout(this._midnightTimer);
    const next = new Date();
    next.setHours(24, 0, 1, 0);
    this._midnightTimer = window.setTimeout(() => {
      this.requestUpdate();
      this._scheduleMidnight();
    }, next.getTime() - Date.now());
  }
  @state() private _actionRowCapacity?: number;
  private _widthObserver?: ResizeObserver;
  private _nextRunTimer?: number;
  private _nextRunAt?: number;
  private _actionGeneration = 0;
  private _heroPointCloudGeneration = 0;
  private _mutationSubscription?: () => void;
  private _traditionalPointCloudGeneration = 0;
  @state() private _zoneSelection?: ZoneSelectionState;

  private get _locale(): SupportedLocale {
    return resolveLocale(
      this._config?.locale ?? "auto",
      this.hass?.locale?.language,
      this.hass?.language,
      globalThis.navigator?.language,
    );
  }

  private get _t() {
    return createTranslator(this._locale);
  }

  private get _usesHomeAssistantLocale(): boolean {
    return homeAssistantLocaleMatches(this.hass, this._locale);
  }

  private get _mutationInFlight(): string | undefined {
    return this._config?.entity
      ? currentMowerMutation(this._config.entity)
      : undefined;
  }

  public static styles = lawnMowerCardStyles;

  public static getStubConfig(): LawnMowerCardConfig {
    return getStubConfig();
  }

  public setConfig(config: LawnMowerCardConfig): void {
    validateViewingAction(config.viewing_action);
    this._clearNextRunTimer();
    this._maintenanceConfirm = undefined;
    if (config.entity !== this._config?.entity) this._resetIntegrationStatus();
    if (!config.entity) {
      throw new Error("The 'entity' option is required.");
    }
    if (config.schedule_calendar_entity && (
      typeof config.schedule_calendar_entity !== "string" ||
      !/^calendar\.[a-z0-9_]+$/.test(config.schedule_calendar_entity)
    )) {
      throw new Error("The 'schedule_calendar_entity' option must be a calendar entity id.");
    }
    if (config !== this._config) {
      this._automationDialog.close();
      this._patrolMenu = undefined;
      this._pendingCustomAction = undefined;
      this._cancelTaskConfirmationOpen = false;
      this._closeAreaMenu(false);
    }
    const previousEntity = this._config?.entity;
    const previousLayout = this._config?.layout || "default";
    const nextLayout = config.layout || "default";
    if (this._config?.entity !== config.entity) {
      this._actionGeneration += 1;
      this._actionFeedback = undefined;
      this._clearActionFeedbackTimer();
      this._zoneSelection = undefined;
      this._areaMenuContext = undefined;
      this._areaMenuTrigger = undefined;
      this._resetTraditionalPointCloudState();
      this._resetHeroMediaState();
      this._resetGarden();
    } else if (previousLayout === "hero" && nextLayout !== "hero") {
      this._resetHeroMediaState();
    } else if (previousLayout !== nextLayout) {
      // A stream opened in the standard switch would otherwise stay mounted behind the Hero.
      this._cameraMounted = false;
      this._clearCameraUnmountTimer();
      this._resetCameraRecovery();
      this._resetGarden();
    }
    this._config = config;
    this._viewingAction.sync(this.hass, config);
    if (previousEntity === undefined && this.isConnected) {
      this._restoreRetainedHeroView();
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._mediaVisibility.connect();
    this._viewingAction.connect();
    // The Hero action row holds as many readable buttons as the card's width allows.
    this._widthObserver ??= typeof ResizeObserver === "undefined" ? undefined
      : new ResizeObserver(([entry]) => {
        const width = entry.contentRect.width;
        const capacity = actionRowCapacity(width);
        // Only a width change can change which labels fit; height changes are the fitting's own.
        // Fitting waits until this delivery is over, including the render a capacity change starts.
        if (width !== this._fittedWidth) this._scheduleLabelFit();
        this._fittedWidth = width;
        if (capacity !== this._actionRowCapacity) this._actionRowCapacity = capacity;
      });
    this._widthObserver?.observe(this);
    // Re-added to the page: subscribe again, and keep the week current across midnight.
    this._syncForecast();
    this._scheduleMidnight();
    this._mutationSubscription ??= subscribeMowerMutations((entityId) => {
      if (entityId === this._config?.entity) {
        this.requestUpdate();
      }
    });
    this._heroViewSlot = connectedCardSlot(this);
    if (
      this._heroViewChosen &&
      this._heroViewRoute !== window.location.pathname
    ) {
      this._resetHeroMediaState();
      return;
    }
    this._restoreRetainedHeroView();
    if (this._cameraViewActive()) {
      this._cameraMounted = true;
    }
  }

  public disconnectedCallback(): void {
    this._widthObserver?.disconnect();
    window.clearTimeout(this._labelFitFrame);
    this._labelFitFrame = undefined;
    this._forecastSubscription.close();
    window.clearTimeout(this._midnightTimer);
    this._midnightTimer = undefined;
    this._automationDialog.close();
    this._patrolMenu = undefined;
    this._pendingCustomAction = undefined;
    this._customActionTrigger = undefined;
    this._cancelTaskConfirmationOpen = false;
    this._cancelTaskTrigger = undefined;
    this._areaMenuContext = undefined;
    this._areaMenuTrigger = undefined;
    this._mediaVisibility.disconnect();
    this._viewingAction.disconnect();
    const entityId = this._config?.entity;
    if (
      entityId &&
      this._heroViewSlot &&
      this._heroViewChosen &&
      this._heroViewRoute === window.location.pathname
    ) {
      const key = transientHeroViewKey(
        entityId,
        this._heroViewRoute,
        this._heroViewSlot,
      );
      const retained = {
        view: this._heroView,
        route: this._heroViewRoute,
        storedAt: Date.now(),
      } as const;
      transientHeroViews.set(key, retained);
      window.setTimeout(() => {
        if (transientHeroViews.get(key) === retained) {
          transientHeroViews.delete(key);
        }
      }, HERO_VIEW_RECONNECT_TTL_MS);
    } else if (entityId && this._heroViewSlot) {
      transientHeroViews.delete(
        transientHeroViewKey(
          entityId,
          this._heroViewRoute || window.location.pathname,
          this._heroViewSlot,
        ),
      );
    }
    this._actionGeneration += 1;
    this._actionFeedback = undefined;
    this._clearActionFeedbackTimer();
    this._clearNextRunTimer();
    this._clearCameraUnmountTimer();
    this._resetCameraRecovery();
    this._cameraMounted = false;
    this._mutationSubscription?.();
    this._mutationSubscription = undefined;
    super.disconnectedCallback();
  }

  protected willUpdate(): void {
    // Shapes of a map that is no longer on the card must not decide what Start mows.
    if (this._gardenMap && this._gardenSource !== this._gardenPath()) this._gardenMap = undefined;
    this._automationDialog.reconcile();
    if (this._maintenanceConfirm && !this._maintenanceConfirmCurrent()) this._maintenanceConfirm = undefined;
    if (this._patrolMenu && !this._patrolMenuCurrent(this._patrolMenu)) this._patrolMenu = undefined;
    const mower = this._config ? this.hass?.states[this._config.entity] : undefined;
    if (this._areaMenuContext && (!mower || !this._areaMenuShown(mower))) {
      const menuHadFocus = this.shadowRoot?.activeElement?.tagName === "LAWN-MOWER-AREA-START-MENU";
      this._closeAreaMenu(menuHadFocus);
    }
  }

  private _fittedWidth?: number;
  private _labelFitFrame?: number;

  /** Tabs and Dashboard commands get fewer, wider columns when a label would not fit whole. */
  private _fitLabels(): void {
    const root = this.renderRoot;
    if (root) fitLabelRows(root.querySelectorAll<HTMLElement>(".hero-tabs, .dashboard-card .hero-actions"), textOverflow);
  }

  /** One fit per task, after ResizeObserver delivery, so a row's new height can't re-enter it. */
  private _scheduleLabelFit(): void {
    if (this._labelFitFrame !== undefined) return;
    this._labelFitFrame = window.setTimeout(() => { this._labelFitFrame = undefined; this._fitLabels(); }, 0);
  }

  protected updated(): void {
    // A render started by a resize is fitted by the scheduled pass, outside observer delivery.
    if (this._labelFitFrame === undefined) this._fitLabels();
    const scheduleDialog = this.renderRoot?.querySelector<HTMLDialogElement>("dialog.mowing-automation-dialog");
    // The sheet opens first so the automation dialog, opened from inside it, stacks on top.
    for (const dialog of [
      this.renderRoot?.querySelector<HTMLDialogElement>("dialog.settings-sheet"),
      scheduleDialog,
    ]) {
      if (dialog && !dialog.open) {
        try { dialog.showModal(); } catch { dialog.setAttribute("open", ""); }
      }
    }
    if (this._pendingCustomAction && !conditionMatches(this._pendingCustomAction.visibility, this.hass.states)) this._closeCustomConfirmation();
    const mower = this._config ? this.hass?.states[this._config.entity] : undefined;
    if (
      this._cancelTaskConfirmationOpen &&
      !taskCancellationStillAvailable(
        mower,
        this._supportsCancelCurrentTask(),
      )
    ) {
      this._closeCancelTaskConfirmation();
    }
    if (!this.hass || !this._config) {
      return;
    }
    this._syncCameraRecovery();
  }

  /** Follows the configured weather entity and HA connection, whatever else re-renders. */
  private _syncForecast(): void {
    if (this.isConnected) this._forecastSubscription.update(this.hass?.connection, this._config?.weather_entity);
  }

  /**
   * The interactive map's path, unless its camera is unavailable; a saved preview the
   * integration keeps across a restart still shows.
   */
  private _mapPath(mapEntity?: HassEntity): string | undefined {
    if (mapEntity && ["unavailable", "unknown"].includes(mapEntity.state) && mapEntity.attributes.restart_preview !== true) return undefined;
    return mowingMapPath(mapEntity?.attributes.mowing_map_api_path);
  }

  /** Forgets the cached entry status and invalidates any request still in flight. */
  private _resetIntegrationStatus(): void {
    this._integration = undefined;
    this._integrationCheckedAt = undefined;
    this._integrationFor = undefined;
    this._integrationRequest += 1;
  }

  /**
   * While the mower is unreachable, ask HA why: the config entry's state and reason.
   * At most once a minute per mower, and dropped once it's back or the card changes mower.
   */
  private _syncIntegrationStatus(): void {
    const mowerId = this._config?.entity;
    const mower = mowerId ? this.hass?.states[mowerId] : undefined;
    if (!mower || !["unavailable", "unknown"].includes(mower.state) || this._integrationFor !== mowerId) {
      if (this._integrationFor !== undefined || this._integration) this._resetIntegrationStatus();
      if (!mower || !["unavailable", "unknown"].includes(mower.state)) return;
    }
    const domain = this.hass.entities?.[mowerId!]?.platform;
    if (!domain) return;
    if (this._integrationCheckedAt !== undefined && Date.now() - this._integrationCheckedAt < 60000) return;
    this._integrationCheckedAt = Date.now();
    this._integrationFor = mowerId;
    // Only the latest request for this mower and this unavailable spell may answer.
    const request = ++this._integrationRequest;
    this.hass.callWS<unknown>({ type: "config_entries/get", domain })
      .then(entries => {
        if (request === this._integrationRequest && this._config?.entity === mowerId) {
          this._integration = integrationStatus(entries, this.hass, mowerId!);
        }
      })
      .catch(() => undefined);
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    this._viewingAction.sync(this.hass, this._config);
    // Runs on every hass update, including ones filtered out below (a new connection).
    this._syncForecast();
    this._syncIntegrationStatus();
    if (changed.size === 0 || [...changed.keys()].some((key) => key !== "hass")) {
      return true;
    }
    return mowerHassChanged(changed.get("hass"), this.hass, this._config);
  }

  public static async getConfigElement(): Promise<HTMLElement> {
    return document.createElement("lawn-mower-card-editor");
  }

  protected render() {
    if (!this.hass || !this._config) {
      return nothing;
    }

    const mower = this.hass.states[this._config.entity];
    if (!mower) {
      return html`
        <ha-card lang=${this._locale}>
          <div class="wrap">${this._t("card.entityNotFound", { entity: this._config.entity })}</div>
        </ha-card>
      `;
    }

    const title =
      this._config.name ||
      this._friendlyName(mower) ||
      this._entityName(this._config.entity);
    if (needsStandardMowerView(mower)) return this._renderStandardMower(mower, title);
    const layout = this._config.layout || "default";
    if (layout === "tile") return this._renderTileCard(mower, title);
    const subtitle = this._entityState(this._config.status_entity) || this._friendlyMowerState(mower.state);
    const mapEntity = this._config.map_entity ? this.hass.states[this._config.map_entity] : undefined;
    if (this._mediaVisible) {
      // An unavailable map camera has no image to load; the placeholder says so.
      this._visibleMapUrl = mapEntity && !["unavailable", "unknown"].includes(mapEntity.state) ? this._cameraUrl(mapEntity) : undefined;
    }
    const mapUrl = this._visibleMapUrl;
    const showMap = this._config.show_map ?? Boolean(this._config.map_entity);
    const pointCloudPath = pointCloudPathFromEntity(mapEntity);
    const showPointCloud =
      this._config.show_point_cloud ?? Boolean(pointCloudPath);
    const statTiles = this._buildTiles();
    const actionGroups = this._buildActionGroups(mower);
    // With the sheet, the controls are one settings row and read best after the actions.
    const settingsSheet = controlsLayout(this._config.controls_layout) === "sheet";
    const headerSummary = this._buildHeaderSummary();
    const scheduleControls = this._config.controls_mode === "hidden" || this._config.controls_mode === "custom" ? [] : discoverScheduleControls(
      this.hass.states,
      this._config.entity,
    ).filter(control => this._config!.controls_mode !== "append" || !this._config!.control_entities?.includes(control.entityId));
    const scheduleEntityIds = new Set(
      scheduleControls.map((control) => control.entityId),
    );
    const controlEntities = this._resolvedControlEntities().filter(
      (entityId) => !scheduleEntityIds.has(entityId),
    );
    const plannedRun = this._plannedRunDetails(mower);
    const runtimeSession = this._runtimeSessionDetails();
    const showAdvancedDetails = this._config.show_advanced_details ?? false;
    const visibleActionFeedback =
      this._actionFeedback || this._connectionFeedback(mower);
    // Map, 3D and camera share one media area; 3D and video load only when chosen.
    const camera = layout === "hero" ? undefined : this._presentableCamera(mower);
    const mediaViews = standardMediaViews(showMap, showPointCloud, Boolean(camera));
    const mediaView = resolveStandardMedia(this._standardMediaView, mediaViews);
    this._shownStandardMedia = layout === "hero" || layout === "map" ? undefined : mediaView;

    if (layout === "hero") {
      return this._renderHeroCard(
        mower,
        title,
        subtitle,
        showMap ? mapUrl : undefined,
        showPointCloud ? pointCloudPath : undefined,
        controlEntities,
        scheduleControls,
      );
    }
    if (layout === "map") return this._renderGardenCard(mower, title, subtitle, mapEntity, mapUrl, camera, controlEntities, scheduleControls);

    return html`
      <ha-card class=${cardAppearance(this._config).classes} style=${styleMap(cardAppearance(this._config).styles)} lang=${this._locale}>
        <div class=${`wrap layout-${layout}`}>
          <div class="main">
            <div class="header">
              <div class="title-block">
                <div class="title">${title}</div>
                <div class="subtitle">${subtitle}</div>
              </div>
              <div class=${`state-pill state-${mower.state}`}>${this._friendlyMowerState(mower.state)}</div>
            </div>
            ${this._renderAlerts(mower)}

            ${renderSummary(headerSummary)}
            ${renderMediaSwitch({
              views: mediaViews, active: mediaView, t: this._t,
              onSelect: (view) => this._selectStandardMedia(view, mapEntity),
            })}
            ${mediaView === "map"
              ? html`
                  <div class="map" id="media-panel-map" role=${mediaViews.length > 1 ? "tabpanel" : nothing}
                    aria-labelledby=${mediaViews.length > 1 ? "media-tab-map" : nothing}>
                    ${this._mapPath(mapEntity)
                      ? html`<lawn-mower-mowing-map style="height:320px"
                          .hass=${this.hass} .locale=${this._locale}
                          .appearanceContext=${this._config}
                          .layoutContext=${headerSummary}
                          .background=${this._config.map_background}
                          .entityId=${this._config.entity} .tiles=${worldTileConfig(this._config)}
                          .mowerSize=${mowerMarkerSize(this._config)}
            .markerImage=${markerImageUrl(this._config.mower_marker_image)}
                          .worldDim=${this._config.world_background_dim}
                          .path=${this._mapPath(mapEntity)}
                          .fallbackUrl=${mapUrl} .fallbackSaved=${mapEntity?.attributes.restart_preview === true}
                          .active=${this._mediaVisible}></lawn-mower-mowing-map>`
                      : mapUrl
                      ? html`<img
                          class=${mapPresentationClasses(
                            this._config.map_fit,
                            this._config.map_position,
                          )}
                          src=${mapUrl}
                          alt=${title}
                          @click=${() => this._showMoreInfo(mapEntity?.entity_id)}
                        />`
                      : html`<div class="map-placeholder" role="status">${this._t(mapEntity ? "card.mapUnavailable" : "card.mapMissing")}</div>`}
                    ${mapEntity && mapUrl && !mowingMapPath(mapEntity.attributes.mowing_map_api_path)
                      ? this._renderMapStatus(mapEntity, mower.state) : nothing}
                  </div>
                `
              : nothing}
            ${mediaView === "point-cloud"
              ? html`
                  <div class="point-cloud-panel" id="media-panel-point-cloud" role=${mediaViews.length > 1 ? "tabpanel" : nothing}
                    aria-labelledby=${mediaViews.length > 1 ? "media-tab-point-cloud" : nothing}>
                    ${!pointCloudPath
                      ? html`
                          <div class="point-cloud-placeholder" role="status">
                            <ha-icon icon="mdi:cube-off-outline"></ha-icon>
                            <p>${this._t("pointCloud.notConfigured")}</p>
                          </div>
                        `
                      : this._pointCloudLoadError
                        ? html`
                            <div role="alert">
                              <p>${this._pointCloudLoadError}</p>
                              <button
                                type="button"
                                @click=${this._retryPointCloudModule}
                              >
                                ${this._t("pointCloud.rendererRetry")}
                              </button>
                            </div>
                          `
                        : this._traditionalPointCloudActive
                        ? html`
                          <lawn-mower-point-cloud
                            .hass=${this.hass as PointCloudHomeAssistant}
                            .path=${pointCloudPath}
                            .active=${this._mediaVisible}
                            .autoLoad=${true}
                            .compact=${layout === "compact"}
                            .locale=${this._locale}
                          ></lawn-mower-point-cloud>
                        `
                        : html`
                            <div class="point-cloud-placeholder">
                              <ha-icon icon="mdi:cube-scan"></ha-icon>
                              <p>
                                ${this._t(pointCloudNeedsConfirmation(mapEntity)
                                  ? "pointCloud.unverifiedDescription"
                                  : "pointCloud.lazyDescription")}
                              </p>
                              <button
                                type="button"
                                ?disabled=${this._traditionalPointCloudLoading}
                                @click=${this._activateTraditionalPointCloud}
                              >
                                ${this._traditionalPointCloudLoading
                                  ? this._t("pointCloud.rendererLoading")
                                  : this._t("pointCloud.load")}
                              </button>
                            </div>
                          `}
                  </div>
                `
              : nothing}
            ${camera && (mediaView === "camera" || this._cameraMounted)
              ? this._renderCameraPanel(camera, mediaView === "camera", mediaViews.length > 1)
              : nothing}
          </div>

          <div class="side">
            ${showAdvancedDetails && plannedRun
              ? this._renderPlannedRunPanel(plannedRun)
              : nothing}

            ${showAdvancedDetails && runtimeSession
              ? this._renderRuntimeSessionPanel(runtimeSession)
              : nothing}

            ${settingsSheet ? nothing : this._renderControlContent(controlEntities, scheduleControls)}

            ${actionGroups.length
              ? html`
                  ${actionGroups.map(
                    (group) => html`
                      <div class="action-group" role="group" aria-label=${group.title}>
                        ${actionGroups.length > 1 && group.showTitle !== false
                          ? html`<div class="action-group-title">${group.title}</div>`
                          : nothing}
                        <div class="actions">
                          ${group.actions.map(
                            (action) => html`
                              <button class=${action.primary ? "primary" : nothing} @click=${action.handler} ?disabled=${action.disabled} aria-expanded=${action.expanded === undefined ? nothing : String(action.expanded)}>
                                <span class="button-content">
                                  ${action.icon ? html`<ha-icon .icon=${action.icon}></ha-icon>` : nothing}
                                  <span>${action.label}</span>
                                </span>
                              </button>
                            `,
                          )}
                        </div>
                      </div>
                    `,
                  )}
                `
              : nothing}

            ${settingsSheet ? this._renderControlContent(controlEntities, scheduleControls) : nothing}
            ${this._renderActionConfirmation()}
            ${visibleActionFeedback
              ? html`
                  <div
                    class=${`action-feedback${
                      visibleActionFeedback.error ? " error" : ""
                    }`}
                    role=${visibleActionFeedback.error ? "alert" : "status"}
                    aria-live=${visibleActionFeedback.error
                      ? "assertive"
                      : "polite"}
                  >
                    <ha-icon
                      icon=${visibleActionFeedback.error
                        ? "mdi:alert-circle-outline"
                        : "mdi:wifi-sync"}
                    ></ha-icon>
                    <span>${visibleActionFeedback.message}</span>
                  </div>
                `
              : nothing}

            ${this._renderRecentConditions()}
            ${renderTiles(statTiles, tileColumns(this._config.tile_columns))}
          </div>
        </div>
      </ha-card>
    `;
  }

  /** Default size and resize limits in a Sections view. */
  public getGridOptions(): GridOptions {
    return cardGridOptions(this._config?.layout || "default");
  }

  public getCardSize(): number {
    if (this._config?.layout === "tile") return 1;
    const showMap = this._config?.show_map ?? Boolean(this._config?.map_entity);
    const mapEntity = this._config?.map_entity
      ? this.hass?.states[this._config.map_entity]
      : undefined;
    const showPointCloud =
      this._config?.show_point_cloud ??
      Boolean(pointCloudPathFromEntity(mapEntity));
    const layout = this._config?.layout || "default";
    if (layout === "hero" || layout === "map") {
      return 8;
    }
    const media = showMap || showPointCloud || Boolean(this._cameraCandidate());
    if (layout === "compact") {
      return media ? 8 : 6;
    }
    if (layout === "wide") {
      return media ? 10 : 8;
    }
    return media ? 9 : 7;
  }

  private _renderHeroCard(
    mower: HassEntity,
    title: string,
    subtitle: string,
    mapUrl?: string,
    pointCloudPath?: string,
    controlEntities: string[] = [],
    scheduleControls: ScheduleControl[] = [],
  ) {
    if (!this._config) {
      return nothing;
    }

    const cameraEntity = this._presentableCamera(mower);
    const helperEntities = defaultHelperEntities(
      this.hass.states,
      this._config.entity,
      this.hass.entities,
      this._config.schedule_calendar_entity,
    );
    const maintenancePointButton = helperEntities.find((helper) => helper.action === "press");
    const configuredMapEntity = this._config.map_entity
      ? this.hass.states[this._config.map_entity]
      : undefined;
    const battery =
      this._entityState(this._config.battery_entity) ||
      this._stringAttribute(mower, "battery_level", "%");
    const progress = this._heroMissionMetric();
    const coverage = this._heroCoverageMetric();
    const nextRun = this._nextRunLabel(mower, helperEntities);
    const controls = controlEntities.length || scheduleControls.length || this._maintenanceParts().length || (
      !["hidden", "custom"].includes(this._config.controls_mode || "auto") && mowingAutomationStatus(this.hass.states, this._config.entity)
    )
      ? this._renderControlContent(controlEntities, scheduleControls, true) : undefined;
    const scenePath = this._config.show_map === false ? undefined
      : this._mapPath(configuredMapEntity);
    const season = seasonSources(this.hass.states, (domain, suffix) =>
      resolvedOwnedMowerCompanionEntity(this.hass!.states, this._config!.entity, this.hass!.entities, domain, suffix));
    const availableViews = availableHeroViews({
      map: Boolean(mapUrl || scenePath),
      pointCloud: Boolean(pointCloudPath),
      camera: Boolean(cameraEntity),
      history: Boolean(historyPath(mower.attributes.task_history_api_path)) || hasSeasonSources(season),
      photos: (this._config.show_photos ?? true) &&
        photoAlbumAvailable(this._config.entity, this.hass.entities, this.hass.services),
    });
    const activeView = resolveHeroView(
      !this._heroViewChosen && this._heroView === "overview"
        ? initialHeroView(
            this._config.hero_default_tab,
            mower.state === "mowing",
            Boolean(scenePath),
            availableViews,
          )
        : this._heroView,
      availableViews,
    );
    const cameraBlockedReason = cameraEntity
      ? cameraBlockReason(cameraEntity)
      : undefined;

    return renderHeroLayout({
      dashboard: this._config.hero_layout === "dashboard",
      t: this._t,
      locale: this._locale,
      title,
      label: resolveHeroLabel(
        this._config.hero_label,
        this._config.show_hero_label,
        this._t("hero.gardenMower"),
      ),
      subtitle,
      stateLabel: this._friendlyMowerState(mower.state),
      stateKey: mower.state.toLowerCase().replace(/[^a-z0-9_-]+/g, "-"),
      battery,
      progress: progress.value,
      progressLabel: progress.label,
      coverage: coverage.value,
      coverageLabel: coverage.label,
      nextRun,
      area: coverage.area,
      remainingMinutes: mower.state === "mowing" && this._config.show_mowing_estimate !== false
        ? remainingMinutes(coverage.area, mower.attributes.mowing_time) : undefined,
      mowingMapPath: scenePath,
      taskHistoryPath: historyPath(mower.attributes.task_history_api_path),
      seasonSources: season,
      scheduleOutcomes: mower.attributes.recent_scheduled_runs,
      mapBackground: this._config.map_background,
      mowerEntityId: this._config.entity,
      worldTiles: worldTileConfig(this._config),
      mowerSize: mowerMarkerSize(this._config),
      markerImage: markerImageUrl(this._config.mower_marker_image),
      worldDim: this._config.world_background_dim,
      photoEntityId: this._config.entity,
      mapSavedPreview: configuredMapEntity?.attributes.restart_preview === true,
      heroImage: normalizeHeroImage(this._config.hero_image),
      heroImagePosition: normalizeHeroImagePosition(this._config.hero_image_position),
      activeView,
      availableViews,
      mapUrl,
      mapFit: normalizeMapFit(this._config.map_fit),
      mapPosition: normalizeMapPosition(this._config.map_position),
      mapStatus: configuredMapEntity
        ? this._renderMapStatus(configuredMapEntity, mower.state)
        : undefined,
      pointCloudPath,
      pointCloudNeedsConfirmation: pointCloudNeedsConfirmation(configuredMapEntity),
      pointCloudMounted: this._pointCloudMounted,
      mediaVisible: this._mediaVisible,
      pointCloudLoadError: this._pointCloudLoadError,
      cameraEntity,
      cameraMounted: this._cameraMounted && this._mediaVisible,
      cameraRenderKey: cameraEntity
        ? `${cameraEntity.entity_id}:${this._cameraRenderGeneration}`
        : undefined,
      cameraReconnecting: this._cameraReconnecting,
      cameraBlockReason: cameraBlockedReason,
      cameraPreviewUrl: cameraEntity && !cameraBlockedReason
        ? cameraImageUrl(cameraEntity.entity_id, cameraEntity)
        : undefined,
      controls,
      settingsSheet: controlsLayout(this._config.controls_layout) === "sheet",
      alerts: this._renderAlerts(mower),
      recentConditions: this._renderRecentConditions(),
      customSectionOrder: this._config.hero_sections !== undefined,
      summary: this._buildHeaderSummary(),
      tiles: this._buildTiles(),
      customActions: this._buildCustomActions(mower),
      helperActions: this._buildHelperActions(helperEntities.filter(
        (helper) => helper.label === "Schedule" || helper.label === "All Maps",
      )),
      showCustomActionLabel: this._config.show_custom_action_label,
      dashboardPanels: this._config.dashboard_panels,
      confirmation: this._renderActionConfirmation(),
      sections: heroSections(this._config.hero_sections),
      density: this._config.hero_density,
      theme: cardAppearance(this._config).theme,
      appearance: cardAppearance(this._config),
      appearanceContext: this._config,
      tileColumns: tileColumns(this._config.tile_columns),
      details: this._config.show_advanced_details ? html`
        ${this._plannedRunDetails(mower) ? this._renderPlannedRunPanel(this._plannedRunDetails(mower)!) : nothing}
        ${this._runtimeSessionDetails() ? this._renderRuntimeSessionPanel(this._runtimeSessionDetails()!) : nothing}` : undefined,
      hass: this.hass,
      supportsStart: mowerSupportsFeature(
        mower,
        LawnMowerFeature.START_MOWING,
      ),
      supportsPause: mowerSupportsFeature(mower, LawnMowerFeature.PAUSE),
      supportsDock: mowerSupportsFeature(mower, LawnMowerFeature.DOCK),
      supportsCancelTask: this._supportsCancelCurrentTask(),
      supportsStop: this._supportsStop(mower),
      canStart:
        !this._mutationInFlight &&
        this._canStart(mower.state) &&
        this._canStartSelectedTarget(),
      startMenuOpen: this._areaMenuShown(mower),
      canPause: !this._mutationInFlight && this._canPause(mower.state),
      canDock: !this._mutationInFlight && this._canDock(mower),
      canCancelTask:
        !this._mutationInFlight && mowerCanCancelTask(mower),
      canStop: !this._mutationInFlight && this._canStop(mower.state),
      commands: this._commandPlan(mower),
      dockActionLabel: this._dockActionLabel(mower),
      taskPreservingDockAction: this._taskPreservingDockAction(),
      maintenancePointAvailable:
        !this._mutationInFlight &&
        maintenancePointButton !== undefined &&
        this.hass.states[maintenancePointButton.entityId]?.state !== "unavailable",
      showDefaultActions: this._config.show_default_actions ?? true,
      showHelperActions: this._config.show_helper_actions ?? true,
      actionFeedback: this._actionFeedback || this._connectionFeedback(mower),
      onView: (view) => this._selectHeroView(view),
      onStart: () => this._requestStart(),
      onPause: () => this._pauseMowing(),
      onDock: () => this._dockMower(),
      onCancelTask: () => this._requestCancelCurrentTask(),
      onStop: () => this._stopMowing(),
      onMaintenancePoint: maintenancePointButton
        ? () => this._pressButton(maintenancePointButton.entityId)
        : undefined,
      patrolActions: (this._config.show_default_actions ?? true)
        ? this._patrolActions(mower) : [],
      onMoreInfo: () => this._showMoreInfo(),
      // Next run opens the week plan whenever the sheet has one with a run in it.
      onNextRun: controlsLayout(this._config.controls_layout) === "sheet"
        && !["hidden", "custom"].includes(this._config.controls_mode || "auto")
        && this._weekPlanHasRuns(scheduleControls, mowingAutomationStatus(this.hass.states, this._config.entity))
        ? () => this._openWeekPlan() : undefined,
      moreMenuOpen: this._heroMoreOpen,
      actionRowCapacity: this._actionRowCapacity,
      onMoreMenu: (open, restoreFocus) => this._setHeroMoreMenu(open, restoreFocus),
    });
  }

  private _setHeroMoreMenu(open: boolean, restoreFocus = true): void {
    if (this._heroMoreOpen === open) return;
    this._heroMoreOpen = open;
    // Tabbing or clicking away closes the menu without pulling focus back.
    if (!open && !restoreFocus) return;
    void this.updateComplete.then(() => {
      // Opening moves focus into the menu; closing returns it to the More button.
      const target = open
        ? this.shadowRoot?.querySelector<HTMLElement>(".hero-menu .hero-menu-item:not(:disabled)")
        : this.shadowRoot?.querySelector<HTMLElement>(".hero-actions .hero-action.more");
      target?.focus();
    });
  }

  private _selectHeroView(view: HeroView): void {
    this._heroViewChosen = true;
    this._deleteRetainedHeroView();
    const previous = this._heroView;
    const pointCloudGeneration = ++this._heroPointCloudGeneration;
    this._heroView = view;
    this._heroViewRoute = window.location.pathname;
    if (view === "point-cloud") {
      if (!this._currentPointCloudPath()) {
        this._pointCloudMounted = false;
        this._pointCloudLoadError = undefined;
        return;
      }
      this._pointCloudLoadError = undefined;
      void loadPointCloudModule().then(() => {
        // Mount only after registration so initial reactive properties are not
        // shadowed by assignments to an unupgraded custom element.
        if (
          pointCloudActivationErrorIsCurrent(
            pointCloudGeneration,
            this._heroPointCloudGeneration,
            this._config?.layout,
            this._heroView,
            this._currentPointCloudPath(),
          )
        ) {
          this._pointCloudMounted = true;
        }
      }).catch(() => {
        if (
          !pointCloudActivationErrorIsCurrent(
            pointCloudGeneration,
            this._heroPointCloudGeneration,
            this._config?.layout,
            this._heroView,
            this._currentPointCloudPath(),
          )
        ) {
          return;
        }
        this._pointCloudMounted = false;
        this._pointCloudLoadError = this._t("pointCloud.rendererFailed");
      });
    }
    this._cameraViewChanged(view === "camera", previous === "camera");
  }

  /** Leaving the camera keeps its stream briefly, so a quick look elsewhere doesn't reconnect it. */
  private _cameraViewChanged(selected: boolean, wasSelected: boolean): void {
    if (selected) {
      this._clearCameraUnmountTimer();
      this._cameraMounted = true;
    } else if (wasSelected && this._cameraMounted) {
      this._resetCameraRecovery();
      this._clearCameraUnmountTimer();
      this._cameraUnmountTimer = window.setTimeout(() => {
        this._cameraUnmountTimer = undefined;
        if (!this._cameraViewActive()) {
          this._cameraMounted = false;
        }
      }, CAMERA_VIEW_GRACE_MS);
    }
  }

  /** The Hero has its own tabs; the other layouts share one media switch. */
  private _cameraViewActive(): boolean {
    return this._config?.layout === "hero"
      ? this._heroView === "camera"
      : this._config?.layout === "map" ? this._gardenView === "camera"
      : this._shownStandardMedia === "camera";
  }

  /** Keep standard HA controls independent of the optional dashboard schema. */
  private _renderStandardMower(mower: HassEntity, title: string) {
    const busy = Boolean(this._mutationInFlight);
    const feedback = this._actionFeedback;
    const keepTask = this._taskPreservingDockAction();
    const controls = [
      { feature: LawnMowerFeature.START_MOWING,
        label: this._t(this._areaMenuShown(mower) ? "custom.cancel" : "action.start"),
        enabled: this._canStart(mower.state) && this._standardTargetAvailable(mower),
        run: () => this._requestStart() },
      { feature: LawnMowerFeature.PAUSE, label: this._t("action.pause"),
        enabled: this._canPause(mower.state), run: () => this._pauseMowing() },
      { feature: LawnMowerFeature.STOP, label: this._t("action.stop"),
        enabled: this._canStop(mower.state), run: () => this._stopMowing() },
      ...(keepTask ? [{ feature: undefined, label: keepTask.label,
        enabled: true, run: () => keepTask.handler() }] : []),
      { feature: undefined, label: this._t("action.cancelTask"),
        enabled: this._showsDedicatedCancelAction() && mowerCanCancelTask(mower),
        run: () => this._requestCancelCurrentTask() },
      { feature: LawnMowerFeature.DOCK, label: this._dockActionLabel(mower),
        enabled: this._canDock(mower), run: () => this._dockMower() },
    ].filter(({ feature, enabled }) => enabled && (feature === undefined ||
      (feature === LawnMowerFeature.STOP
        ? mowerAdvertisesFeature(mower, feature) : mowerSupportsFeature(mower, feature))));
    return html`<ha-card lang=${this._locale}><div class="wrap">
      <strong>${title} · ${this._friendlyMowerState(mower.state)}</strong>
      <div role="status">${this._t("card.updateRequired")}</div>
      ${this._config?.show_default_actions !== false && controls.length ? html`<div class="actions">
        ${controls.map(control => html`<button type="button" ?disabled=${busy}
          @click=${control.run}>${control.label}</button>`)}
      </div>` : nothing}
      ${this._cancelTaskConfirmationOpen && this._showsDedicatedCancelAction() && mowerCanCancelTask(mower)
        ? this._renderCancelTaskConfirmation()
        : this._standardTargetAvailable(mower) ? this._renderAreaStartMenu() : nothing}
      ${feedback ? html`<div role=${feedback.error ? "alert" : "status"}>${feedback.message}</div>` : nothing}
    </div></ha-card>`;
  }

  /** One row for Sections grids: state or the reason it stopped, and the one next action. */
  private _renderTileCard(mower: HassEntity, title: string) {
    const config = this._config!;
    const alert = mowerAlerts(this.hass, config, this._t, this._locale, new Date(), this._integration).find(item => item.severity !== "info");
    const battery = this._entityState(config.battery_entity) || this._stringAttribute(mower, "battery_level", "%");
    const running = ["mowing", "returning", "paused"].includes(mower.state);
    // Same source as the Hero's mission value: a configured progress entity first.
    const progress = running ? this._heroMissionMetric().value : undefined;
    // An action result (a failed Start, a dropped connection) takes the tile's line until it clears.
    const feedback = this._actionFeedback || this._connectionFeedback(mower);
    const helpers = defaultHelperEntities(this.hass.states, config.entity, this.hass.entities, config.schedule_calendar_entity);
    const nextRun = this._nextRunLabel(mower, helpers);
    const { primary } = this._commandPlan(mower);
    const busy = Boolean(this._mutationInFlight);
    const action = primary === "pause" && mowerSupportsFeature(mower, LawnMowerFeature.PAUSE)
      ? { label: this._t("action.pause"), icon: "mdi:pause", disabled: busy, handler: () => this._pauseMowing() }
      : primary === "start" && mowerSupportsFeature(mower, LawnMowerFeature.START_MOWING)
      // The tile has no room for the area menu, so Start mows the current selection.
      ? { label: this._t("action.start"), icon: "mdi:play", disabled: busy || !this._canStartSelectedTarget(),
        handler: () => this._startMowing() }
      : undefined;
    return renderTile({
      title,
      stateKey: mower.state,
      secondary: tileSecondary(
        this._friendlyMowerState(mower.state),
        alert ? [alert.title, alert.detail].filter(Boolean).join(" · ") : undefined,
        [progress, nextRun ? `${this._t("hero.nextRun")} ${nextRun}` : undefined, battery],
      ),
      alertSeverity: alert?.severity,
      feedback,
      appearance: cardAppearance(config),
      locale: this._locale,
      action: config.show_default_actions === false ? undefined : action,
      onMoreInfo: () => this._showMoreInfo(),
    });
  }

  private _resetGarden(): void {
    this._gardenView = "map";
    this._gardenMap = undefined;
    this._gardenSource = undefined;
    this._gardenIndex = undefined;
    this._gardenKind = "lawn";
    this._gardenChosen = new Set();
    this._gardenAdjustOpen = false;
    this._gardenDraft = undefined;
  }

  private _selectGardenView(view: GardenView): void {
    const previous = this._gardenView;
    this._gardenView = view;
    this._cameraViewChanged(view === "camera", previous === "camera");
  }

  /** Areas of one kind the mower would accept now; none while it is on another map. */
  private _gardenAreas(mower: HassEntity, kind: GardenAreaKind): GardenArea[] {
    const garden = this._gardenMap;
    const service = { lawn: "start_zone_mowing", edge: "start_edge_mowing", spot: "start_spot_mowing" }[kind];
    if (!garden || !this._gardenMapCurrent(mower) || !this.hass.services?.[DREAME_LAWN_MOWER_SERVICE_DOMAIN]?.[service]) return [];
    return selectableAreas(garden.geometry, kind, mower.attributes);
  }

  /** The kinds this garden offers, and the chosen one while it is still offered. */
  private _gardenKinds(mower: HassEntity): { kinds: GardenAreaKind[]; kind: GardenAreaKind } {
    const kinds = (["lawn", "edge", "spot"] as const).filter(kind => this._gardenAreas(mower, kind).length);
    return { kinds, kind: kinds.includes(this._gardenKind) ? this._gardenKind : kinds[0] ?? "lawn" };
  }

  private _gardenMapCurrent(mower: HassEntity): boolean {
    const active = mower.attributes.app_current_map_index;
    return this._selectedZoneMapIsCurrent() && (active === undefined || active === null || active === this._gardenMap?.mapIndex);
  }

  private _gardenAreaName(area: GardenArea): string {
    return area.name || `${this._t(area.kind === "spot" ? "common.spot" : "common.zone")} ${area.number}`;
  }

  private _gardenPath(): string | undefined {
    const id = this._config?.show_map === false ? undefined : this._config?.map_entity;
    return this._mapPath(id ? this.hass?.states[id] : undefined);
  }

  private _onGardenMap(garden: GardenMap | null, source: string): void {
    const previous = this._gardenIndex;
    this._gardenMap = garden;
    this._gardenSource = source;
    if (garden) this._gardenIndex = garden.mapIndex;
    // Area IDs repeat between maps, so a choice never follows the mower to another one.
    if (previous !== undefined && garden && previous !== garden.mapIndex) {
      this._gardenChosen = new Set();
      this._gardenDraft = undefined;
    }
    const draft = this._gardenDraft;
    if (!draft || !garden || this._mutationInFlight) return;
    const saved = draft.zone === undefined ? garden.settings.all : zoneSettings(garden.settings, draft.zone);
    if ((draft.height === undefined || saved?.height === draft.height) &&
        (draft.direction === undefined || saved?.direction === draft.direction)) this._gardenDraft = undefined;
  }

  private _toggleGardenArea(key: string): void {
    const mower = this.hass.states[this._config!.entity];
    if (!mower) return;
    const areas = this._gardenAreas(mower, this._gardenKinds(mower).kind);
    this._gardenChosen = toggleArea(areas, this._gardenChosen, key, everyLawnDrawn(areas, mower.attributes));
    this._gardenDraft = undefined;
  }

  /** Where Adjust writes: the whole garden's record, or the one chosen lawn's. */
  private _gardenScope(target: GardenTarget): { zone?: number; option?: string; selector?: string } | undefined {
    if (this._gardenMap?.settings.all) return {};
    if (target.areas.length !== 1 || target.areas[0].kind === "spot") return undefined;
    const zone = target.areas[0].number;
    const selector = this._ownedCompanion("select", "zone");
    const option = selector ? this._zoneChoices(selector).find(choice => choice.id === zone)?.label : undefined;
    return option ? { zone, option, selector } : undefined;
  }

  private _ownedCompanion(domain: string, ...suffixes: string[]): string | undefined {
    return resolvedOwnedMowerCompanionEntity(this.hass.states, this._config!.entity, this.hass.entities, domain, ...suffixes);
  }

  private _gardenAdjustEntity(key: GardenAdjustment["key"], zone?: number): string | undefined {
    const id = key === "direction"
      ? this._ownedCompanion("number", "selected_mowing_direction", "selected_mowing_direction_degrees")
      : this._ownedCompanion("number", zone === undefined ? "selected_map_mowing_height" : "selected_zone_mowing_height");
    return id && !this._isUnavailableEntity(this.hass.states[id]) ? id : undefined;
  }

  private _gardenValue(key: GardenAdjustment["key"], value: number): string {
    const number = mowerNumberFormat(this._locale, this.hass.locale?.number_format, { maximumFractionDigits: 1 }).format(value);
    return key === "height" ? `${number} cm` : `${number}°`;
  }

  private _gardenSettings(target: GardenTarget) {
    const garden = this._gardenMap;
    const saved = garden ? targetSettings(garden.settings, target.areas) : undefined;
    if (!saved) return undefined;
    const scope = this._gardenScope(target);
    const draft = this._gardenDraft && this._gardenDraft.zone === scope?.zone ? this._gardenDraft : undefined;
    const adjustments = saved === "mixed" || !scope ? [] : (["height", "direction"] as const).flatMap((key): GardenAdjustment[] => {
      const value = draft?.[key] ?? saved[key], id = this._gardenAdjustEntity(key, scope.zone);
      const limits = id ? numberControlSettings(this.hass.states[id]) : undefined;
      return value === undefined || !limits ? [] : [{ key, value, limits,
        label: this._t(key === "height" ? "garden.height" : "garden.direction"), text: this._gardenValue(key, value) }];
    });
    const values = saved === "mixed" ? undefined : { ...saved, ...draft };
    const summary = !values ? this._t("garden.mixed") : [
      values.height === undefined ? undefined : this._gardenValue("height", values.height),
      values.direction === undefined ? undefined : this._t("garden.stripes", { direction: this._gardenValue("direction", values.direction) }),
    ].filter(Boolean).join(" · ");
    return summary ? {
      summary, adjustments, open: this._gardenAdjustOpen,
      // Like the other automatic controls, Hidden and Custom leave Adjust out.
      adjustable: !["hidden", "custom"].includes(this._config?.controls_mode || "auto"),
      hint: !adjustments.length ? this._t(scope ? "garden.adjustUnavailable" : "garden.adjustOne")
        : scope?.zone === undefined ? this._t("garden.savedAll")
        : this._t("garden.savedZone", { name: this._gardenAreaName(target.areas[0]) }),
    } : undefined;
  }

  private async _saveGardenSetting(target: GardenTarget, key: GardenAdjustment["key"], value: number): Promise<void> {
    const scope = this._gardenScope(target);
    const id = scope && this._gardenAdjustEntity(key, scope.zone);
    if (!scope || !id || !Number.isFinite(value) || this._mutationInFlight) return;
    const draft = this._gardenDraft = { zone: scope.zone, [key]: value };
    const mowerId = this._config!.entity, mapSelect = this._ownedCompanion("select", "map");
    const selectedMap = () => JSON.stringify([mapSelect && this.hass.states[mapSelect]?.state,
      this.hass.states[mowerId]?.attributes.selected_map_index]);
    const map = selectedMap();
    await this._runMowerAction(`number:${id}`, this._t("action.set", {
      name: this._t(key === "height" ? "garden.height" : "garden.direction"),
    }), async () => {
      // The mower's zone numbers edit whichever zone is selected in Home Assistant.
      if (scope.selector && scope.option && this.hass.states[scope.selector]?.state !== scope.option) {
        await this.hass.callService("select", "select_option", { entity_id: scope.selector, option: scope.option });
        // They follow the selected map too, where the same zone number is another lawn.
        if (selectedMap() !== map) throw new Error(this._t("card.zonesChanged"));
      }
      await this.hass.callService("number", "set_value", { entity_id: id, value });
    });
    if (this._actionFeedback?.error && this._gardenDraft === draft) this._gardenDraft = undefined;
  }

  /**
   * The mower's own all-area start, which also continues a paused run. The
   * integration's start follows its Mowing Action, so that is set first. Both calls
   * go to the mower that was tapped, even if the card is given another one meanwhile.
   */
  private async _startAllAreas(): Promise<void> {
    const mowerId = this._config!.entity;
    const selector = this._ownedCompanion("select", "mowing_action");
    const entity = selector ? this.hass.states[selector] : undefined;
    const all = "All area";
    if (entity && entity.state !== all && Array.isArray(entity.attributes.options) && entity.attributes.options.includes(all)) {
      await this.hass.callService("select", "select_option", { entity_id: selector!, option: all });
    } else if (entity?.state !== all && !["all_area", undefined].includes(
      this.hass.states[mowerId]?.attributes.selected_mowing_action as string | undefined)) {
      // Without that select, a start could mow a single earlier target instead.
      throw new Error(this._t("garden.actionUnavailable"));
    }
    await this.hass.callService("lawn_mower", "start_mowing", { entity_id: mowerId });
  }

  /** The tap may be older than the last update, so the target is resolved again here. */
  private async _startGarden(expected: string): Promise<void> {
    const mower = this.hass.states[this._config!.entity];
    if (!mower || this._mutationInFlight || gardenStage(mower.state, mower.attributes) !== "idle" || !this._canStart(mower.state)) return;
    const areas = this._gardenAreas(mower, this._gardenKinds(mower).kind);
    const target = gardenTarget(areas, this._gardenChosen, everyLawnDrawn(areas, mower.attributes));
    if (!target.areas.length || this._gardenStartLabel(target) !== expected) return;
    await this._runMowerAction("start", expected, () => {
      const start = gardenStart(this._config!.entity, target);
      return start ? this.hass.callService(start.domain, start.service, start.data) : this._startAllAreas();
    });
  }

  private _gardenStartLabel(target: GardenTarget): string {
    const kind = target.areas[0]?.kind;
    if (!target.areas.length) return this._t("garden.pickSpot");
    if (target.whole) return this._t(kind === "edge" ? "garden.mowAllEdges" : "garden.mowAll");
    const name = targetNames(target.areas.map(area => this._gardenAreaName(area)), this._locale);
    return this._t(kind === "edge" ? "garden.mowEdges" : "garden.mowTarget", { name });
  }

  private _gardenMain(mower: HassEntity, target: GardenTarget, mapUsable: boolean) {
    const busy = Boolean(this._mutationInFlight);
    const stage = gardenStage(mower.state, mower.attributes);
    if (this._config?.show_default_actions === false) return undefined;
    if (stage === "running") {
      return mowerSupportsFeature(mower, LawnMowerFeature.PAUSE)
        ? { label: this._t("action.pause"), icon: "mdi:pause", disabled: busy, handler: () => this._pauseMowing() } : undefined;
    }
    if (!mowerSupportsFeature(mower, LawnMowerFeature.START_MOWING)) return undefined;
    const available = !busy && this._canStart(mower.state);
    if (stage === "resumable") {
      const resumable = mower.attributes.task_resumable === true;
      // With zones picked, the ordinary start begins a new task, so it isn't called Continue.
      const restarts = !resumable && Boolean(this._zoneStartContext());
      return { label: this._t(restarts ? "action.startMowing" : "garden.continue"), icon: "mdi:play",
        disabled: !available || !resumable && !this._canStartSelectedTarget(),
        // Only a run the mower itself calls resumable goes through the all-area start.
        handler: () => resumable
          ? this._runMowerAction("start", this._t("garden.continue"), () => this._startAllAreas()) : this._startMowing() };
    }
    // Without a usable map, Start behaves as in the other layouts.
    if (!mapUsable) return { label: this._t("action.startMowing"), icon: "mdi:play",
      disabled: !available || !this._canStartSelectedTarget(), handler: () => this._requestStart() };
    const label = this._gardenStartLabel(target);
    // The whole garden can include a lawn the map doesn't show, so its size isn't known then.
    const area = everyLawnDrawn(target.areas, mower.attributes) || !target.whole ? targetArea(target.areas) : undefined;
    const number = mowerNumberFormat(this._locale, this.hass.locale?.number_format, { maximumFractionDigits: 0 });
    return { label, icon: "mdi:play", disabled: !available || !target.areas.length, handler: () => this._startGarden(label),
      hint: area ? `${number.format(area)} m²` : undefined };
  }

  private _gardenSecondary(mower: HassEntity): DisplayAction[] {
    const custom = this._buildCustomActions(mower);
    if (this._config?.show_default_actions === false) return custom;
    const disabled = Boolean(this._mutationInFlight);
    const keep = this._taskPreservingDockAction();
    return [
      ...(keep ? [keep] : []),
      ...(mowerSupportsFeature(mower, LawnMowerFeature.DOCK) && this._canDock(mower)
        ? [{ label: this._dockActionLabel(mower), icon: "mdi:home-import-outline", disabled, handler: () => this._dockMower() }] : []),
      ...(this._supportsCancelCurrentTask() && mowerCanCancelTask(mower)
        ? [{ label: this._t("action.cancelTask"), icon: "mdi:stop-circle-outline", disabled, handler: () => this._requestCancelCurrentTask() }] : []),
      ...(this._supportsStop(mower) && this._canStop(mower.state)
        ? [{ label: this._t("action.stop"), icon: "mdi:stop", disabled, handler: () => this._stopMowing() }] : []),
      ...custom,
    ];
  }

  private _gardenProgress(mower: HassEntity) {
    const area = this._heroCoverageMetric().area;
    // The raw state, since the displayed one follows the user's number format.
    const reported = Number.parseFloat(this._missionProgressEntity()?.state ?? "");
    const percent = area?.percent ?? (Number.isFinite(reported) ? reported : undefined);
    if (percent === undefined) return undefined;
    const format = (value: number, options: Intl.NumberFormatOptions) =>
      mowerNumberFormat(this._locale, this.hass.locale?.number_format, options).format(value);
    const left = mower.state === "mowing" && this._config?.show_mowing_estimate !== false
      ? remainingMinutes(area, mower.attributes.mowing_time) : undefined;
    const bounded = Math.max(0, Math.min(100, percent));
    return {
      percent: bounded, percentText: format(bounded / 100, { style: "percent", maximumFractionDigits: 0 }),
      left: left === undefined ? undefined : this._t("garden.left", { duration: duration(left, this._locale) }),
      area: area ? this._t("garden.done", { done: format(area.completed, { maximumFractionDigits: 0 }),
        total: `${format(area.total, { maximumFractionDigits: 0 })} ${area.unit}` }) : undefined,
    };
  }

  private _renderGardenCard(
    mower: HassEntity, title: string, subtitle: string, mapEntity: HassEntity | undefined, mapUrl: string | undefined,
    camera: HassEntity | undefined, controlEntities: string[], schedules: ScheduleControl[],
  ) {
    const config = this._config!;
    const stage = gardenStage(mower.state, mower.attributes);
    const { kinds, kind } = this._gardenKinds(mower);
    const areas = this._gardenAreas(mower, kind);
    const target = gardenTarget(areas, this._gardenChosen, everyLawnDrawn(areas, mower.attributes));
    const garden = this._gardenMap;
    const season = seasonSources(this.hass.states, (domain, suffix) => this._ownedCompanion(domain, suffix));
    const taskHistory = historyPath(mower.attributes.task_history_api_path);
    const historyAvailable = Boolean(taskHistory) || hasSeasonSources(season);
    const wanted = this._gardenView;
    const view = wanted === "camera" && !camera || wanted === "history" && !historyAvailable ? "map" : wanted;
    const nextRun = this._nextRunLabel(mower,
      defaultHelperEntities(this.hass.states, config.entity, this.hass.entities, config.schedule_calendar_entity));
    const showMap = config.show_map !== false;
    const scenePath = this._gardenPath();
    const settings = this._renderControlContent(controlEntities, schedules);
    const hasSettings = this._controlParts(controlEntities, schedules).hasContent;
    const toggle = (next: GardenView) => () => this._selectGardenView(view === next ? "map" : next);
    const draft = this._gardenDraft;
    return renderGardenLayout({
      t: this._t, title, locale: this._locale, appearance: cardAppearance(config), busy: Boolean(this._mutationInFlight),
      stateKey: mower.state.toLowerCase().replace(/[^a-z0-9_-]+/g, "-"),
      subtitle: [subtitle, nextRun ? `${this._t("hero.nextRun")} ${nextRun}` : undefined].filter(Boolean).join(" · "),
      battery: this._entityState(config.battery_entity) || this._stringAttribute(mower, "battery_level", "%"),
      stage, view, kinds, kind,
      aspect: garden ? Math.min(1.6, Math.max(0.95, garden.width / garden.height)) : 1.2,
      notice: garden && !this._gardenMapCurrent(mower) && (stage === "idle" ||
        stage === "resumable" && mower.attributes.task_resumable !== true && !this._canStartSelectedTarget())
        ? this._t("garden.otherMap") : undefined,
      media: html`
        ${scenePath ? html`<lawn-mower-mowing-map garden ?hidden=${view !== "map"}
          .hass=${this.hass} .locale=${this._locale} .path=${scenePath} .active=${this._mediaVisible && view === "map"}
          .appearanceContext=${config} .background=${config.map_background} .entityId=${config.entity}
          .tiles=${worldTileConfig(config)} .mowerSize=${mowerMarkerSize(config)} .markerImage=${markerImageUrl(config.mower_marker_image)}
          .worldDim=${config.world_background_dim} .fallbackUrl=${mapUrl} .fallbackSaved=${mapEntity?.attributes.restart_preview === true}
          .night=${this.hass.themes?.darkMode === true} .running=${stage !== "idle"}
          .areas=${stage === "idle" ? areas : []} .areaKind=${kind} .selected=${target.whole ? new Set<string>() : this._gardenChosen}
          .stripePreview=${draft?.direction === undefined ? undefined : { zone: draft.zone, direction: draft.direction }}
          @garden-map=${(event: CustomEvent<GardenMap | null>) => this._onGardenMap(event.detail, scenePath)}
          @garden-area=${(event: CustomEvent<string>) => this._toggleGardenArea(event.detail)}
        ></lawn-mower-mowing-map>`
        : view !== "map" ? nothing
        : showMap && mapUrl ? html`<img class=${mapPresentationClasses(config.map_fit, config.map_position)} src=${mapUrl} alt=${title} />`
        : html`<div class="map-placeholder" role="status">${this._t(mapEntity ? "card.mapUnavailable" : "card.mapMissing")}</div>`}
        ${camera && (view === "camera" || this._cameraMounted) ? this._renderCameraPanel(camera, view === "camera", false) : nothing}
        ${view === "history" ? html`<lawn-mower-task-history .hass=${this.hass} .path=${taskHistory} .locale=${this._locale}
          .seasonSources=${season} .scheduleOutcomes=${mower.attributes.recent_scheduled_runs} .active=${this._mediaVisible}
        ></lawn-mower-task-history>` : nothing}`,
      settings: areas.length ? this._gardenSettings(target) : undefined,
      progress: this._gardenProgress(mower),
      main: this._gardenMain(mower, target, kinds.length > 0),
      secondary: this._gardenSecondary(mower),
      links: [
        ...(camera ? [{ label: this._t("hero.camera"), icon: "mdi:cctv", pressed: view === "camera", handler: toggle("camera") }] : []),
        ...(historyAvailable ? [{ label: this._t("history.title"), icon: "mdi:history", pressed: view === "history", handler: toggle("history") }] : []),
        ...(hasSettings ? [{ label: this._t("garden.settings"), icon: "mdi:cog-outline", handler: (event: Event) => {
          this._settingsTrigger = event.currentTarget as HTMLElement;
          this._settingsOpen = true;
        } }] : []),
      ],
      alerts: this._renderAlerts(mower),
      feedback: this._actionFeedback || this._connectionFeedback(mower),
      confirmation: this._renderActionConfirmation(),
      extra: html`${settings}${this._renderRecentConditions()}${renderTiles(this._buildTiles(), tileColumns(config.tile_columns))}`,
      onKind: next => { this._gardenKind = next; this._gardenChosen = new Set(); this._gardenDraft = undefined; },
      onAdjustOpen: () => { this._gardenAdjustOpen = !this._gardenAdjustOpen; },
      onAdjustInput: (key, value) => { this._gardenDraft = { zone: this._gardenScope(target)?.zone, [key]: value }; },
      onAdjust: (key, value) => { void this._saveGardenSetting(target, key, value); },
      onMoreInfo: () => this._showMoreInfo(),
    });
  }

  private _selectStandardMedia(view: StandardMediaView, mapEntity?: HassEntity): void {
    const previous = this._shownStandardMedia;
    this._standardMediaView = view;
    this._cameraViewChanged(view === "camera", previous === "camera");
    // Choosing 3D is the request to load it, unless the integration can't confirm it works.
    if (view === "point-cloud" && !pointCloudNeedsConfirmation(mapEntity)) this._activateTraditionalPointCloud();
  }

  private _retryPointCloudModule = (): void => {
    this._pointCloudLoadError = undefined;
    this._activateTraditionalPointCloud();
  };

  private _activateTraditionalPointCloud = (): void => {
    if (!this._currentPointCloudPath()) {
      this._pointCloudLoadError = undefined;
      return;
    }
    if (
      this._traditionalPointCloudActive ||
      this._traditionalPointCloudLoading
    ) {
      return;
    }
    const generation = ++this._traditionalPointCloudGeneration;
    this._pointCloudLoadError = undefined;
    this._traditionalPointCloudLoading = true;
    void loadPointCloudModule()
      .then(() => {
        if (generation === this._traditionalPointCloudGeneration) {
          this._traditionalPointCloudActive = true;
        }
      })
      .catch(() => {
        if (generation === this._traditionalPointCloudGeneration) {
          this._pointCloudLoadError = this._t("pointCloud.rendererFailed");
        }
      })
      .finally(() => {
        if (generation === this._traditionalPointCloudGeneration) {
          this._traditionalPointCloudLoading = false;
        }
      });
  };

  private _resetTraditionalPointCloudState(): void {
    this._traditionalPointCloudGeneration += 1;
    this._traditionalPointCloudActive = false;
    this._traditionalPointCloudLoading = false;
  };

  private _resetHeroMediaState(): void {
    this._heroViewChosen = false;
    this._deleteRetainedHeroView();
    this._heroPointCloudGeneration += 1;
    this._heroView = "overview";
    this._heroViewRoute = undefined;
    this._pointCloudMounted = false;
    this._pointCloudLoadError = undefined;
    this._cameraMounted = false;
    this._clearCameraUnmountTimer();
    this._resetCameraRecovery();
  }

  private _currentPointCloudPath(): string | undefined {
    const mapEntity = this._config?.map_entity
      ? this.hass?.states[this._config.map_entity]
      : undefined;
    return pointCloudPathFromEntity(mapEntity);
  }

  private _deleteRetainedHeroView(): void {
    if (!this._config?.entity || !this._heroViewSlot) {
      return;
    }
    transientHeroViews.delete(
      transientHeroViewKey(
        this._config.entity,
        this._heroViewRoute || window.location.pathname,
        this._heroViewSlot,
      ),
    );
  }

  private _renderAlerts(mower: HassEntity) {
    if (!this.hass || !this._config) return nothing;
    return renderMowerAlerts({
      alerts: mowerAlerts(this.hass, this._config, this._t, this._locale, new Date(), this._integration),
      idle: !["mowing", "returning"].includes(mower.state),
      t: this._t,
      onSelect: alert => this._selectAlert(alert),
    });
  }

  /** Due maintenance opens the card's own Maintenance section; other alerts open their entity. */
  private _selectAlert(alert: MowerAlert): void {
    // An alert with a fix elsewhere in HA (the integration's page) goes there.
    if (alert.path) {
      history.pushState(null, "", alert.path);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
      return;
    }
    if (alert.key !== "maintenance" || !this._maintenanceParts().length) {
      this._showMoreInfo(alert.entityId);
      return;
    }
    const opened = this._usesSettingsSheet && !this._settingsOpen;
    if (opened) {
      this._settingsTrigger = this.shadowRoot?.activeElement as HTMLElement | undefined;
      this._settingsOpen = true;
    }
    void this.updateComplete.then(() => {
      const panel = this.shadowRoot?.querySelector("#maintenance-panel");
      if (panel) {
        panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      // The layout hides the section (hero_sections without controls): fall back to details.
      if (opened) {
        this._settingsOpen = false;
        this._settingsTrigger = undefined;
      }
      this._showMoreInfo(alert.entityId);
    });
  }

  private _renderRecentConditions() {
    if (!this.hass || !this._config) return nothing;
    return renderRecentConditions(
      recentMowerConditions(this.hass, this._config), this._t, this._locale,
    );
  }

  private _restoreRetainedHeroView(): void {
    if (!this._config?.entity || !this._heroViewSlot) {
      return;
    }
    const route = window.location.pathname;
    const key = transientHeroViewKey(
      this._config.entity,
      route,
      this._heroViewSlot,
    );
    const retained = transientHeroViews.get(key);
    transientHeroViews.delete(key);
    if (!heroViewRestorationAllowed(this._config.layout)) {
      return;
    }
    if (
      this._heroView === "overview" &&
      retained &&
      retained.route === route &&
      Date.now() - retained.storedAt <= HERO_VIEW_RECONNECT_TTL_MS
    ) {
      this._selectHeroView(retained.view);
    }
  }

  private _clearCameraUnmountTimer(): void {
    if (this._cameraUnmountTimer !== undefined) {
      window.clearTimeout(this._cameraUnmountTimer);
      this._cameraUnmountTimer = undefined;
    }
  }

  private _cameraCandidate(): HassEntity | undefined {
    if (!this._config || !this.hass) {
      return undefined;
    }
    const cameraEntityId =
      this._config.camera_entity ||
      defaultHelperEntities(
        this.hass.states,
        this._config.entity,
        this.hass.entities,
      ).find(
        (helper) => helper.label === "Live Video",
      )?.entityId;
    return cameraEntityId ? this.hass.states[cameraEntityId] : undefined;
  }

  /**
   * Live video starts only when chosen: a camera shown by default waits for Open camera.
   * A player left mounted after switching away stays hidden until its grace period ends.
   */
  private _renderCameraPanel(camera: HassEntity, active: boolean, tabbed: boolean) {
    const blocked = cameraBlockReason(camera);
    return html`
      <div class="camera-panel" id="media-panel-camera" ?hidden=${!active}
        role=${tabbed ? "tabpanel" : nothing} aria-labelledby=${tabbed ? "media-tab-camera" : nothing}>
        ${blocked
          ? html`
              <div class="camera-blocked" role="status">
                <ha-icon icon="mdi:shield-lock-outline"></ha-icon>
                <span>${blocked}</span>
              </div>
            `
          : !this._cameraMounted
          ? html`
              <button type="button" class="dashboard-camera-start" @click=${() => this._config?.layout === "map" ? this._selectGardenView("camera") : this._selectStandardMedia("camera")}>
                <ha-icon icon="mdi:play-circle-outline"></ha-icon>
                <strong>${this._t("dashboard.openCamera")}</strong>
                <span>${this._t("dashboard.cameraOnDemand")}</span>
              </button>
            `
          : this._mediaVisible
          ? keyed(`${camera.entity_id}:${this._cameraRenderGeneration}`, renderCameraStream({
              hass: this.hass,
              entity: camera,
              previewUrl: cameraImageUrl(camera.entity_id, camera),
              reconnecting: active && this._cameraReconnecting,
              t: this._t,
            }))
          : nothing}
      </div>
    `;
  }

  /** The camera, while it has something to show or a mounted player is recovering it. */
  private _presentableCamera(mower: HassEntity): HassEntity | undefined {
    const candidate = this._cameraCandidate();
    if (!candidate) return undefined;
    return (this._config?.camera_entity
      ? configuredCameraCanBePresented(candidate, this._cameraMounted)
      : cameraCanBePresented(candidate, this._cameraMounted, mower))
      ? candidate
      : undefined;
  }

  private _syncCameraRecovery(): void {
    const camera = this._cameraCandidate();
    if (
      !this._cameraViewActive() ||
      !this._mediaVisible ||
      !this._cameraMounted ||
      !camera
    ) {
      this._resetCameraRecovery();
      return;
    }
    if (cameraRecoveryVerified(camera)) {
      this._resetCameraRecovery();
      return;
    }
    const marker = cameraRecoveryMarker(camera);
    if (!marker) {
      if (
        this._cameraReconnecting ||
        this._cameraReconnectTimer !== undefined
      ) {
        this._resetCameraRecovery();
      }
      return;
    }
    if (marker === this._lastCameraRecoveryMarker) {
      return;
    }
    this._lastCameraRecoveryMarker = marker;
    this._cameraReconnecting = true;
    if (this._cameraReconnectTimer !== undefined) {
      window.clearTimeout(this._cameraReconnectTimer);
    }
    const delay = cameraReconnectDelayMs(this._cameraReconnectAttempt);
    this._cameraReconnectAttempt += 1;
    this._cameraReconnectTimer = window.setTimeout(() => {
      this._cameraReconnectTimer = undefined;
      if (
        this.isConnected &&
        this._cameraViewActive() &&
        this._cameraMounted
      ) {
        this._cameraRenderGeneration += 1;
      }
    }, delay);
  }

  private _resetCameraRecovery(): void {
    if (this._cameraReconnectTimer !== undefined) {
      window.clearTimeout(this._cameraReconnectTimer);
      this._cameraReconnectTimer = undefined;
    }
    this._cameraReconnectAttempt = 0;
    this._lastCameraRecoveryMarker = undefined;
    this._cameraReconnecting = false;
  }

  private _buildTiles(): DisplayTile[] {
    return (this._config?.tiles || []).flatMap(tile => {
      const result = configuredTile(
        tile,
        this.hass.states,
        entity => this._friendlyState(entity),
        this._t("common.unavailable"),
        (entity, attribute, value) =>
          this._friendlyAttributeValue(entity, attribute, value),
      );
      return result ? [result] : [];
    });
  }

  private _buildHeaderSummary(): DisplayTile[] {
    if (!this._config || !this.hass) {
      return [];
    }

    const automaticSummary: string[] = [];
    const configuredSummary: DisplayTile[] = [];
    const mower = this.hass.states[this._config.entity];
    if (!mower) {
      return [];
    }

    const error =
      this._stringAttribute(mower, "error_display") ||
      this._stringAttribute(mower, "error_text");
    // With the alert strip on, the error is explained there instead.
    if (error && this._config.show_alerts === false && !["none", "no error"].includes(error.toLowerCase())) {
      automaticSummary.push(`${this._t("common.error")} ${error}`);
    }

    const battery =
      this._entityState(this._config.battery_entity) ||
      this._stringAttribute(mower, "battery_level", "%");
    if (battery) {
      automaticSummary.push(`${this._t("hero.battery")} ${battery}`);
    }

    const configured = (this._config.summary_entities || []).map(summaryConfig);
    const legacyHero = this._config.layout === "hero";
    const mode = contentMode(this._config.summary_mode, legacyHero ? "custom" : "append");
    for (const item of configured) {
      const result = configuredTile(
        item,
        this.hass.states,
        entity => this._friendlyState(entity),
        this._t("common.unavailable"),
        (entity, attribute, value) =>
          this._friendlyAttributeValue(entity, attribute, value),
      );
      if (result) configuredSummary.push(result);
    }
    if (!configured.length || this._config.summary_mode === "auto" || this._config.summary_mode === "append") {
      const progressEntityId = this._config.progress_entity;
      const progressEntity = progressEntityId
        ? this.hass.states[progressEntityId]
        : undefined;
      const configuredProgress = this._entityState(progressEntityId);
      const progress =
        configuredProgress ||
        this._companionState("sensor", "runtime_mission_progress") ||
        this._companionState("sensor", "mowing_progress");
      if (progress) {
        const label =
          configuredProgress && progressEntity && progressEntityId
            ? entitySummaryLabel(
                progressEntityId,
                progressEntity,
                this._preferredEntityLabel(progressEntityId),
              )
            : this._t("metric.progress");
        automaticSummary.push(`${label} ${progress}`);
      }
      const currentArea = this._companionState("sensor", "runtime_current_area");
      const totalArea = this._companionState("sensor", "runtime_total_area");
      if (currentArea && totalArea) {
        automaticSummary.push(`${this._t("metric.coverage")} ${currentArea} / ${totalArea}`);
      }
    }

    // The alert strip already explains a rain delay, with its end time.
    const rainDelay = this._config.show_alerts === false
      ? this._companionSummaryFromBinary("rain_delay_active", this._t("settings.rainDelayLabel")) : undefined;
    if (rainDelay) {
      automaticSummary.push(rainDelay);
    }

    const automatic = automaticSummary.map(value => ({ label: "", value }));
    return summaryItems(configuredSummary, automatic, mode, !configured.length && this._config.summary_mode === undefined);
  }

  private _resolvedControlEntities(): string[] {
    if (!this._config) {
      return [];
    }

    const configured = (this._config.control_entities || []).filter(Boolean);
    if (!this._config.entity || !this.hass?.states) {
      return [];
    }
    const mode = contentMode(this._config.controls_mode, configured.length ? "custom" : "auto");
    return [...new Set(selectContent(mode, configured, resolvedControlEntities(
      this.hass.states,
      this._config.entity,
      [],
      this.hass.entities,
    )))];
  }

  /** The Map layout keeps its settings behind one button, whatever the other layouts use. */
  private get _usesSettingsSheet(): boolean {
    return this._config?.layout === "map" || controlsLayout(this._config?.controls_layout) === "sheet";
  }

  /** Splits the controls between the card and the settings, and tells whether settings have anything to show. */
  private _controlParts(controlEntities: string[], schedules: ScheduleControl[]) {
    const groups = controlGroups(
      controlEntities,
      this._config!,
      this.hass.entities,
    );
    const sheet = this._usesSettingsSheet;
    // The zone picker chooses what Start mows, so it stays on the card; the sheet holds the settings.
    const zonePicker = (id: string) =>
      this._zoneStartContext()?.entityId === id && this._zoneChoices(id).length >= 2;
    const onCard = sheet ? groups.inline.filter(zonePicker) : [];
    const inSheet = sheet ? groups.inline.filter(id => !zonePicker(id)) : groups.inline;
    const automation = ["hidden", "custom"].includes(this._config!.controls_mode || "auto") ? undefined
      : mowingAutomationStatus(this.hass.states, this._config!.entity);
    const maintenance = this._maintenanceParts();
    const hasContent = Boolean(inSheet.length || schedules.length || automation || groups.settings.length ||
      groups.preferences.length || maintenance.length);
    return { groups, sheet, onCard, inSheet, automation, maintenance, hasContent };
  }

  private _renderControlContent(controlEntities: string[], schedules: ScheduleControl[], hero = false) {
    const garden = this._config!.layout === "map";
    const { groups, sheet, onCard, inSheet, automation, maintenance, hasContent } = this._controlParts(controlEntities, schedules);
    const inline = inSheet.map(id => this._renderEntityControl(id));
    const inlineContent = inline.length ? hero || sheet ? inline : html`<div class="selectors">${inline}</div>` : nothing;
    const customFirst = this._config!.controls_mode === "append";
    const content = this._renderSettingsContent(groups, schedules, automation, inlineContent, customFirst);
    if (!sheet) return content;
    const picker = onCard.map(id => this._renderEntityControl(id));
    // The map itself is the zone picker while it shows the lawns.
    const mower = this.hass.states[this._config!.entity];
    const pickerContent = garden && mower && this._gardenKinds(mower).kinds.length ? nothing : picker.length && !hero ? html`<div class="selectors">${picker}</div>` : picker;
    if (!hasContent) {
      return html`${pickerContent}`;
    }
    // Parts that need attention come first in the summary, so the row shows it unopened.
    const attention = maintenance.filter(part => part.status !== "normal").map(part =>
      `${this._t(`alerts.item.${part.key}` as TranslationKey)} ${this._t(part.status === "due" ? "maintenance.due" : "maintenance.soon").toLowerCase()}`);
    const summary = settingsSummary([
      ...attention,
      schedules.length ? this._t("schedule.count", { count: schedules.length }) : undefined,
      ...inSheet.filter(id => id.startsWith("select.") || id.startsWith("input_select."))
        .map(id => this.hass.states[id])
        .filter(entity => entity && !["unavailable", "unknown"].includes(entity.state))
        .map(entity => this._friendlyState(entity!)),
    ]);
    return html`
      ${pickerContent}
      ${garden ? nothing : renderSettingsEntry({
        title: this._t("settings.sheetTitle"),
        summary,
        open: this._settingsOpen,
        onOpen: event => {
          this._settingsTrigger = event.currentTarget as HTMLElement;
          this._settingsOpen = true;
        },
      })}
      ${this._settingsOpen ? renderSettingsSheet({
        title: this._t("settings.sheetTitle"),
        closeLabel: this._t("common.close"),
        body: content,
        feedback: this._actionFeedback,
        onClose: () => this._closeSettings(),
      }) : nothing}`;
  }

  private _closeSettings(): void {
    this._settingsOpen = false;
    // Closing the sheet abandons a pending reset; reopening starts from Reset again.
    this._maintenanceConfirm = undefined;
    const trigger = this._settingsTrigger;
    this._settingsTrigger = undefined;
    void this._restoreActionFocus(trigger);
  }

  private _renderSettingsContent(
    groups: ReturnType<typeof controlGroups>,
    schedules: ScheduleControl[],
    automation: MowingAutomationStatus | undefined,
    inlineContent: unknown,
    customFirst: boolean,
  ) {
    return html`
      ${automation ? renderMowingAutomation(automation, Boolean(this._mutationInFlight), async () => {
        const current = mowingAutomationStatus(this.hass.states, this._config!.entity);
        if (current?.canToggle && current.enableEntity && current.enableEntity === automation.enableEntity) {
          await this._toggleSwitch(current.enableEntity, current.enabled);
        }
      }, this._t, this._automationControls(automation)) : nothing}
      ${automation && this._scheduleDialog ? renderMowingAutomationDialog(
        automation, this._scheduleDialog, this._automationSettings(automation),
        this._automationDialog.actions(), async () => {
          const current = mowingAutomationStatus(this.hass.states, this._config!.entity);
          if (current?.canToggle && current.enableEntity && current.enableEntity === automation.enableEntity) {
            await this._toggleSwitch(current.enableEntity, current.enabled);
          }
        }, Boolean(this._mutationInFlight), this._t, this._locale, this.hass) : nothing}
      ${customFirst ? inlineContent : nothing}
      ${schedules.length ? renderSchedulePanel(
        schedules,
        (entityId, enabled) => this._toggleSwitch(entityId, enabled), this._t,
        this._renderWeekPlan(schedules, automation), Boolean(this._mutationInFlight),
      ) : this._weekPlanHasRuns([], automation) ? html`
        <!-- Without native plans, the automation's own starts still make a week. -->
        <section class="schedule-panel">
          <div class="schedule-heading"><span><ha-icon icon="mdi:calendar-clock"></ha-icon> ${this._t("week.title")}</span></div>
          ${this._renderWeekPlan([], automation)}
        </section>` : nothing}
      ${customFirst ? nothing : inlineContent}
      ${this._renderDeviceSettingsControls(groups.settings)}
      ${this._renderPreferenceControls(groups.preferences)}
      ${this._renderMaintenance()}`;
  }

  private _weekPlanDays(schedules: ScheduleControl[], automation?: MowingAutomationStatus, now = new Date()) {
    return weekPlan(schedules, now, {
      // The automation only starts runs while it is on.
      automationStart: automation?.enabled ? automation.plan?.nextStart : undefined,
      automationLabel: automation?.scheduleName,
      forecast: this._forecast,
    });
  }

  private _weekPlanHasRuns(schedules: ScheduleControl[], automation?: MowingAutomationStatus): boolean {
    return this._weekPlanDays(schedules, automation).some(day => day.runs.length);
  }

  private _renderWeekPlan(schedules: ScheduleControl[], automation?: MowingAutomationStatus) {
    const now = new Date();
    return renderWeekPlan(this._weekPlanDays(schedules, automation, now), this._t, this._locale, now,
      clockOptions(this.hass.locale?.time_format));
  }

  /** The Hero's Next run opens the week plan in the settings sheet. */
  private _openWeekPlan(): void {
    if (this._usesSettingsSheet && !this._settingsOpen) {
      this._settingsTrigger = this.shadowRoot?.activeElement as HTMLElement | undefined;
      this._settingsOpen = true;
    }
    void this.updateComplete.then(() =>
      this.shadowRoot?.querySelector("#week-plan")?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }

  private _maintenanceParts() {
    // Like the other automatic controls, Hidden and Custom leave maintenance out.
    if (!this._config || ["hidden", "custom"].includes(this._config.controls_mode || "auto")) return [];
    return maintenanceParts(this.hass, this._config.entity);
  }

  /**
   * A pending reset confirmation is valid only for the mower and button it was asked
   * for, while that button is still offered; anything else drops it.
   */
  private _maintenanceConfirmCurrent(): boolean {
    const pending = this._maintenanceConfirm;
    return Boolean(pending && this._config?.entity === pending.mower &&
      this._maintenanceParts().some(part => part.key === pending.key && part.resetId === pending.resetId));
  }

  private _focusMaintenance(selector: string): void {
    void this.updateComplete.then(() => this.shadowRoot?.querySelector<HTMLElement>(selector)?.focus());
  }

  private _renderMaintenance() {
    const pending = this._maintenanceConfirmCurrent() ? this._maintenanceConfirm : undefined;
    return renderMaintenancePanel({
      parts: this._maintenanceParts(),
      t: this._t,
      locale: this._locale,
      busy: Boolean(this._mutationInFlight),
      confirming: pending?.key,
      onAsk: part => {
        if (!part.resetId || !this._config) return;
        this._maintenanceConfirm = { mower: this._config.entity, key: part.key, resetId: part.resetId };
        // Focus the safe choice, so a keyboard user lands on Cancel, not on the reset.
        this._focusMaintenance(`[data-maintenance-cancel="${part.key}"]`);
      },
      onCancel: key => {
        this._maintenanceConfirm = undefined;
        this._focusMaintenance(`[data-maintenance-reset="${key}"]`);
      },
      onReset: async part => {
        const confirmed = this._maintenanceConfirmCurrent() ? this._maintenanceConfirm : undefined;
        this._maintenanceConfirm = undefined;
        // Press exactly the button that was confirmed, and only while it is still offered.
        if (!confirmed || confirmed.key !== part.key) return;
        const resetId = confirmed.resetId;
        // Name the result after the part, not the button's long entity name.
        const label = this._t("maintenance.resetPart", { part: this._t(`alerts.item.${part.key}` as TranslationKey) });
        await this._runMowerAction(`button:${resetId}`, label, () =>
          this.hass.callService("button", "press", { entity_id: resetId }));
        // The row's Reset is disabled while the press runs, so focus returns to it afterwards.
        this._focusMaintenance(`[data-maintenance-reset="${part.key}"]`);
      },
    });
  }

  /** The integration advertises its own settings entities; render them with the usual controls. */
  private _automationSettings(automation: MowingAutomationStatus) {
    return [
      automation.targetEntity,
      ...(automation.rotation ? [automation.restDaysEntity, automation.maxAreaEntity] : []),
    ].filter((id): id is string => Boolean(id && this.hass.states[id]))
      .map(id => this._renderEntityControl(id));
  }

  private _automationControls(automation: MowingAutomationStatus): MowingAutomationControls {
    return {
      manage: event => {
        void this._automationDialog.open(automation);
        this._automationDialogTrigger = event.currentTarget as HTMLElement;
      },
      locale: this._locale,
    };
  }

  private _renderEntityControl(entityId: string) {
    if (entityId.startsWith("switch.")) {
      return this._renderSwitchControl(entityId);
    }
    if (entityId.startsWith("number.")) {
      return this._renderNumberControl(entityId);
    }
    if (entityId.startsWith("time.")) {
      return this._renderTimeControl(entityId);
    }
    if (this._zoneStartContext()?.entityId === entityId) {
      return this._renderZoneControl(entityId);
    }
    return this._renderSelectControl(entityId);
  }

  private _renderZoneControl(entityId: string) {
    const entity = this.hass.states[entityId];
    const choices = this._zoneChoices(entityId);
    if (!entity || choices.length < 2) {
      return this._renderSelectControl(entityId);
    }

    const selectedIds = this._selectedZoneIds(entityId, choices);
    const selected = new Set(selectedIds);
    const unavailable = ["unavailable", "unknown"].includes(
      String(entity.state).trim().toLowerCase(),
    );
    const label =
      this._controlLabel(entity) ||
      this._preferredEntityLabel(entityId) ||
      this._entityName(entityId);
    const labelId = `zone-selector-${entityId.replace(/[^a-z0-9_-]+/gi, "-")}`;
    const count = selectedIds.length;

    return html`
      <div class="selector-card zone-selector-card">
        <span class="selector-label" id=${labelId}>${label}</span>
        <div class="zone-option-list" data-columns=${this._config?.zone_picker_columns ?? "auto"} role="group" aria-labelledby=${labelId}>
          ${choices.map((choice) => {
            const checked = selected.has(choice.id);
            return html`
              <label class=${`zone-option ${checked ? "selected" : ""}`.trim()}>
                <input
                  type="checkbox"
                  .checked=${checked}
                  ?disabled=${unavailable || Boolean(this._mutationInFlight)}
                  @change=${(event: Event) =>
                    this._toggleZone(entityId, choice, event)}
                />
                <span>${choice.label}</span>
              </label>
            `;
          })}
        </div>
        <span class="zone-selection-note" aria-live="polite">
          ${count
            ? this._t("card.zoneSelection", { count })
            : this._t("card.selectZone")}
        </span>
      </div>
    `;
  }

  private _renderSwitchControl(entityId: string) {
    const entity = this.hass.states[entityId];
    if (!entity) {
      return nothing;
    }
    const label =
      this._controlLabel(entity) ||
      this._preferredEntityLabel(entityId) ||
      this._entityName(entityId);
    const enabled = entity.state === "on";
    const available = !this._isUnavailableEntity(entity);
    if (!available) {
      return html`
        <div class="selector-card">
          <span class="selector-label">${label}</span>
          <div class="selector-switch-body">
            <span>${this._t("common.unavailable")}</span>
          </div>
        </div>
      `;
    }
    return html`
      <div class="selector-card">
        <span class="selector-label">${label}</span>
        <div class="selector-switch-body">
          <span>${this._t(enabled ? "common.on" : "common.off")}</span>
          <button
            class="schedule-toggle"
            role="switch"
            aria-label=${`${label}: ${this._t(enabled ? "common.on" : "common.off")}`}
            aria-checked=${String(enabled)}
            ?disabled=${Boolean(this._mutationInFlight)}
            @click=${() => this._toggleSwitch(entityId, enabled)}
          ></button>
        </div>
      </div>
    `;
  }

  private _renderMapStatus(entity: HassEntity, mowerState: string) {
    const details = entity.attributes;
    const mapName =
      this._stringValue(details.map_name) ||
      this._stringValue(details.name);
    const live = mapIsLive(details, mowerState);
    const invalidPosition = details.runtime_position_valid === false;
    return html`
      <div class="map-status">
        ${mapName ? html`<span class="map-badge">${mapName}</span>` : nothing}
        ${live ? html`<span class="map-badge live">${this._t("card.live")}</span>` : nothing}
        ${details.restart_preview === true
          ? html`<span class="map-badge warning">${this._t("card.savedPreview")}</span>`
          : nothing}
        ${invalidPosition
          ? html`<span class="map-badge warning">${this._t("card.positionWithheld")}</span>`
          : nothing}
      </div>
    `;
  }

  private _renderSelectControl(entityId: string) {
    const entity = this.hass.states[entityId];
    if (!entity) {
      return nothing;
    }

    const options = Array.isArray(entity.attributes.options)
      ? entity.attributes.options.filter((option): option is string => typeof option === "string")
      : [];
    if (!options.length) {
      return nothing;
    }

    const label =
      this._controlLabel(entity) ||
      this._preferredEntityLabel(entityId) ||
      this._entityName(entityId);
    const unavailable = ["unavailable", "unknown"].includes(String(entity.state));
    const mapSwitchBlocked = this._mapSwitchBlocked(entityId);
    const blockedReasonId = `${entityId}-map-switch-blocked`;

    return html`
      <label class="selector-card">
        <span class="selector-label">${label}</span>
        <select
          aria-describedby=${mapSwitchBlocked ? blockedReasonId : nothing}
          ?disabled=${
            unavailable || mapSwitchBlocked || Boolean(this._mutationInFlight)
          }
          @change=${(event: Event) => this._selectOption(entityId, event)}
        >
          ${unavailable
            ? html`<option selected disabled>${this._t("common.unavailable")}</option>`
            : nothing}
          ${options.map(
            (option) => html`
              <option
                value=${option}
                ?selected=${option === String(entity.state)}
              >${this._friendlyState(entity, option)}</option>
            `,
          )}
        </select>
        ${mapSwitchBlocked
          ? html`<small id=${blockedReasonId} class="selector-hint warning">
              ${this._t("card.mapSwitchBlocked")}
            </small>`
          : nothing}
      </label>
    `;
  }

  private _mapSwitchBlocked(entityId: string): boolean {
    if (!this._config) {
      return false;
    }
    const mower = this.hass.states[this._config.entity];
    if (!mower || !mowerSessionActive(mower)) {
      return false;
    }
    return entityId === resolvedMowerMapSelector(
      this.hass.states,
      this._config.entity,
      this.hass.entities,
    );
  }

  private _renderNumberControl(entityId: string) {
    const entity = this.hass.states[entityId];
    if (!entity) {
      return nothing;
    }
    const settings = numberControlSettings(entity);
    const label =
      this._controlLabel(entity) ||
      this._preferredEntityLabel(entityId) ||
      this._entityName(entityId);
    const unavailable = ["unavailable", "unknown"].includes(
      String(entity.state).trim().toLowerCase(),
    );
    const valueLabel = settings
      ? `${settings.value}${settings.unit ? ` ${settings.unit}` : ""}`
      : this._t("common.unavailable");

    return html`
      <label class="selector-card">
        <span class="selector-number-header">
          <span class="selector-label">${label}</span>
          <span class="selector-number-value">${valueLabel}</span>
        </span>
        <input
          type=${settings?.box ? "number" : "range"}
          class=${settings?.box ? "number-box" : ""}
          inputmode=${settings?.box ? "decimal" : nothing}
          aria-label=${label}
          min=${settings?.min ?? 0}
          max=${settings?.max ?? 1}
          step=${settings?.step ?? 1}
          .value=${settings ? String(settings.value) : "0"}
          ?disabled=${unavailable || !settings || Boolean(this._mutationInFlight)}
          @change=${(event: Event) => this._setNumberValue(entityId, event)}
        />
      </label>
    `;
  }

  private _renderTimeControl(entityId: string) {
    const entity = this.hass.states[entityId];
    if (!entity) {
      return nothing;
    }
    const value = timeInputValue(entity.state);
    const available = !this._isUnavailableEntity(entity);
    const label =
      this._controlLabel(entity) ||
      this._preferredEntityLabel(entityId) ||
      this._entityName(entityId);
    if (!available || !value) {
      const status = available
        ? `${timeServiceValue(entity.state) || this._t("common.unsupportedValue")} · ${this._t("common.readOnly")}`
        : this._t("common.unavailable");
      return html`
        <div class="selector-card">
          <span class="selector-label">${label}</span>
          <div class="selector-switch-body">
            <span>${status}</span>
          </div>
        </div>
      `;
    }
    return html`
      <label class="selector-card">
        <span class="selector-label">${label}</span>
        <input
          type="time"
          step=${timeInputStep(value || "")}
          .value=${value}
          ?disabled=${Boolean(this._mutationInFlight)}
          @change=${(event: Event) => this._setTimeValue(entityId, event)}
        />
      </label>
    `;
  }

  private _renderDeviceSettingsControls(entityIds: string[]) {
    return renderDeviceSettingsPanel(
      entityIds,
      this.hass.states,
      (entityId) => this._renderEntityControl(entityId),
      this._t,
      this.hass.entities,
      (entityId, state) => {
        const entity = this.hass.states[entityId];
        return entity ? this._friendlyState(entity, state) : undefined;
      },
    );
  }

  private _renderPreferenceControls(entityIds: string[]) {
    if (!entityIds.length) {
      return nothing;
    }
    const modeEntityId = entityIds.find((entityId) =>
      entityId.endsWith("_selected_map_preference_mode"),
    );
    const heightEntityId = entityIds.find(
      (entityId) =>
        entityId.endsWith("_selected_map_mowing_height") ||
        entityId.endsWith("_selected_zone_mowing_height"),
    );
    const mode = modeEntityId ? this._entityState(modeEntityId) : undefined;
    const height = heightEntityId ? this._entityState(heightEntityId) : undefined;
    const summary = [mode, height].filter(Boolean).join(" · ");
    return html`
      <details class="preference-panel">
        <summary>
          <span class="preference-summary">
            <span>${this._t("card.preferences")}</span>
            ${summary ? html`<small>${summary}</small>` : nothing}
          </span>
        </summary>
        <div class="selectors preference-controls">
          ${entityIds.map((entityId) => this._renderEntityControl(entityId))}
        </div>
      </details>
    `;
  }

  private _buildActionGroups(
    mower: HassEntity,
  ): Array<{
    title: string;
    showTitle?: boolean;
    actions: DisplayAction[];
  }> {
    if (!this._config) {
      return [];
    }

    const defaultActions: DisplayAction[] = [];
    const { visible, primary } = this._commandPlan(mower);

    if (this._config.show_default_actions ?? true) {
      const menuOpen = this._areaMenuShown(mower);
      if (mowerSupportsFeature(mower, LawnMowerFeature.START_MOWING) && (visible.has("start") || menuOpen)) {
        defaultActions.push({
          label: menuOpen ? this._t("custom.cancel") : this._t("action.start"),
          icon: menuOpen ? "mdi:chevron-down" : "mdi:play",
          expanded: menuOpen,
          disabled:
            Boolean(this._mutationInFlight) ||
            !this._canStart(mower.state) ||
            !this._canStartSelectedTarget(),
          primary: primary === "start",
          handler: () => this._requestStart(),
        });
      }
      if (mowerSupportsFeature(mower, LawnMowerFeature.PAUSE) && visible.has("pause")) {
        defaultActions.push({
          label: this._t("action.pause"),
          icon: "mdi:pause",
          disabled:
            Boolean(this._mutationInFlight) || !this._canPause(mower.state),
          primary: primary === "pause",
          handler: () => this._pauseMowing(),
        });
      }
      if (this._supportsStop(mower) && visible.has("stop")) {
        defaultActions.push({
          label: this._t("action.stop"),
          icon: "mdi:stop",
          disabled:
            Boolean(this._mutationInFlight) || !this._canStop(mower.state),
          handler: () => this._stopMowing(),
        });
      }
      if (this._supportsCancelCurrentTask() && visible.has("cancel")) {
        defaultActions.push({
          label: this._t("action.cancelTask"),
          icon: "mdi:stop-circle-outline",
          disabled:
            Boolean(this._mutationInFlight) || !mowerCanCancelTask(mower),
          handler: () => this._requestCancelCurrentTask(),
        });
      }
      if (mowerSupportsFeature(mower, LawnMowerFeature.DOCK) && visible.has("dock")) {
        defaultActions.push({
          label: this._dockActionLabel(mower),
          icon: "mdi:home-import-outline",
          disabled:
            Boolean(this._mutationInFlight) || !this._canDock(mower),
          handler: () => this._dockMower(),
        });
      }
      const taskPreservingDock = this._taskPreservingDockAction();
      if (taskPreservingDock) defaultActions.push(taskPreservingDock);
      defaultActions.push(...this._patrolActions(mower));
    }

    const helperActions: DisplayAction[] = [];
    if (this._config.show_helper_actions ?? true) {
      helperActions.push(...this._buildHelperActions());
    }

    const customActions = this._buildCustomActions(mower);
    const customLabels = customActionLabels(
      this._t("action.custom"),
      this._config.show_custom_action_label,
    );

    return [
      { title: this._t("action.controls"), actions: defaultActions },
      { title: this._t("action.helpers"), actions: helperActions },
      {
        title: customLabels.accessibleTitle,
        showTitle: Boolean(customLabels.visibleTitle),
        actions: customActions,
      },
    ].filter((group) => group.actions.length);
  }

  private _buildCustomActions(mower: HassEntity): DisplayAction[] {
    return (this._config?.actions || []).flatMap(action => {
      if (!conditionMatches(action.visibility, this.hass.states)) return [];
      const built = this._buildConfiguredAction(action, mower);
      if (!built) return [];
      if (action.type === "start" && this._areaMenuShown(mower)) return [built];
      return [{ ...built, handler: () => {
        this._patrolMenu = undefined;
        if (action.confirmation) {
          this._closeAreaMenu(false);
          this._cancelTaskConfirmationOpen = false;
          this._cancelTaskTrigger = undefined;
          this._customActionTrigger = this.shadowRoot?.activeElement as HTMLElement | undefined;
          this._pendingCustomAction = action;
        } else return this._executeCustomAction(action);
      }}];
    });
  }

  private _executeCustomAction(action: LawnMowerActionConfig) {
    // A changed configuration, state, or mutation lock invalidates a pending action.
    if (!configuredActionStillAvailable(action, this._config, this.hass.states)) return;
    if (!this._config) return;
    const mower = this.hass.states[this._config.entity];
    if (!mower) return;
    const current = this._buildConfiguredAction(action, mower);
    if (current && !current.disabled) return current.handler();
  }

  private _closeCustomConfirmation(restoreFocus = true): HTMLElement | undefined {
    this._pendingCustomAction = undefined;
    const trigger = this._customActionTrigger;
    this._customActionTrigger = undefined;
    if (restoreFocus) void this._restoreActionFocus(trigger);
    return trigger;
  }

  private _renderCustomConfirmation() {
    const action = this._pendingCustomAction;
    if (!action) return undefined;
    return html`<lawn-mower-action-confirmation .message=${action.confirmation!} .locale=${this._locale}
      .onCancel=${() => this._closeCustomConfirmation()}
      .confirmDisabled=${Boolean(this._mutationInFlight)}
      .onConfirm=${async () => {
        if (this._mutationInFlight) return;
        const trigger = this._closeCustomConfirmation(false);
        try {
          await this._executeCustomAction(action);
        } finally {
          if (this._areaMenuContext) this._areaMenuTrigger = trigger;
          else await this._restoreActionFocus(trigger);
        }
      }}></lawn-mower-action-confirmation>`;
  }

  private _renderActionConfirmation() {
    const patrolMenu = this._renderPatrolMenu();
    if (patrolMenu) {
      return patrolMenu;
    }
    const areaMenu = this._renderAreaStartMenu();
    if (areaMenu) {
      return areaMenu;
    }
    if (!this._cancelTaskConfirmationOpen) {
      return this._renderCustomConfirmation();
    }
    return this._renderCancelTaskConfirmation();
  }

  private _renderCancelTaskConfirmation() {
    return html`<lawn-mower-action-confirmation
      .message=${this._t("action.cancelTaskConfirm")}
      .locale=${this._locale}
      .onCancel=${() => this._closeCancelTaskConfirmation()}
      .confirmDisabled=${Boolean(this._mutationInFlight)}
      .onConfirm=${() => this._confirmCancelCurrentTask()}
    ></lawn-mower-action-confirmation>`;
  }

  private _buildConfiguredAction(
    action: LawnMowerActionConfig,
    mower: HassEntity,
  ): DisplayAction | undefined {
    const type = action.type || "more-info";

    if (type === "start") {
      if (!mowerSupportsFeature(mower, LawnMowerFeature.START_MOWING)) {
        return undefined;
      }
      if (this._areaMenuShown(mower)) {
        return {
          label: this._t("custom.cancel"),
          icon: "mdi:chevron-down",
          expanded: true,
          disabled: Boolean(this._mutationInFlight),
          handler: () => { this._closeAreaMenu(); },
        };
      }
      return {
        label: action.label || this._t("action.start"),
        icon: action.icon || "mdi:play",
        expanded: false,
        disabled:
          Boolean(this._mutationInFlight) ||
          !this._canStart(mower.state) || !this._canStartSelectedTarget(),
        handler: () => this._requestStart(action),
      };
    }

    if (type === "pause") {
      if (!mowerSupportsFeature(mower, LawnMowerFeature.PAUSE)) {
        return undefined;
      }
      return {
        label: action.label || this._t("action.pause"),
        icon: action.icon || "mdi:pause",
        disabled:
          Boolean(this._mutationInFlight) || !this._canPause(mower.state),
        handler: () => this._pauseMowing(),
      };
    }

    if (type === "dock") {
      if (!mowerSupportsFeature(mower, LawnMowerFeature.DOCK)) {
        return undefined;
      }
      return {
        label: action.label || this._dockActionLabel(mower),
        icon: action.icon || "mdi:home-import-outline",
        disabled:
          Boolean(this._mutationInFlight) || !this._canDock(mower),
        handler: () => this._dockMower(),
      };
    }

    if (type === "more-info") {
      return {
        label: action.label || this._t("action.moreInfo"),
        icon: action.icon || "mdi:information-outline",
        disabled: false,
        handler: () => this._showMoreInfo(action.entity),
      };
    }

    if (type === "service" && action.service) {
      return {
        label: action.label || action.service,
        icon: action.icon || "mdi:flash-outline",
        disabled: Boolean(this._mutationInFlight),
        handler: () => this._callConfiguredService(action.service!, action.service_data),
      };
    }

    return undefined;
  }

  private _buildHelperActions(helpers?: HelperEntity[]): DisplayAction[] {
    if (!this._config) {
      return [];
    }
    return (helpers ?? defaultHelperEntities(
      this.hass.states,
      this._config.entity,
      this.hass.entities,
      this._config.schedule_calendar_entity,
    )).map((helper) => ({
      label: this._t(({
        "Live Video": "action.liveVideo",
        Schedule: "action.schedule",
        "Live Map": "action.liveMap",
        "All Maps": "action.allMaps",
        "Maintenance Point": "action.maintenancePoint",
      } as Record<string, TranslationKey>)[helper.label] || "action.moreInfo"),
      icon: helper.icon,
      disabled:
        helper.action === "press" &&
        (Boolean(this._mutationInFlight) ||
          this.hass.states[helper.entityId]?.state === "unavailable"),
      handler: () =>
        helper.action === "press"
          ? this._pressButton(helper.entityId)
          : this._showMoreInfo(helper.entityId),
    }));
  }

  private _friendlyState(entity: HassEntity, state?: string): string {
    const raw = String(state ?? entity.state);
    const formatted = this._usesHomeAssistantLocale
      ? homeAssistantState(this.hass, entity, state)
      : undefined;
    if (formatted && formatted !== raw) {
      return formatted;
    }

    const translated = translatedDreameEntityValue(
      entity.entity_id,
      raw,
      this._locale,
      this._t,
      this.hass.entities?.[entity.entity_id],
    );
    if (translated) {
      return translated;
    }

    const unit = entity.attributes.unit_of_measurement;
    if (state === undefined && typeof unit === "string" && unit) {
      return `${entity.state} ${unit}`;
    }
    return this._humanizeEntityState(entity.entity_id, formatted ?? raw);
  }

  private _friendlyAttributeValue(
    entity: HassEntity,
    attribute: string,
    value: unknown,
  ): string {
    return (
      (this._usesHomeAssistantLocale
        ? homeAssistantAttributeValue(this.hass, entity, attribute, value)
        : undefined) ??
      String(value)
    );
  }

  private _entityState(entityId?: string): string | undefined {
    if (!entityId) {
      return undefined;
    }
    const entity = this.hass.states[entityId];
    return entity && !this._isUnavailableEntity(entity)
      ? this._friendlyState(entity)
      : undefined;
  }

  private _stringAttribute(
    entity: HassEntity,
    attribute: string,
    unit?: string,
  ): string | undefined {
    const value = entity.attributes[attribute];
    if (value === undefined || value === null || value === "") {
      return undefined;
    }
    return unit ? `${String(value)} ${unit}` : this._humanizeValue(String(value));
  }

  private _stringValue(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private _humanizeValue(value: string): string {
    const trimmed = value.trim();
    if (!trimmed) {
      return trimmed;
    }

    const direct = FRIENDLY_STATE[trimmed];
    if (direct) {
      return this._t(direct);
    }

    const normalized = trimmed.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    if (!normalized) {
      return trimmed;
    }

    const lowered = normalized.toLowerCase();
    const mapped = VALUE_ALIASES[lowered] || lowered;
    return mapped.charAt(0).toUpperCase() + mapped.slice(1);
  }

  private _humanizeEntityState(entityId: string, value: string): string {
    const normalized = value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

    if (entityId.endsWith("_weather_protection_status")) {
      if (normalized === "rain protection enabled" || normalized === "enabled") {
        return this._t("common.enabled");
      }
      if (normalized === "rain protection disabled" || normalized === "disabled") {
        return this._t("common.disabled");
      }
    }

    if (entityId.endsWith("_task_status") || entityId.endsWith("_task_status_name")) {
      if (this._isUnknownLike(value)) {
        return this._t("common.unknown");
      }
    }

    return this._humanizeValue(value);
  }

  private _isUnknownLike(value: string): boolean {
    const normalized = value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    return ["unknown", "unavailable", "none", "task unknown"].includes(normalized);
  }

  private _preferredEntityLabel(entityId: string, fallback?: string): string {
    if (entityId.endsWith("_weather_protection_status")) {
      return this._t("settings.rainProtection");
    }
    if (entityId.endsWith("_state_name")) {
      return this._t("common.state");
    }
    if (entityId.endsWith("_task_status") || entityId.endsWith("_task_status_name")) {
      return this._t("common.task");
    }
    if (entityId.endsWith("_battery")) {
      return this._t("hero.battery");
    }
    if (entityId.endsWith("_selected_mowing_action")) {
      return this._t("planner.selectedAction");
    }
    if (entityId.endsWith("_selected_target")) {
      return this._t("planner.selectedTarget");
    }
    if (entityId.endsWith("_selected_map")) {
      return this._t("planner.selectedMap");
    }
    if (entityId.endsWith("_selected_zone_mowing_height")) {
      return this._t("planner.mowingHeight");
    }
    if (entityId.endsWith("_selected_map_mowing_height")) {
      return this._t("planner.globalMowingHeight");
    }
    if (entityId.endsWith("_selected_map_preference_mode")) {
      return this._t("planner.preferenceMode");
    }
    if (
      entityId.endsWith("_selected_mowing_efficiency") ||
      entityId.endsWith("_selected_efficient_mode")
    ) {
      return this._t("planner.mowingEfficiency");
    }
    if (entityId.endsWith("_selected_mowing_direction_mode")) {
      return this._t("planner.directionMode");
    }
    if (
      entityId.endsWith("_selected_mowing_direction") ||
      entityId.endsWith("_selected_mowing_direction_degrees")
    ) {
      return this._t("planner.direction");
    }
    if (
      entityId.endsWith("_selected_turning_method") ||
      entityId.endsWith("_selected_edge_cutting_style") ||
      entityId.endsWith("_selected_edge_mowing_walk_mode")
    ) {
      return this._t("planner.turningMethod");
    }
    if (
      entityId.endsWith("_selected_obstacle_height") ||
      entityId.endsWith("_selected_obstacle_avoidance_height_cm")
    ) {
      return this._t("planner.obstacleHeight");
    }
    if (
      entityId.endsWith("_selected_obstacle_distance") ||
      entityId.endsWith("_selected_obstacle_avoidance_distance_cm")
    ) {
      return this._t("planner.obstacleDistance");
    }
    if (
      entityId.endsWith("_selected_automatic_edge_cutting") ||
      entityId.endsWith("_selected_edge_mowing_auto")
    ) {
      return this._t("planner.automaticEdge");
    }
    if (
      entityId.endsWith("_selected_safe_edge_cutting") ||
      entityId.endsWith("_selected_edge_mowing_safe")
    ) {
      return this._t("planner.safeEdge");
    }
    if (
      entityId.endsWith("_selected_edgemaster") ||
      entityId.endsWith("_selected_edge_cutting_attachment")
    ) {
      return "EdgeMaster";
    }
    if (
      entityId.endsWith("_selected_edge_obstacle_avoidance") ||
      entityId.endsWith("_selected_edge_mowing_obstacle_avoidance")
    ) {
      return this._t("planner.edgeAvoidance");
    }
    if (
      entityId.endsWith("_selected_lidar_obstacle_recognition") ||
      entityId.endsWith("_selected_obstacle_avoidance_enabled")
    ) {
      return this._t("planner.lidar");
    }
    if (
      entityId.endsWith("_selected_avoid_people") ||
      entityId.endsWith("_selected_people")
    ) {
      return this._t("planner.avoidPeople");
    }
    if (
      entityId.endsWith("_selected_avoid_animals") ||
      entityId.endsWith("_selected_animals")
    ) {
      return this._t("planner.avoidAnimals");
    }
    if (
      entityId.endsWith("_selected_avoid_objects") ||
      entityId.endsWith("_selected_objects")
    ) {
      return this._t("planner.avoidObjects");
    }
    if (entityId.endsWith("_maintenance_point")) {
      return this._t("action.maintenancePoint");
    }
    if (entityId.endsWith("_selected_zone_efficiency_mode")) {
      return this._t("planner.efficiency");
    }
    if (entityId.endsWith("_selected_zone_direction_mode")) {
      return this._t("planner.directionShort");
    }
    if (entityId.endsWith("_selected_zone_obstacle_avoidance")) {
      return this._t("planner.obstacleAvoidance");
    }
    if (entityId.endsWith("_selected_zone_obstacle_distance")) {
      return this._t("planner.obstacleDistance");
    }
    if (entityId.endsWith("_selected_zone_obstacle_height")) {
      return this._t("planner.obstacleHeight");
    }
    if (entityId.endsWith("_selected_zone_obstacle_classes")) {
      return this._t("planner.obstacleClasses");
    }
    if (entityId.endsWith("_mowing_action")) {
      return this._t("planner.mowingAction");
    }
    if (entityId.endsWith("_zone")) {
      return this._t("common.zone");
    }
    if (entityId.endsWith("_spot")) {
      return this._t("common.spot");
    }
    if (entityId.endsWith("_map")) {
      return this._t("action.map");
    }
    if (entityId.endsWith("_mowing_progress")) {
      return this._t("metric.progress");
    }
    if (entityId.endsWith("_runtime_mission_progress")) {
      return this._t("runtime.missionProgress");
    }
    if (entityId.endsWith("_runtime_current_area")) {
      return this._t("runtime.currentArea");
    }
    if (entityId.endsWith("_runtime_total_area")) {
      return this._t("runtime.totalArea");
    }
    if (entityId.endsWith("_runtime_position_x")) {
      return this._t("runtime.positionX");
    }
    if (entityId.endsWith("_runtime_position_y")) {
      return this._t("runtime.positionY");
    }
    if (entityId.endsWith("_runtime_heading")) {
      return this._t("runtime.heading");
    }
    if (entityId.endsWith("_runtime_live_track_length")) {
      return this._t("runtime.liveTrail");
    }
    if (entityId.endsWith("_runtime_live_track_point_count")) {
      return this._t("runtime.livePoints");
    }
    if (entityId.endsWith("_runtime_live_track_segment_count")) {
      return this._t("runtime.liveSegments");
    }
    if (entityId.endsWith("_current_cleaned_area")) {
      return this._t("runtime.cutArea");
    }
    if (entityId.endsWith("_current_cleaning_time")) {
      return this._t("common.time");
    }
    if (entityId.endsWith("_observed_mowing_time")) {
      return this._t(this.hass.states[entityId]?.attributes.partial !== false
        ? "runtime.observedTimePartial" : "runtime.observedTime");
    }
    if (entityId.endsWith("_current_zone")) {
      return this._t("runtime.currentZone");
    }
    if (entityId.endsWith("_active_segment_count")) {
      return this._t("runtime.activeSegments");
    }
    if (entityId.endsWith("_current_app_map_area")) {
      return this._t("runtime.mapArea");
    }
    if (entityId.endsWith("_current_app_map_zone_count")) {
      return this._t("common.zones");
    }
    if (entityId.endsWith("_current_app_map_spot_count")) {
      return this._t("common.spots");
    }
    if (entityId.endsWith("_current_app_map_trajectory_point_count")) {
      return this._t("runtime.pathPoints");
    }
    if (entityId.endsWith("_current_app_map_trajectory_length")) {
      return this._t("runtime.pathLength");
    }
    if (entityId.endsWith("_current_app_map_mow_path_length")) {
      return this._t("runtime.trailLength");
    }
    if (entityId.endsWith("_current_app_map_cut_relation_count")) {
      return this._t("runtime.cutLinks");
    }
    if (entityId.endsWith("_error")) {
      return this._t("common.error");
    }
    return fallback || this._entityName(entityId);
  }

  /** Related entities read without the mower's own name in front of them. */
  private _controlLabel(entity: HassEntity): string | undefined {
    const name = this._friendlyName(entity);
    const mower = this._config ? this.hass.states[this._config.entity] : undefined;
    return name && withoutDevicePrefix(name, [mower && this._friendlyName(mower), this._config?.name]);
  }

  private _friendlyName(entity: HassEntity): string | undefined {
    const value = entity.attributes.friendly_name;
    return typeof value === "string" ? value : undefined;
  }

  private _entityName(entityId: string): string {
    return entityId.split(".")[1]?.replace(/_/g, " ") || entityId;
  }

  private _friendlyMowerState(state: string): string {
    return this._humanizeValue(state);
  }

  private _cameraUrl(entity: HassEntity): string {
    return cameraImageUrl(entity.entity_id, entity);
  }

  private _missionProgressEntity(): HassEntity | undefined {
    const configuredId = this._config?.progress_entity;
    const configured = configuredId ? this.hass.states[configuredId] : undefined;
    const configuredUnit = configured?.attributes.unit_of_measurement;
    const configuredIsProgress = Boolean(
      configuredId &&
        configured &&
        !this._isUnavailableEntity(configured) &&
        (configuredUnit === "%" || configuredId.endsWith("_progress")),
    );
    return configuredIsProgress
      ? configured
      : firstAvailableEntity([
          this._companionEntity("sensor", "runtime_mission_progress"),
          this._companionEntity("sensor", "mowing_progress"),
        ]);
  }

  private _heroMissionMetric(): HeroMetric {
    const entity = this._missionProgressEntity();
    return {
      label: this._t(entity?.attributes.cached === true ? "metric.lastMission" : "hero.mission"),
      value: entity ? this._friendlyState(entity) : undefined,
    };
  }

  private _heroCoverageMetric(): HeroMetric {
    const coverageEntities = resolvedCoverageEntityIds(
      this.hass.states,
      this._config?.entity || "",
      this._config?.coverage_entity,
      this._config?.coverage_total_entity,
    );
    const current = coverageEntities.current
      ? this.hass.states[coverageEntities.current]
      : undefined;
    const total = coverageEntities.total
      ? this.hass.states[coverageEntities.total]
      : undefined;
    const currentValue =
      current && !this._isUnavailableEntity(current) ? this._friendlyState(current) : undefined;
    const totalValue =
      total && !this._isUnavailableEntity(total) ? this._friendlyState(total) : undefined;
    const currentUnit = current?.attributes.unit_of_measurement;
    const totalUnit = total?.attributes.unit_of_measurement;
    const combinedValue =
      currentValue &&
      totalValue &&
      typeof currentUnit === "string" &&
      currentUnit &&
      currentUnit === totalUnit
        ? `${current?.state} / ${total?.state} ${currentUnit}`
        : currentValue && totalValue
          ? `${currentValue} / ${totalValue}`
          : currentValue || totalValue;
    return {
      label:
        current?.attributes.cached === true || total?.attributes.cached === true
          ? this._t("metric.lastCoverage")
          : this._t("metric.coverage"),
      value: combinedValue,
      area: mowingAreaProgress(current, total),
    };
  }

  private _mapEntity(): HassEntity | undefined {
    if (!this._config?.map_entity) {
      return undefined;
    }
    return this.hass.states[this._config.map_entity];
  }

  private _entityAttributeString(entity: HassEntity, attribute: string): string | undefined {
    const value = entity.attributes[attribute];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private _entityAttributeInteger(entity: HassEntity, attribute: string): number | undefined {
    const value = entity.attributes[attribute];
    return typeof value === "number" && Number.isInteger(value) ? value : undefined;
  }

  private _entityAttributeRecord(
    entity: HassEntity,
    attribute: string,
  ): Record<string, unknown> | undefined {
    const value = entity.attributes[attribute];
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  }

  private _recordString(
    record: Record<string, unknown> | undefined,
    attribute: string,
  ): string | undefined {
    const value = record?.[attribute];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private _recordNumber(
    record: Record<string, unknown> | undefined,
    attribute: string,
  ): number | undefined {
    const value = record?.[attribute];
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }

  private _recordBoolean(
    record: Record<string, unknown> | undefined,
    attribute: string,
  ): boolean | undefined {
    const value = record?.[attribute];
    return typeof value === "boolean" ? value : undefined;
  }

  private _recordStringArray(
    record: Record<string, unknown> | undefined,
    attribute: string,
  ): string[] | undefined {
    const value = record?.[attribute];
    return Array.isArray(value) && value.every((item) => typeof item === "string")
      ? value
      : undefined;
  }

  private _numberAttribute(entity: HassEntity, attribute: string): number | undefined {
    const value = entity.attributes[attribute];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === "string" && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    return undefined;
  }

  private _formatMeters(value: number): string {
    const decimals = value >= 10 ? 1 : 2;
    return `${value.toFixed(decimals)} m`;
  }

  private _formatCoordinate(value: number): string {
    return Number.isInteger(value) ? `${value}` : value.toFixed(1);
  }

  private _formatCentimeters(value: number): string {
    const normalized = Number.isInteger(value) ? `${Math.round(value)}` : value.toFixed(1);
    return `${normalized} cm`;
  }

  private _formatOptionalCentimeters(value: number | undefined): string | undefined {
    return value !== undefined ? this._formatCentimeters(value) : undefined;
  }

  private _humanizedOptionalBoolean(value: boolean | undefined): string | undefined {
    if (value === undefined) {
      return undefined;
    }
    return this._t(value ? "common.enabled" : "common.disabled");
  }

  private _humanizedOptionalList(values: string[] | undefined): string | undefined {
    if (!values?.length) {
      return undefined;
    }
    return values.map((value) => this._humanizeValue(value)).join(", ");
  }

  private _humanizedOptionalValue(value: string | undefined): string | undefined {
    return value ? this._humanizeValue(value) : undefined;
  }

  private _formatOptionalCount(value: number | undefined): string | undefined {
    if (value === undefined) {
      return undefined;
    }
    return `${Math.round(value)}`;
  }

  private _selectedZoneDirectionLabel(
    preference: Record<string, unknown> | undefined,
  ): string | undefined {
    const mode = this._recordString(preference, "mowing_direction_mode_name");
    const degrees = this._recordNumber(preference, "mowing_direction_degrees");
    const modeLabel = this._humanizedOptionalValue(mode);
    if (modeLabel && degrees !== undefined) {
      return `${modeLabel} (${Math.round(degrees)}°)`;
    }
    if (modeLabel) {
      return modeLabel;
    }
    if (degrees !== undefined) {
      return `${Math.round(degrees)}°`;
    }
    return undefined;
  }

  private _selectedZonePreferenceDetails(
    mower: HassEntity,
    target?: string,
  ): SelectedZonePreferenceDetails | undefined {
    const selectedZoneId = this._entityAttributeInteger(mower, "selected_zone_id");
    const selectedAction = this._entityAttributeString(mower, "selected_mowing_action");
    const preference = this._entityAttributeRecord(mower, "selected_zone_preference");
    const targetLabel = target?.toLowerCase();
    const hasZoneContext =
      selectedAction === "zone" ||
      (targetLabel?.includes("zone") ?? false);
    if (!hasZoneContext) {
      return undefined;
    }

    const mowingHeight =
      this._companionState("sensor", "selected_zone_mowing_height") ||
      this._formatOptionalCentimeters(this._recordNumber(preference, "mowing_height_cm"));
    const efficiencyMode =
      this._companionState("sensor", "selected_zone_efficiency_mode") ||
      this._humanizedOptionalValue(this._recordString(preference, "efficient_mode_name"));
    const directionMode =
      this._companionState("sensor", "selected_zone_direction_mode") ||
      this._selectedZoneDirectionLabel(preference);
    const obstacleAvoidance =
      this._companionState("sensor", "selected_zone_obstacle_avoidance") ||
      this._humanizedOptionalBoolean(this._recordBoolean(preference, "obstacle_avoidance_enabled"));
    const obstacleDistance =
      this._companionState("sensor", "selected_zone_obstacle_distance") ||
      this._formatOptionalCentimeters(
        this._recordNumber(preference, "obstacle_avoidance_distance_cm"),
      );
    const obstacleHeight =
      this._companionState("sensor", "selected_zone_obstacle_height") ||
      this._formatOptionalCentimeters(
        this._recordNumber(preference, "obstacle_avoidance_height_cm"),
      );
    const obstacleClasses =
      this._companionState("sensor", "selected_zone_obstacle_classes") ||
      this._humanizedOptionalList(
        this._recordStringArray(preference, "obstacle_avoidance_ai_classes"),
      );
    const zoneLabel =
      this._recordString(preference, "label") ||
      (selectedZoneId !== undefined ? `${this._t("common.zone")} #${selectedZoneId}` : undefined);

    if (
      !zoneLabel &&
      !mowingHeight &&
      !efficiencyMode &&
      !directionMode &&
      !obstacleAvoidance &&
      !obstacleDistance &&
      !obstacleHeight &&
      !obstacleClasses
    ) {
      return undefined;
    }

    return {
      zoneLabel,
      mowingHeight,
      efficiencyMode,
      directionMode,
      obstacleAvoidance,
      obstacleDistance,
      obstacleHeight,
      obstacleClasses,
    };
  }

  private _selectedMapPreferenceDetails(
    mower: HassEntity,
  ): SelectedMapPreferenceDetails | undefined {
    const preference = this._entityAttributeRecord(mower, "selected_map_preference");
    const modeSensor = this._companionState("sensor", "selected_map_preference_mode");
    const modeKey =
      this._recordString(preference, "mode_name") ||
      this._entityAttributeString(mower, "selected_map_preference_mode");
    const modeLabel = modeSensor || this._humanizedOptionalValue(modeKey);
    const areaCount =
      this._companionState("sensor", "selected_map_preference_area_count") ||
      this._formatOptionalCount(this._recordNumber(preference, "area_count"));
    const preferenceCount =
      this._companionState("sensor", "selected_map_preference_count") ||
      this._formatOptionalCount(this._recordNumber(preference, "preference_count"));

    if (!modeLabel && !areaCount && !preferenceCount) {
      return undefined;
    }

    return {
      modeLabel,
      modeKey: modeKey?.trim().toLowerCase(),
      areaCount,
      preferenceCount,
    };
  }

  private _plannedRunDetails(mower: HassEntity): PlannedRunDetails | undefined {
    const selectedActionKey = this._entityAttributeString(mower, "selected_mowing_action");
    const action =
      this._companionState("sensor", "selected_mowing_action") ||
      this._entityAttributeString(mower, "selected_mowing_action_label") ||
      this._entityAttributeString(mower, "task_status_name");
    const selectedMap =
      this._companionState("sensor", "selected_map") ||
      this._entityAttributeString(mower, "selected_map_label");
    const activeMap = this._entityAttributeString(mower, "app_current_map_label");
    const selectedTarget = this._companionState("sensor", "selected_target");
    const selectedZoneId = this._entityAttributeInteger(mower, "selected_zone_id");
    const selectedSpotId = this._entityAttributeInteger(mower, "selected_spot_id");
    const selectedContourLabel = this._entityAttributeString(mower, "selected_contour_label");
    const needsMapSwitch = mower.attributes.selected_map_matches_active_app_map === false;

    let target = selectedTarget;
    if (!target) {
      if (selectedActionKey === "edge" && selectedContourLabel) {
        target = selectedContourLabel;
      } else if (selectedActionKey === "spot" && selectedSpotId !== undefined) {
        target = `${this._t("common.spot")} #${selectedSpotId}`;
      } else if (selectedZoneId !== undefined) {
        target = `${this._t("planner.zone")} #${selectedZoneId}`;
      } else if (selectedContourLabel) {
        target = selectedContourLabel;
      } else if (selectedSpotId !== undefined) {
        target = `${this._t("common.spot")} #${selectedSpotId}`;
      }
    }

    const zoneContext = this._zoneStartContext();
    if (zoneContext) {
      const selectedLabels = zoneSelectionLabels(
        zoneContext.choices,
        zoneContext.zoneIds,
      );
      target = selectedLabels.length
        ? selectedLabels.join(", ")
        : this._t("card.noZones");
    }

    const selectedMapPreferences = this._selectedMapPreferenceDetails(mower);

    if (!action && !selectedMap && !activeMap && !target && !needsMapSwitch && !selectedMapPreferences) {
      return undefined;
    }

    const selectedZonePreferences = this._selectedZonePreferenceDetails(mower, target);

    return {
      action,
      selectedMap,
      activeMap,
      target,
      needsMapSwitch,
      selectedMapPreferences,
      selectedZonePreferences,
    };
  }

  private _runtimeSessionDetails(): RuntimeSessionDetails | undefined {
    const mapEntity = this._mapEntity();
    const observedEntity = this._companionEntity("sensor", "observed_mowing_time");
    const observedTime = observedEntity && !this._isUnavailableEntity(observedEntity)
      ? this._friendlyState(observedEntity) : undefined;
    const missionProgress =
      this._companionState("sensor", "runtime_mission_progress") ||
      this._companionState("sensor", "mowing_progress");
    const currentArea =
      this._companionState("sensor", "runtime_current_area") ||
      this._companionState("sensor", "current_cleaned_area");
    const totalArea = this._companionState("sensor", "runtime_total_area");
    const currentZone = this._companionState("sensor", "current_zone");
    const bluetoothState =
      this._companionBinaryStateLabel(
        "bluetooth_connected",
        this._t("common.connected"),
        this._t("common.disconnected"),
      ) ||
      undefined;

    const trailLengthM = mapEntity
      ? this._numberAttribute(mapEntity, "runtime_track_length_m")
      : undefined;
    const pointCount = mapEntity
      ? this._numberAttribute(mapEntity, "runtime_track_point_count")
      : undefined;
    const segmentCount = mapEntity
      ? this._numberAttribute(mapEntity, "runtime_track_segment_count")
      : undefined;
    const headingDeg = mapEntity
      ? this._numberAttribute(mapEntity, "runtime_heading_deg")
      : undefined;
    const positionX = mapEntity ? this._numberAttribute(mapEntity, "runtime_pose_x") : undefined;
    const positionY = mapEntity ? this._numberAttribute(mapEntity, "runtime_pose_y") : undefined;
    const source =
      mapEntity &&
      typeof mapEntity.attributes.source === "string" &&
      mapEntity.attributes.source
        ? mapEntity.attributes.source
        : undefined;

    const hasAnyRuntimeData =
      observedTime !== undefined ||
      missionProgress !== undefined ||
      currentArea !== undefined ||
      totalArea !== undefined ||
      currentZone !== undefined ||
      (trailLengthM !== undefined && trailLengthM > 0) ||
      (pointCount !== undefined && pointCount > 1) ||
      (segmentCount !== undefined && segmentCount > 0) ||
      headingDeg !== undefined ||
      (positionX !== undefined && positionY !== undefined);
    if (!hasAnyRuntimeData) {
      return undefined;
    }

    return {
      observedTime,
      observedTimePartial: observedEntity?.attributes.partial !== false,
      missionProgress,
      currentArea,
      totalArea,
      currentZone,
      bluetoothState,
      trailLengthM,
      pointCount,
      segmentCount,
      headingDeg,
      positionX,
      positionY,
      source,
    };
  }

  private _renderPlannedRunPanel(plannedRun: PlannedRunDetails) {
    const metrics: Array<{ label: string; value: string }> = [];

    if (plannedRun.action) {
      metrics.push({
        label: this._t("planner.action"),
        value: plannedRun.action,
      });
    }

    if (plannedRun.selectedMap) {
      metrics.push({
        label: this._t("planner.selectedMap"),
        value: plannedRun.selectedMap,
      });
    }

    if (plannedRun.activeMap && plannedRun.activeMap !== plannedRun.selectedMap) {
      metrics.push({
        label: this._t("planner.activeMap"),
        value: plannedRun.activeMap,
      });
    }

    if (plannedRun.target) {
      metrics.push({
        label: this._t("planner.target"),
        value: plannedRun.target,
      });
    }

    const mapPreferences = plannedRun.selectedMapPreferences;
    if (mapPreferences?.modeLabel) {
      metrics.push({
        label: this._t("planner.preferenceMode"),
        value: mapPreferences.modeLabel,
      });
    }
    if (mapPreferences?.areaCount) {
      metrics.push({
        label: this._t("planner.preferenceAreas"),
        value: mapPreferences.areaCount,
      });
    }
    if (mapPreferences?.preferenceCount) {
      metrics.push({
        label: this._t("planner.storedPreferences"),
        value: mapPreferences.preferenceCount,
      });
    }

    const zonePreferences = plannedRun.selectedZonePreferences;
    if (zonePreferences?.zoneLabel && zonePreferences.zoneLabel !== plannedRun.target) {
      metrics.push({
        label: this._t("planner.zone"),
        value: zonePreferences.zoneLabel,
      });
    }
    if (zonePreferences?.mowingHeight) {
      metrics.push({
        label: this._t("planner.mowingHeight"),
        value: zonePreferences.mowingHeight,
      });
    }
    if (zonePreferences?.efficiencyMode) {
      metrics.push({
        label: this._t("planner.efficiency"),
        value: zonePreferences.efficiencyMode,
      });
    }
    if (zonePreferences?.directionMode) {
      metrics.push({
        label: this._t("planner.directionShort"),
        value: zonePreferences.directionMode,
      });
    }
    if (zonePreferences?.obstacleAvoidance) {
      metrics.push({
        label: this._t("planner.obstacleAvoidance"),
        value: zonePreferences.obstacleAvoidance,
      });
    }
    if (zonePreferences?.obstacleDistance) {
      metrics.push({
        label: this._t("planner.obstacleDistance"),
        value: zonePreferences.obstacleDistance,
      });
    }
    if (zonePreferences?.obstacleHeight) {
      metrics.push({
        label: this._t("planner.obstacleHeight"),
        value: zonePreferences.obstacleHeight,
      });
    }
    if (zonePreferences?.obstacleClasses) {
      metrics.push({
        label: this._t("planner.obstacleAi"),
        value: zonePreferences.obstacleClasses,
      });
    }

    if (!metrics.length && !plannedRun.needsMapSwitch) {
      return nothing;
    }

    return html`
      <div class="target-panel">
        <div class="target-header">
          <div class="target-title">${this._t("card.plannedRun")}</div>
          <div class="target-badge">${this._t("card.startPreview")}</div>
        </div>
        <div class="target-grid">
          ${metrics.map(
            (metric) => html`
              <div class="target-metric">
                <div class="target-metric-label">${metric.label}</div>
                <div class="target-metric-value">${metric.value}</div>
              </div>
            `,
          )}
        </div>
        ${mapPreferences?.modeKey === "global" && zonePreferences
          ? html`
              <div class="target-note">
                ${this._t("planner.globalModeNote")}
              </div>
            `
          : nothing}
        ${plannedRun.needsMapSwitch
          ? html`
              <div class="target-note">
                ${this._t("planner.mapMismatchNote")}
              </div>
            `
          : nothing}
      </div>
    `;
  }

  private _renderRuntimeSessionPanel(runtimeSession: RuntimeSessionDetails) {
    const metrics: Array<{ label: string; value: string }> = [];

    if (runtimeSession.observedTime) {
      metrics.push({
        label: this._t(runtimeSession.observedTimePartial
          ? "runtime.observedTimePartial" : "runtime.observedTime"),
        value: runtimeSession.observedTime,
      });
    }

    if (runtimeSession.missionProgress) {
      metrics.push({
        label: this._t("metric.progress"),
        value: runtimeSession.missionProgress,
      });
    }

    if (runtimeSession.currentArea && runtimeSession.totalArea) {
      metrics.push({
        label: this._t("metric.coverage"),
        value: `${runtimeSession.currentArea} / ${runtimeSession.totalArea}`,
      });
    } else if (runtimeSession.currentArea) {
      metrics.push({
        label: this._t("runtime.currentArea"),
        value: runtimeSession.currentArea,
      });
    }

    if (runtimeSession.currentZone) {
      metrics.push({
        label: this._t("runtime.currentZone"),
        value: runtimeSession.currentZone,
      });
    }

    if (runtimeSession.bluetoothState) {
      metrics.push({
        label: this._t("runtime.bluetooth"),
        value: runtimeSession.bluetoothState,
      });
    }

    if (runtimeSession.trailLengthM !== undefined && runtimeSession.trailLengthM > 0) {
      metrics.push({
        label: this._t("runtime.liveTrail"),
        value: this._formatMeters(runtimeSession.trailLengthM),
      });
    }

    if (runtimeSession.pointCount !== undefined && runtimeSession.pointCount > 1) {
      metrics.push({
        label: this._t("runtime.points"),
        value: `${Math.round(runtimeSession.pointCount)}`,
      });
    }

    if (runtimeSession.segmentCount !== undefined && runtimeSession.segmentCount > 0) {
      metrics.push({
        label: this._t("runtime.segments"),
        value: `${Math.round(runtimeSession.segmentCount)}`,
      });
    }

    if (runtimeSession.headingDeg !== undefined) {
      metrics.push({
        label: this._t("runtime.heading"),
        value: `${Math.round(runtimeSession.headingDeg)}°`,
      });
    }

    if (runtimeSession.positionX !== undefined && runtimeSession.positionY !== undefined) {
      metrics.push({
        label: this._t("runtime.position"),
        value: `${this._formatCoordinate(runtimeSession.positionX)}, ${this._formatCoordinate(runtimeSession.positionY)}`,
      });
    }

    if (runtimeSession.source) {
      metrics.push({
        label: this._t("runtime.source"),
        value: this._humanizeValue(runtimeSession.source),
      });
    }

    if (!metrics.length) {
      return nothing;
    }

    const observedTimeOnly = metrics.length === 1 && runtimeSession.observedTime !== undefined;
    return html`
      <div class="session-panel">
        <div class="session-header">
          <div class="session-title">${this._t(observedTimeOnly ? "runtime.observedTime" : "card.liveSession")}</div>
          ${observedTimeOnly ? nothing : html`<div class="session-badge">${this._t("card.runtimeOverlay")}</div>`}
        </div>
        ${observedTimeOnly ? nothing : html`<div class="session-subtitle">
          ${this._t("runtime.subtitle")}
        </div>`}
        <div class="session-grid">
          ${metrics.map(
            (metric) => html`
              <div class="session-metric">
                <div class="session-metric-label">${metric.label}</div>
                <div class="session-metric-value">${metric.value}</div>
              </div>
            `,
          )}
        </div>
      </div>
    `;
  }

  private _showMoreInfo(entityId?: string) {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId: entityId || this._config?.entity },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _clearActionFeedbackTimer(): void {
    if (this._actionFeedbackTimer !== undefined) {
      window.clearTimeout(this._actionFeedbackTimer);
      this._actionFeedbackTimer = undefined;
    }
  }

  private async _runMowerAction(
    key: string,
    label: string,
    operation: () => Promise<void>,
  ): Promise<void> {
    const entityId = this._config?.entity;
    if (!entityId) {
      return;
    }
    const mutationToken = acquireMowerMutation(entityId, key);
    if (!mutationToken) {
      return;
    }
    const generation = this._actionGeneration;
    this._clearActionFeedbackTimer();
    this._actionFeedback = {
      message: this._t("card.waitingConfirmation", { action: label }),
      error: false,
    };
    try {
      await operation();
      if (generation !== this._actionGeneration) {
        return;
      }
      this._actionFeedback = {
        message: this._t("card.confirmed", { action: label }),
        error: false,
      };
      this._actionFeedbackTimer = window.setTimeout(() => {
        this._actionFeedbackTimer = undefined;
        if (generation === this._actionGeneration) {
          this._actionFeedback = undefined;
        }
      }, 3_000);
    } catch (error) {
      if (generation !== this._actionGeneration) {
        return;
      }
      const detail = actionErrorDetail(error) || this._t("card.actionUnconfirmed");
      this._actionFeedback = {
        message: this._t("card.notConfirmed", { action: label, detail }),
        error: true,
      };
    } finally {
      releaseMowerMutation(entityId, mutationToken);
    }
  }

  private async _callConfiguredService(
    service: string,
    serviceData?: Record<string, unknown>,
  ) {
    const [domain, name] = service.split(".", 2);
    if (!domain || !name) {
      await this._runMowerAction(`service:${service}`, this._t("card.runService", { service }), async () => {
        throw new Error(this._t("card.invalidService", { service }));
      });
      return;
    }

    await this._runMowerAction(
      `service:${service}`,
      this._t("card.runService", { service }),
      () => this.hass.callService(domain, name, serviceData || {}),
    );
  }

  private async _selectOption(entityId: string, event: Event) {
    const target = event.currentTarget as HTMLSelectElement;
    const option = target.value;
    if (!option) {
      return;
    }

    await this._selectOptionValue(entityId, option);
  }

  private async _selectOptionValue(entityId: string, option: string) {
    await this._runMowerAction(
      `select:${entityId}`,
      this._t("action.set", { name: this._entityName(entityId) }),
      () =>
        this.hass.callService("select", "select_option", {
          entity_id: entityId,
          option,
        }),
    );
  }

  private _zoneChoices(entityId: string): ZoneChoice[] {
    const mower = this._config
      ? this.hass.states[this._config.entity]
      : undefined;
    return zoneChoices(mower, this.hass.states[entityId]);
  }

  private _zoneSelectionKeys(
    entityId: string,
    choices: readonly ZoneChoice[],
  ): ZoneSelectionKeys | undefined {
    const mower = this._config
      ? this.hass.states[this._config.entity]
      : undefined;
    const mapEntityId = this._config
      ? resolvedOwnedMowerCompanionEntity(
          this.hass.states,
          this._config.entity,
          this.hass.entities,
          "select",
          "map",
        )
      : undefined;
    return this._config
      ? zoneSelectionKeys(
          this._config.entity,
          entityId,
          mower,
          mapEntityId ? this.hass.states[mapEntityId] : undefined,
          choices,
        )
      : undefined;
  }

  private _selectedZoneIds(
    entityId: string,
    choices = this._zoneChoices(entityId),
  ): number[] {
    const keys = this._zoneSelectionKeys(entityId, choices);
    const reconciledKeys =
      keys && this._zoneSelection
        ? reconciledZoneSelectionKeys(this._zoneSelection.keys, keys)
        : undefined;
    if (reconciledKeys && this._zoneSelection) {
      this._zoneSelection.keys = reconciledKeys;
    }
    const selectedIds = reconciledKeys
      ? this._zoneSelection?.zoneIds
      : undefined;
    const mower = this._config
      ? this.hass.states[this._config.entity]
      : undefined;
    const selectedZoneId = mower
      ? this._entityAttributeInteger(mower, "selected_zone_id")
      : undefined;
    return normalizedZoneSelection(
      choices,
      selectedIds,
      zoneSelectionFallbackId(
        choices,
        selectedZoneId,
        this.hass.states[entityId]?.state,
      ),
    );
  }

  private async _toggleZone(
    entityId: string,
    choice: ZoneChoice,
    event: Event,
  ) {
    const target = event.currentTarget as HTMLInputElement;
    const choices = this._zoneChoices(entityId);
    const current = new Set(this._selectedZoneIds(entityId, choices));
    if (target.checked) {
      current.add(choice.id);
    } else {
      current.delete(choice.id);
    }
    const zoneIds = normalizedZoneSelection(
      choices,
      Array.from(current),
    );
    const keys = this._zoneSelectionKeys(entityId, choices);
    if (!keys) {
      return;
    }
    this._zoneSelection = {
      keys,
      zoneIds,
    };

    const preferenceChoice = zonePreferenceChoice(
      choices,
      zoneIds,
      this.hass.states[entityId]?.state,
      target.checked ? choice.id : undefined,
    );
    if (
      preferenceChoice &&
      this.hass.states[entityId]?.state !== preferenceChoice.label
    ) {
      await this._selectOptionValue(entityId, preferenceChoice.label);
    }
  }

  private _isZoneMowingAction(requireRegistryOwnership = false): boolean {
    if (!this._config) {
      return false;
    }
    const actionEntityId = (
      requireRegistryOwnership
        ? resolvedOwnedMowerCompanionEntity
        : resolvedMowerCompanionEntity
    )(
      this.hass.states,
      this._config.entity,
      this.hass.entities,
      "select",
      "mowing_action",
    );
    const actionState = actionEntityId
      ? this.hass.states[actionEntityId]?.state.trim().toLowerCase()
      : undefined;
    if (actionState) {
      return actionState.includes("zone");
    }
    const mower = this.hass.states[this._config.entity];
    return (
      this._entityAttributeString(mower, "selected_mowing_action") === "zone"
    );
  }

  private _selectedZoneMapIsCurrent(): boolean {
    if (!this._config) {
      return false;
    }
    const mower = this.hass.states[this._config.entity];
    const mapEntityId = resolvedOwnedMowerCompanionEntity(
      this.hass.states,
      this._config.entity,
      this.hass.entities,
      "select",
      "map",
    );
    return selectedMapIsCurrent(
      mower,
      mapEntityId ? this.hass.states[mapEntityId] : undefined,
    );
  }

  private _multiZoneCandidateContext():
    | {
        entityId: string;
        choices: ZoneChoice[];
      }
    | undefined {
    if (!this._config || !this._isZoneMowingAction(true)) {
      return undefined;
    }
    if (
      !supportsDreameMultiZoneMowing(
        this._config.entity,
        this.hass.entities,
        this.hass.services,
      )
    ) {
      return undefined;
    }
    const entityId = resolvedOwnedMowerCompanionEntity(
      this.hass.states,
      this._config.entity,
      this.hass.entities,
      "select",
      "zone",
    );
    if (!entityId || !this._resolvedControlEntities().includes(entityId)) {
      return undefined;
    }
    const choices = this._zoneChoices(entityId);
    if (choices.length < 2) {
      return undefined;
    }
    return {
      entityId,
      choices,
    };
  }

  private _zoneStartContext():
    | {
        entityId: string;
        choices: ZoneChoice[];
        zoneIds: number[];
      }
    | undefined {
    const candidate = this._multiZoneCandidateContext();
    if (
      !candidate ||
      !this._selectedZoneMapIsCurrent() ||
      !this._zoneSelectionKeys(candidate.entityId, candidate.choices)
    ) {
      return undefined;
    }
    return {
      ...candidate,
      zoneIds: this._selectedZoneIds(
        candidate.entityId,
        candidate.choices,
      ),
    };
  }

  private _canStartSelectedTarget(): boolean {
    if (
      this._multiZoneCandidateContext() &&
      !this._selectedZoneMapIsCurrent()
    ) {
      return false;
    }
    const context = this._zoneStartContext();
    return context ? context.zoneIds.length > 0 : true;
  }

  private async _setNumberValue(entityId: string, event: Event) {
    const target = event.currentTarget as HTMLInputElement;
    const value = Number(target.value);
    if (!Number.isFinite(value)) {
      return;
    }
    await this._runMowerAction(
      `number:${entityId}`,
      this._t("action.set", { name: this._entityName(entityId) }),
      () =>
        this.hass.callService("number", "set_value", {
          entity_id: entityId,
          value,
        }),
    );
  }

  private async _setTimeValue(entityId: string, event: Event) {
    const target = event.currentTarget as HTMLInputElement;
    const value = timeServiceValue(target.value);
    if (!value) {
      return;
    }
    await this._runMowerAction(
      `time:${entityId}`,
      this._t("action.set", { name: this._entityName(entityId) }),
      () =>
        this.hass.callService("time", "set_value", {
          entity_id: entityId,
          time: value,
        }),
    );
  }

  private async _toggleSwitch(entityId: string, enabled: boolean) {
    await this._runMowerAction(
      `switch:${entityId}`,
      this._t(enabled ? "action.disable" : "action.enable", {
        name: this._entityName(entityId),
      }),
      () =>
        this.hass.callService("switch", enabled ? "turn_off" : "turn_on", {
          entity_id: entityId,
        }),
    );
  }

  private async _pressButton(entityId: string) {
    await this._runMowerAction(
      `button:${entityId}`,
      this._entityName(entityId),
      () =>
        this.hass.callService("button", "press", {
          entity_id: entityId,
        }),
    );
  }

  private _companionEntityId(domain: string, suffix: string): string | undefined {
    if (!this._config) {
      return undefined;
    }

    const objectId = this._config.entity.split(".", 2)[1];
    if (!objectId) {
      return undefined;
    }

    const entityId = `${domain}.${objectId}_${suffix}`;
    return this.hass.states[entityId] ? entityId : undefined;
  }

  private _companionSummaryFromBinary(
    suffix: string,
    label: string,
  ): string | undefined {
    const entityId = this._companionEntityId("binary_sensor", suffix);
    if (!entityId) {
      return undefined;
    }
    const entity = this.hass.states[entityId];
    if (!entity) {
      return undefined;
    }
    if (entity.state === "on") {
      return label;
    }
    return undefined;
  }

  private _companionState(domain: string, suffix: string): string | undefined {
    const entity = this._companionEntity(domain, suffix);
    if (!entity || this._isUnavailableEntity(entity)) {
      return undefined;
    }
    return this._friendlyState(entity);
  }

  private _companionEntity(domain: string, suffix: string): HassEntity | undefined {
    const entityId = this._companionEntityId(domain, suffix);
    return entityId ? this.hass.states[entityId] : undefined;
  }

  private _connectionFeedback(
    mower: HassEntity,
  ): { message: string; error: boolean } | undefined {
    if (mower.attributes.connection_degraded !== true) {
      return undefined;
    }
    const retryAfter = Number(
      mower.attributes.connection_retry_after_seconds,
    );
    const retryText =
      Number.isFinite(retryAfter) && retryAfter > 0
        ? ` ${this._t("card.retrying", { seconds: retryAfter })}`
        : "";
    return {
      message:
        this._t("card.connectionInterrupted") +
        retryText,
      error: false,
    };
  }

  private _isUnavailableEntity(entity: HassEntity): boolean {
    return ["unknown", "unavailable", ""].includes(String(entity.state).trim().toLowerCase());
  }

  private _companionBinaryStateLabel(
    suffix: string,
    onLabel: string,
    offLabel?: string,
  ): string | undefined {
    const entityId = this._companionEntityId("binary_sensor", suffix);
    if (!entityId) {
      return undefined;
    }
    const entity = this.hass.states[entityId];
    if (!entity || this._isUnavailableEntity(entity)) {
      return undefined;
    }
    if (entity.state === "on") {
      return onLabel;
    }
    if (entity.state === "off" && offLabel) {
      return offLabel;
    }
    return this._friendlyState(entity);
  }

  /** While the mower is idle, the next scheduled start is more useful than the last mission's progress. */
  private _nextRunLabel(mower: HassEntity, helpers: ReturnType<typeof defaultHelperEntities>): string | undefined {
    if (["mowing", "returning", "paused"].includes(mower.state) || !this._config) {
      this._clearNextRunTimer();
      return undefined;
    }
    const calendar = helpers.find((helper) => helper.entityId.startsWith("calendar."));
    const now = new Date();
    const scheduled = nextScheduledRun(
      discoverScheduleControls(this.hass.states, this._config.entity),
      now,
      calendar ? this.hass.states[calendar.entityId]?.attributes.start_time : undefined,
    );
    // The mowing automation's next start counts too, while the automation is on.
    const automation = mowingAutomationStatus(this.hass.states, this._config.entity);
    const automationStart = automation?.enabled && automation.plan?.nextStart ? new Date(automation.plan.nextStart) : undefined;
    const run = automationStart && automationStart > now && (!scheduled || automationStart < scheduled)
      ? automationStart : scheduled;
    this._refreshAt(run);
    return run ? formatNextRun(run, this._locale, new Date(), clockOptions(this.hass.locale?.time_format)) : undefined;
  }

  /** A schedule that passes without starting the mower changes no entity, so re-render at its time. */
  private _refreshAt(run: Date | undefined): void {
    const at = run?.getTime();
    if (at === this._nextRunAt) return;
    this._clearNextRunTimer();
    this._nextRunAt = at;
    if (at === undefined) return;
    this._nextRunTimer = window.setTimeout(() => {
      this._nextRunTimer = undefined;
      this._nextRunAt = undefined;
      this.requestUpdate();
    }, Math.min(Math.max(at - Date.now() + 1000, 1000), 2_147_000_000));
  }

  private _clearNextRunTimer(): void {
    if (this._nextRunTimer !== undefined) window.clearTimeout(this._nextRunTimer);
    this._nextRunTimer = undefined;
    this._nextRunAt = undefined;
  }

  /** Visibility follows the mower state; in-flight commands only disable buttons. */
  private _commandPlan(mower: HassEntity): CommandPlan {
    return commandPlan({
      start: this._canStart(mower.state),
      pause: this._canPause(mower.state),
      stop: this._canStop(mower.state),
      cancel: mowerCanCancelTask(mower),
      dock: this._canDock(mower),
    });
  }

  private _canStart(state: string): boolean {
    return !["mowing", "returning", "unavailable", "unknown"].includes(state);
  }

  private _canPause(state: string): boolean {
    return ["mowing", "returning"].includes(state);
  }

  /** Stop ends the run where the mower is; Paused and mowing are the states it applies to. */
  private _canStop(state: string): boolean {
    return ["mowing", "paused"].includes(state);
  }

  /** Dreame's Cancel task already ends the run, so its mowers don't get a second Stop. */
  private _supportsStop(mower: HassEntity): boolean {
    return mowerAdvertisesFeature(mower, LawnMowerFeature.STOP) && !this._supportsCancelCurrentTask();
  }

  private _canDock(mower: HassEntity): boolean {
    return mowerCanDock(mower, this._showsDedicatedCancelAction());
  }

  private _showsDedicatedCancelAction(): boolean {
    return dedicatedTaskCancellationVisible(
      this._config?.show_default_actions,
      this._supportsCancelCurrentTask(),
    );
  }

  private _supportsCancelCurrentTask(): boolean {
    if (!this._config) {
      return false;
    }
    return supportsDreameTaskCancellation(
      this._config.entity,
      this.hass.entities,
      this.hass.services,
    );
  }

  private _requestCancelCurrentTask(): void {
    this._patrolMenu = undefined;
    if (!this._config || !this._supportsCancelCurrentTask()) {
      return;
    }
    const mower = this.hass.states[this._config.entity];
    if (!mower || !mowerCanCancelTask(mower) || this._mutationInFlight) {
      return;
    }
    this._pendingCustomAction = undefined;
    this._closeAreaMenu(false);
    this._cancelTaskTrigger = this.shadowRoot?.activeElement as
      | HTMLElement
      | undefined;
    this._cancelTaskConfirmationOpen = true;
  }

  private async _restoreActionFocus(trigger?: HTMLElement): Promise<void> {
    await this.updateComplete;
    if (!this.isConnected) return;

    const available = (element?: HTMLElement | null) =>
      Boolean(
        element?.isConnected &&
          !("disabled" in element && (element as HTMLButtonElement).disabled),
      );
    if (trigger && available(trigger)) {
      trigger.focus();
      return;
    }

    const focusable =
      "button:not(:disabled), input:not(:disabled), select:not(:disabled), " +
      'textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])';
    const nearbyFallback = trigger?.parentElement?.querySelector<HTMLElement>(
      focusable,
    );
    const fallback = available(nearbyFallback)
      ? nearbyFallback
      : this.shadowRoot?.querySelector<HTMLElement>(focusable);
    if (fallback && available(fallback)) {
      fallback.focus();
      return;
    }

    if (!this.hasAttribute("tabindex")) this.tabIndex = -1;
    this.focus();
  }

  private _closeCancelTaskConfirmation(
    restoreFocus = true,
  ): HTMLElement | undefined {
    this._cancelTaskConfirmationOpen = false;
    const trigger = this._cancelTaskTrigger;
    this._cancelTaskTrigger = undefined;
    if (restoreFocus) void this._restoreActionFocus(trigger);
    return trigger;
  }

  private async _confirmCancelCurrentTask(): Promise<void> {
    const mower = this._config
      ? this.hass.states[this._config.entity]
      : undefined;
    if (this._mutationInFlight) {
      return;
    }
    if (
      !taskCancellationStillAvailable(
        mower,
        this._supportsCancelCurrentTask(),
      )
    ) {
      this._closeCancelTaskConfirmation();
      return;
    }
    const trigger = this._closeCancelTaskConfirmation(false);
    try {
      await this._cancelCurrentTask();
    } finally {
      await this._restoreActionFocus(trigger);
    }
  }

  private _dockActionLabel(mower: HassEntity): string {
    return mower.state.trim().toLowerCase() === "docked" &&
      mowerSessionActive(mower) &&
      !this._showsDedicatedCancelAction()
      ? this._t("action.cancelTask")
      : this._taskPreservingDockAction()
        ? this._t("action.dockEndTask")
        : this._t("action.dock");
  }

  private _standardTargetAvailable(mower: HassEntity): boolean {
    // The fallback cannot display or validate integration-specific targets.
    const selectorId = resolvedMowerCompanionEntity(
      this.hass.states, mower.entity_id, this.hass.entities, "select", "mowing_action",
    );
    return standardStartAllowed(mower, selectorId ? this.hass.states[selectorId] : undefined)
      && !this._multiZoneCandidateContext() && this._canStartSelectedTarget();
  }

  /** Mowers with a choice of areas get the Start menu; others start right away. */
  private _requestStart(action?: LawnMowerActionConfig): void | Promise<void> {
    this._patrolMenu = undefined;
    if (this._areaMenuContext) {
      this._closeAreaMenu();
      return;
    }
    const config = this._config;
    if (!config) return;
    const mower = this.hass.states[config.entity];
    if (!mower || this._mutationInFlight || !this._canStart(mower.state) ||
        !mowerSupportsFeature(mower, LawnMowerFeature.START_MOWING) ||
        !(needsStandardMowerView(mower) ? this._standardTargetAvailable(mower) : this._canStartSelectedTarget())) return;
    if (config.layout === "tile") return this._startMowing();
    const control = this._areaStartControl();
    if (!control) return this._startMowing();
    this._pendingCustomAction = undefined;
    this._customActionTrigger = undefined;
    this._cancelTaskConfirmationOpen = false;
    this._cancelTaskTrigger = undefined;
    this._areaMenuTrigger = this.shadowRoot?.activeElement as
      | HTMLElement
      | undefined;
    while (this._areaMenuTrigger?.shadowRoot?.activeElement) {
      this._areaMenuTrigger = this._areaMenuTrigger.shadowRoot.activeElement as HTMLElement;
    }
    this._areaMenuContext = {
      mowerEntityId: config.entity,
      selectEntityId: control.selectEntityId,
      startEntityId: control.startEntityId,
      action,
    };
  }

  /** True while the area menu is on screen, so Start can read as its Cancel. */
  private _areaMenuShown(mower: HassEntity): boolean {
    return Boolean(
      this._areaMenuContext &&
      this._canStart(mower.state) &&
      mowerSupportsFeature(mower, LawnMowerFeature.START_MOWING) &&
      (needsStandardMowerView(mower) ? this._standardTargetAvailable(mower) : this._canStartSelectedTarget()) &&
      areaStartContextMatches(this._areaMenuContext, this._config, this.hass.states, this._areaStartControl())
    );
  }

  private _areaStartControl(): AreaStartControl | undefined {
    if (!this._config || this._multiZoneCandidateContext()) {
      return undefined;
    }
    return discoverAreaStartControl(this.hass.states, this._config.entity, this.hass.entities);
  }

  private _closeAreaMenu(restoreFocus = true): HTMLElement | undefined {
    this._areaMenuContext = undefined;
    const trigger = this._areaMenuTrigger;
    this._areaMenuTrigger = undefined;
    if (restoreFocus) void this._restoreActionFocus(trigger);
    return trigger;
  }

  private _renderAreaStartMenu() {
    if (!this._areaMenuContext || !this._config) {
      return undefined;
    }
    const control = this._areaStartControl();
    const mower = this.hass.states[this._config.entity];
    if (!control || !mower || !this._areaMenuShown(mower)) {
      return undefined;
    }
    return html`<lawn-mower-area-start-menu
      .areas=${control.areas}
      .locale=${this._locale}
      .disabled=${Boolean(this._mutationInFlight)}
      .onCancel=${() => this._closeAreaMenu()}
      .onStartAll=${() => this._startFromAreaMenu(() => this._startMowing())}
      .onStartArea=${(area: string) =>
        this._startFromAreaMenu(() => this._startArea(control, area), area)}
    ></lawn-mower-area-start-menu>`;
  }

  private async _startFromAreaMenu(start: () => Promise<void>, area?: string): Promise<void> {
    if (this._mutationInFlight) {
      return;
    }
    const mower = this._config ? this.hass.states[this._config.entity] : undefined;
    const control = this._areaStartControl();
    if (!mower || !this._areaMenuShown(mower) || (area !== undefined && !control?.areas.includes(area))) {
      this._closeAreaMenu();
      return;
    }
    const trigger = this._closeAreaMenu(false);
    try {
      await start();
    } finally {
      await this._restoreActionFocus(trigger);
    }
  }

  /** Picks the area on the integration's selector, then presses its start button. */
  private async _startArea(control: AreaStartControl, area: string) {
    await this._runMowerAction(
      "start",
      this._t("area.startArea", { area }),
      async () => {
        await this.hass.callService("select", "select_option", {
          entity_id: control.selectEntityId,
          option: area,
        });
        await this.hass.callService("button", "press", {
          entity_id: control.startEntityId,
        });
      },
    );
  }

  private async _startMowing() {
    if (
      this._multiZoneCandidateContext() &&
      !this._selectedZoneMapIsCurrent()
    ) {
      return;
    }
    await this._runMowerAction("start", this._t("action.startMowing"), async () => {
      const zoneContext = this._zoneStartContext();
      if (zoneContext && this._config) {
        const serviceData = zoneMowingServiceData(
          this._config.entity,
          zoneContext.zoneIds,
        );
        if (!serviceData) {
          throw new Error(this._t("card.zonesChanged"));
        }
        await this.hass.callService(
          "dreame_lawn_mower",
          "start_zone_mowing",
          serviceData,
        );
        return;
      }
      await this.hass.callService("lawn_mower", "start_mowing", {
        entity_id: this._config?.entity,
      });
    });
  }

  private async _pauseMowing() {
    await this._runMowerAction("pause", this._t("action.pauseMowing"), () =>
      this.hass.callService("lawn_mower", "pause", {
        entity_id: this._config?.entity,
      }),
    );
  }

  private async _cancelCurrentTask() {
    await this._runMowerAction(
      "cancel-current-task",
      this._t("action.cancelTask"),
      () =>
        this.hass.callService(
          DREAME_LAWN_MOWER_SERVICE_DOMAIN,
          "cancel_current_task",
          {
            entity_id: this._config?.entity,
          },
        ),
    );
  }

  private _taskPreservingDockAction(): DisplayAction | undefined {
    const mowerId = this._config?.entity;
    if (!mowerId) return undefined;
    const button = taskPreservingDockButton(this.hass.states, mowerId, this.hass.entities);
    if (!button) return undefined;
    return {
      label: this._t("action.dockKeepTask"),
      icon: "mdi:home-battery",
      disabled: Boolean(this._mutationInFlight),
      handler: () => {
        if (this._config?.entity === mowerId &&
            taskPreservingDockButton(this.hass.states, mowerId, this.hass.entities) === button) {
          return this._pressButton(button);
        }
      },
    };
  }

  private _patrolActions(mower: HassEntity): DisplayAction[] {
    if (!this._config || !(this._config.show_patrol_actions ?? true)) {
      return [];
    }
    const patrols: Array<[DreamePatrolKind, string, string]> = [
      ["point", this._t("action.pointPatrol"), "mdi:map-marker-path"],
      ["edge", this._t("action.edgePatrol"), "mdi:vector-polyline"],
    ];
    return patrols
      .filter(([kind]) => supportsDreamePatrol(
        kind, this._config!.entity, this.hass.entities, this.hass.services,
      ))
      .map(([kind, label, icon]) => ({
        label,
        icon,
        disabled: Boolean(this._mutationInFlight) || !mowerCanPatrol(mower),
        expanded: this._patrolMenu?.kind === kind,
        handler: () => this._requestPatrol(kind, label),
      }));
  }

  /** Zones of the mower's own zone selector, with their integration ids. */
  private _patrolZones(): ZoneChoice[] {
    if (!this._config) return [];
    const entityId = resolvedOwnedMowerCompanionEntity(
      this.hass.states, this._config.entity, this.hass.entities, "select", "zone",
    );
    return entityId ? this._zoneChoices(entityId) : [];
  }

  private _requestPatrol(kind: DreamePatrolKind, label: string): void {
    if (this._patrolMenu?.kind === kind) {
      this._patrolMenu = undefined;
      return;
    }
    this._closeAreaMenu(false);
    this._cancelTaskConfirmationOpen = false;
    this._cancelTaskTrigger = undefined;
    this._pendingCustomAction = undefined;
    this._customActionTrigger = undefined;
    if (this._patrolZones().length < 2) {
      void this._startPatrol(kind, label);
      return;
    }
    const keys = this._patrolKeys();
    if (keys) this._patrolMenu = { kind, keys };
  }

  private _patrolKeys(): ZoneSelectionKeys | undefined {
    if (!this._config) return undefined;
    const entityId = resolvedOwnedMowerCompanionEntity(
      this.hass.states, this._config.entity, this.hass.entities, "select", "zone",
    );
    return entityId ? this._zoneSelectionKeys(entityId, this._zoneChoices(entityId)) : undefined;
  }

  private _patrolMenuCurrent(menu: NonNullable<typeof this._patrolMenu>): boolean {
    const keys = this._patrolKeys();
    const mower = this._config ? this.hass.states[this._config.entity] : undefined;
    return this._patrolMenu === menu && Boolean(keys && reconciledZoneSelectionKeys(menu.keys, keys) &&
      mower && mowerCanPatrol(mower) && supportsDreamePatrol(
        menu.kind, this._config!.entity, this.hass.entities, this.hass.services,
      ));
  }

  private _renderPatrolMenu() {
    const menu = this._patrolMenu;
    const kind = menu?.kind;
    const mower = this._config ? this.hass.states[this._config.entity] : undefined;
    const zones = this._patrolZones();
    if (!menu || !kind || !this._patrolMenuCurrent(menu) || !mower || zones.length < 2) {
      return undefined;
    }
    const label = this._t(kind === "point" ? "action.pointPatrol" : "action.edgePatrol");
    const close = () => { this._patrolMenu = undefined; };
    return html`<lawn-mower-area-start-menu
      .areas=${zones.map((zone) => zone.label)}
      .locale=${this._locale}
      .disabled=${Boolean(this._mutationInFlight)}
      .heading=${label}
      .icon=${kind === "point" ? "mdi:map-marker-path" : "mdi:vector-polyline"}
      .allLabel=${this._t("action.patrolAllZones")}
      .areaLabel=${(area: string) => this._t("action.patrolZone", { area })}
      .selectedLabel=${this._t("action.patrolSelectedZone")}
      .onCancel=${close}
      .onStartAll=${() => {
        if (!this._patrolMenuCurrent(menu)) return;
        close(); void this._startPatrol(kind, label);
      }}
      .onStartArea=${(area: string) => {
        if (!this._patrolMenuCurrent(menu)) return;
        close();
        const zone = zones.find((choice) => choice.label === area);
        if (zone) void this._startPatrol(kind, `${label} · ${area}`, zone.id);
      }}
    ></lawn-mower-area-start-menu>`;
  }

  private async _startPatrol(kind: DreamePatrolKind, label: string, zoneId?: number) {
    const entityId = this._config?.entity;
    if (!entityId) return;
    const mower = this.hass.states[entityId];
    if (!mower || !mowerCanPatrol(mower) || !supportsDreamePatrol(
      kind, entityId, this.hass.entities, this.hass.services,
    ) || (zoneId !== undefined && !this._patrolZones().some((zone) => zone.id === zoneId))) return;
    await this._runMowerAction(`${kind}-patrol`, label, () =>
      this.hass.callService(
        DREAME_LAWN_MOWER_SERVICE_DOMAIN,
        `start_${kind}_patrol`,
        patrolServiceData(kind, entityId, zoneId),
      ),
    );
  }

  private async _stopMowing() {
    await this._runMowerAction("stop", this._t("action.stop"), () =>
      this.hass.callService("lawn_mower", "stop", {
        entity_id: this._config?.entity,
      }),
    );
  }

  private async _dockMower() {
    const mower = this._config ? this.hass.states[this._config.entity] : undefined;
    const actionLabel = mower &&
      mower.state.trim().toLowerCase() === "docked" &&
      mowerSessionActive(mower) &&
      !this._showsDedicatedCancelAction()
      ? this._t("action.cancelTask")
      : this._t("action.returnToDock");
    await this._runMowerAction("dock", actionLabel, () =>
      this.hass.callService("lawn_mower", "dock", {
        entity_id: this._config?.entity,
      }),
    );
  }
}

const cardPickerTranslator = createTranslator(
  resolveLocale(
    "auto",
    typeof document === "undefined" ? undefined : document.documentElement.lang,
    typeof navigator === "undefined" ? undefined : navigator.language,
  ),
);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "lawn-mower-card",
  name: cardPickerTranslator("cardPicker.name"),
  description: cardPickerTranslator("cardPicker.description"),
});
