import "./customization-editor";
import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";

import {
  getStubConfig,
  type ConfigChangedDetail,
  type HomeAssistant,
  type LawnMowerCardConfig,
} from "./card-config";
import {
  resolvedMowerCompanionEntity,
  resolvedMowerInteractiveMapEntity,
  resolvedMowerLiveVideoEntity,
  featureCapabilityState,
} from "./card-logic";
import {
  normalizeHeroImagePosition,
  type HeroImagePosition,
} from "./hero-image";
import { lawnMowerCardEditorStyles } from "./lawn-mower-card-editor-styles";
import {
  createTranslator,
  LOCALE_OPTIONS,
  resolveLocale,
  type LocalePreference,
  type SupportedLocale,
} from "./localization";
import {
  normalizeMapFit,
  normalizeMapPosition,
  type MapFit,
  type MapPosition,
} from "./map-presentation";
import { pointCloudPathFromEntity } from "./point-cloud-logic";
import { normalizeMapBackground, type MapBackground } from "./mowing-map-logic";

@customElement("lawn-mower-card-editor")
export class LawnMowerCardEditor extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private _config?: LawnMowerCardConfig;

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

  public static styles = lawnMowerCardEditorStyles;

  public setConfig(config: LawnMowerCardConfig): void {
    this._config = config;
  }

  protected render() {
    const config = this._config || getStubConfig();

    return html`
      <div class="editor" lang=${this._locale}>
        <div class="hint">
          ${this._t("editor.intro")}
        </div>
        ${this._localeField(config.locale || "auto")}
        ${this._field(
          this._t("editor.mowerEntity"),
          config.entity,
          "entity",
          "lawn_mower.my_mower",
          this._t("editor.mowerEntityHint"),
          ["lawn_mower"],
        )}
        ${this._field(
          this._t("editor.title"),
          config.name,
          "name",
          this._t("editor.titlePlaceholder"),
          this._t("editor.titleHint"),
        )}
        ${this._layoutField(config.layout || "default")}
        ${config.layout === "hero" ? this._heroAppearanceSection(config) : nothing}
        ${this._field(
          this._t("editor.mapCamera"),
          config.map_entity,
          "map_entity",
          "camera.my_mower_live_path_map",
          this._t("editor.mapCameraHint"),
          ["camera"],
        )}
        ${this._field(
          this._t("editor.videoCamera"),
          config.camera_entity,
          "camera_entity",
          "camera.my_mower_live_video",
          featureCapabilityState(this.hass?.states[config.entity], "camera_hardware") === "unsupported"
            ? this._t("editor.noCamera") : this._t("editor.videoCameraHint"),
          ["camera"],
        )}
        ${this._field(
          this._t("conditions.sensor"),
          config.notification_entity,
          "notification_entity",
          "sensor.my_mower_last_mower_notification",
          "",
          ["sensor"],
        )}
        ${this._toggle(
          this._t("alerts.show"),
          config.show_alerts ?? true,
          "show_alerts",
        )}
        ${this._toggle(
          this._t("conditions.show"),
          config.show_recent_conditions ?? true,
          "show_recent_conditions",
        )}
        ${this._field(
          this._t("editor.scheduleCalendar"),
          config.schedule_calendar_entity,
          "schedule_calendar_entity",
          "calendar.my_mower_schedule",
          this._t("editor.scheduleCalendarHint"),
          ["calendar"],
        )}
        ${this._field(
          this._t("editor.weatherEntity"),
          config.weather_entity,
          "weather_entity",
          "weather.home",
          this._t("editor.weatherEntityHint"),
          ["weather"],
        )}
        ${this._toggle(
          this._t("editor.showMap"),
          config.show_map ?? Boolean(config.map_entity),
          "show_map",
        )}
        ${this._mapFitField(normalizeMapFit(config.map_fit))}
        ${this._mapPositionField(normalizeMapPosition(config.map_position))}
        ${this._mapBackgroundField(normalizeMapBackground(config.map_background))}
        ${this._field(this._t("editor.mapTrailColor"), config.map_trail_color,
          "map_trail_color", "#197f98", this._t("editor.mapColorHint"))}
        ${this._field(this._t("editor.mapZoneLabelColor"), config.map_zone_label_color,
          "map_zone_label_color", "#ffffff", this._t("editor.mapColorHint"))}
        ${this._field(
          this._t("editor.mapTileUrl"),
          config.map_tile_url,
          "map_tile_url",
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          this._t("editor.mapTileUrlHint"),
        )}
        ${this._field(
          this._t("editor.satelliteTileUrl"),
          config.satellite_tile_url,
          "satellite_tile_url",
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          this._t("editor.satelliteTileUrlHint"),
        )}
        <label>
          <span>${this._t("editor.worldBackgroundDim")}</span>
          <input type="number" min="0" max="100" step="5" inputmode="numeric" placeholder="45"
            .value=${config.world_background_dim === undefined ? "" : String(config.world_background_dim)}
            @input=${(event: Event) => this._numberChanged("world_background_dim",
              (event.currentTarget as HTMLInputElement).value)} />
          <span class="hint">${this._t("editor.worldBackgroundDimHint")}</span>
        </label>
        ${this._mowerMarkerFields(config)}
        ${this._toggle(
          this._t("editor.showPointCloud"),
          config.show_point_cloud ??
            Boolean(
              pointCloudPathFromEntity(
                config.map_entity
                  ? this.hass?.states[config.map_entity]
                  : undefined,
              ),
            ),
          "show_point_cloud",
        )}
        ${this._field(
          this._t("editor.statusEntity"),
          config.status_entity,
          "status_entity",
          "sensor.my_mower_state_name",
          this._t("editor.statusEntityHint"),
          ["sensor", "binary_sensor", "calendar", "camera", "lawn_mower"],
        )}
        ${this._field(
          this._t("editor.batteryEntity"),
          config.battery_entity,
          "battery_entity",
          "sensor.my_mower_battery",
          this._t("editor.batteryEntityHint"),
          ["sensor", "number", "input_number", "binary_sensor"],
        )}
        ${this._field(
          this._t("editor.progressEntity"),
          config.progress_entity,
          "progress_entity",
          "sensor.my_mower_progress",
          this._t("editor.progressEntityHint"),
          ["sensor", "binary_sensor", "calendar", "camera", "lawn_mower"],
        )}
        ${this._field(
          this._t("editor.coverageEntity"),
          config.coverage_entity,
          "coverage_entity",
          "sensor.my_mower_current_cleaned_area",
          this._t("editor.coverageEntityHint"),
          ["sensor", "number", "input_number"],
        )}
        ${this._field(
          this._t("editor.totalCoverageEntity"),
          config.coverage_total_entity,
          "coverage_total_entity",
          "sensor.my_mower_runtime_total_area",
          this._t("editor.totalCoverageEntityHint"),
          ["sensor", "number", "input_number"],
        )}
        ${this._toggle(
          this._t("editor.showDefaultActions"),
          config.show_default_actions ?? true,
          "show_default_actions",
        )}
        ${this._toggle(
          this._t("editor.showHelperActions"),
          config.show_helper_actions ?? true,
          "show_helper_actions",
        )}
        ${this._toggle(
          this._t("editor.showPatrolActions"),
          config.show_patrol_actions ?? true,
          "show_patrol_actions",
        )}
        ${this._toggle(
          this._t("editor.showPhotos"),
          config.show_photos ?? true,
          "show_photos",
        )}
        ${this._toggle(
          this._t("editor.showAdvanced"),
          config.show_advanced_details ?? false,
          "show_advanced_details",
        )}
        <lawn-mower-customization-editor .config=${config} .hass=${this.hass} .locale=${this._locale}
          .onChange=${(next: LawnMowerCardConfig) => this._emitConfigChanged(next)}></lawn-mower-customization-editor>
      </div>
    `;
  }

  private _localeField(value: LocalePreference) {
    return html`
      <label>
        <span>${this._t("editor.language")}</span>
        <select data-key="locale" @change=${this._valueChanged}>
          ${LOCALE_OPTIONS.map(
            (option) => html`<option value=${option.value} ?selected=${option.value === value}>${
              option.value === "auto" ? this._t("common.automatic") : option.label
            }</option>`,
          )}
        </select>
        <span class="hint">${this._t("editor.languageHint")}</span>
      </label>
    `;
  }

  private _layoutField(value: "default" | "compact" | "wide" | "hero" | "map" | "tile") {
    return html`
      <label>
        <span>${this._t("editor.layout")}</span>
        <select .value=${value} @change=${this._layoutChanged}>
          <option value="default">${this._t("editor.layoutDefault")}</option>
          <option value="compact">${this._t("editor.layoutCompact")}</option>
          <option value="wide">${this._t("editor.layoutWide")}</option>
          <option value="hero">${this._t("editor.layoutHero")}</option>
          <option value="map">${this._t("editor.layoutMap")}</option>
          <option value="tile">${this._t("editor.layoutTile")}</option>
        </select>
        <span class="hint">${this._t("editor.layoutHint")}</span>
      </label>
    `;
  }

  private _heroAppearanceSection(config: LawnMowerCardConfig) {
    return html`
      <div class="section">
        <div class="section-title">
          <strong>${this._t("editor.heroAppearance")}</strong>
          <span class="hint">${this._t("editor.heroAppearanceHint")}</span>
        </div>
        <label>
          <span>${this._t("editor.heroComposition")}</span>
          <select data-key="hero_layout" .value=${config.hero_layout === "dashboard" ? "dashboard" : "cinematic"} @change=${this._valueChanged}>
            <option value="cinematic">${this._t("editor.heroCinematic")}</option>
            <option value="dashboard">${this._t("editor.heroDashboard")}</option>
          </select>
        </label>
        <label>
          <span>${this._t("editor.heroDefaultTab")}</span>
          <select data-key="hero_default_tab" .value=${config.hero_default_tab || ""} @change=${this._valueChanged}>
            <option value="">${this._t("common.automatic")}</option>
            <option value="overview">${this._t("hero.overview")}</option>
            <option value="map">${this._t("hero.map")}</option>
          </select>
        </label>
        ${config.hero_layout === "dashboard" ? html`
          <div class="dashboard-panel-options" role="group" aria-label=${this._t("editor.dashboardPanels")}>
            <strong>${this._t("editor.dashboardPanels")}</strong>
            ${(["camera", "mission"] as const).map(panel => html`<label class="toggle">
              <span>${this._t(panel === "camera" ? "hero.camera" : "hero.mission")}</span>
              <input type="checkbox" .checked=${config.dashboard_panels?.includes(panel) !== false}
                @change=${(event: Event) => this._dashboardPanelChanged(panel, (event.currentTarget as HTMLInputElement).checked)} />
            </label>`)}
          </div>` : nothing}
        ${this._toggle(this._t("editor.estimate"), config.show_mowing_estimate ?? true, "show_mowing_estimate")}
        ${config.hero_layout !== "dashboard" ? html`
          ${this._toggle(
            this._t("editor.showHeroLabel"),
            config.show_hero_label ?? true,
            "show_hero_label",
          )}
          ${config.show_hero_label !== false ? this._field(
            this._t("editor.heroLabel"),
            config.hero_label,
            "hero_label",
            this._t("hero.gardenMower"),
            this._t("editor.heroLabelHint"),
          ) : nothing}
        ` : nothing}
        ${this._field(
          this._t("editor.backgroundImage"),
          config.hero_image,
          "hero_image",
          "/local/mower/my-mower.jpg",
          this._t("editor.backgroundImageHint"),
        )}
        ${this._heroImagePositionField(
          normalizeHeroImagePosition(config.hero_image_position),
        )}
      </div>
    `;
  }

  private _mapBackgroundField(value: MapBackground) {
    return html`
      <label>
        <span>${this._t("editor.mapBackground")}</span>
        <select data-key="map_background" .value=${value} @change=${this._valueChanged}>
          <option value="standard">${this._t("editor.mapBackgroundStandard")}</option>
          <option value="real_scene">${this._t("editor.mapBackgroundRealScene")}</option>
          <option value="map">${this._t("editor.mapBackgroundMap")}</option>
          <option value="satellite">${this._t("editor.mapBackgroundSatellite")}</option>
        </select>
        <span class="hint">${this._t("editor.mapBackgroundHint")}</span>
      </label>
    `;
  }

  private _mowerMarkerFields(config: LawnMowerCardConfig) {
    const fixed = config.mower_marker === "fixed";
    const size = (key: "mower_length" | "mower_width", label: string, placeholder: string) => html`
      <label>
        <span>${label}</span>
        <input type="number" min="10" max="300" step="0.1" inputmode="decimal" placeholder=${placeholder}
          .value=${config[key] === undefined ? "" : String(config[key])}
          @input=${(event: Event) => this._numberChanged(key, (event.currentTarget as HTMLInputElement).value)} />
      </label>`;
    return html`
      <label>
        <span>${this._t("editor.mowerMarker")}</span>
        <select data-key="mower_marker" .value=${fixed ? "fixed" : "real_size"} @change=${this._valueChanged}>
          <option value="real_size">${this._t("editor.mowerMarkerRealSize")}</option>
          <option value="fixed">${this._t("editor.mowerMarkerFixed")}</option>
        </select>
        <span class="hint">${this._t("editor.mowerMarkerHint")}</span>
      </label>
      <label>
        <span>${this._t("editor.mowerMarkerImage")}</span>
        <input type="text" data-key="mower_marker_image" placeholder="/local/mower/marker.png" spellcheck="false"
          .value=${config.mower_marker_image ?? ""} @change=${this._valueChanged} />
        <span class="hint">${this._t("editor.mowerMarkerImageHint")}</span>
      </label>
      ${fixed ? nothing : html`
        ${size("mower_length", this._t("editor.mowerLength"), "65.9")}
        ${size("mower_width", this._t("editor.mowerWidth"), "43.9")}`}
    `;
  }

  private _numberChanged(key: "mower_length" | "mower_width" | "world_background_dim", raw: string) {
    const next: LawnMowerCardConfig = { ...(this._config || getStubConfig()) };
    const value = Number(raw.trim().replace(",", "."));
    if (raw.trim() && Number.isFinite(value)) next[key] = value;
    else delete next[key];
    this._emitConfigChanged(next);
  }

  private _mapFitField(value: MapFit) {
    return html`
      <label>
        <span>${this._t("editor.mapFit")}</span>
        <select data-key="map_fit" .value=${value} @change=${this._valueChanged}>
          <option value="contain">${this._t("editor.mapFitContain")}</option>
          <option value="cover">${this._t("editor.mapFitCover")}</option>
        </select>
        <span class="hint">
          ${this._t("editor.mapFitHint")}
        </span>
      </label>
    `;
  }

  private _mapPositionField(value: MapPosition) {
    return html`
      <label>
        <span>${this._t("editor.mapFocus")}</span>
        <select data-key="map_position" .value=${value} @change=${this._valueChanged}>
          <option value="center">${this._t("common.center")}</option>
          <option value="top">${this._t("common.top")}</option>
          <option value="bottom">${this._t("common.bottom")}</option>
          <option value="left">${this._t("common.left")}</option>
          <option value="right">${this._t("common.right")}</option>
          <option value="top-left">${this._t("common.topLeft")}</option>
          <option value="top-right">${this._t("common.topRight")}</option>
          <option value="bottom-left">${this._t("common.bottomLeft")}</option>
          <option value="bottom-right">${this._t("common.bottomRight")}</option>
        </select>
        <span class="hint">${this._t("editor.mapFocusHint")}</span>
      </label>
    `;
  }

  private _heroImagePositionField(value: HeroImagePosition) {
    return html`
      <label>
        <span>${this._t("editor.imageFocus")}</span>
        <select
          data-key="hero_image_position"
          .value=${value}
          @change=${this._valueChanged}
        >
          <option value="center">${this._t("common.center")}</option>
          <option value="left">${this._t("common.left")}</option>
          <option value="right">${this._t("common.right")}</option>
          <option value="top">${this._t("common.top")}</option>
          <option value="bottom">${this._t("common.bottom")}</option>
        </select>
        <span class="hint">${this._t("editor.imageFocusHint")}</span>
      </label>
    `;
  }

  private _field(
    label: string,
    value: string | undefined,
    key: keyof LawnMowerCardConfig,
    placeholder: string,
    hint: string,
    domains?: string[],
  ) {
    const datalistId = domains?.length ? `lawn-mower-card-editor-${String(key)}-entities` : undefined;
    return html`
      <label>
        <span>${label}</span>
        <input
          .value=${value || ""}
          data-key=${String(key)}
          placeholder=${placeholder}
          list=${datalistId || nothing}
          @input=${this._valueChanged}
        />
        <span class="hint">${hint}</span>
        ${datalistId ? this._entityDatalist(datalistId, domains) : nothing}
      </label>
    `;
  }

  private _toggle(
    label: string,
    value: boolean,
    key:
      | "show_map"
      | "show_point_cloud"
      | "show_hero_label"
      | "show_mowing_estimate"
      | "show_default_actions"
      | "show_helper_actions"
      | "show_patrol_actions"
      | "show_photos"
      | "show_advanced_details"
      | "show_recent_conditions"
      | "show_alerts",
  ) {
    return html`
      <label class="toggle">
        <span>${label}</span>
        <input
          type="checkbox"
          .checked=${value}
          data-key=${key}
          @change=${this._toggleChanged}
        />
      </label>
    `;
  }

  private _entityDatalist(id: string, domains?: string[]) {
    const entityIds = this._entityIds(domains);
    if (!entityIds.length) {
      return nothing;
    }
    return html`
      <datalist id=${id}>
        ${entityIds.map((entityId) => html`<option value=${entityId}></option>`)}
      </datalist>
    `;
  }

  private _entityIds(domains?: string[]): string[] {
    if (!this.hass?.states) {
      return [];
    }

    const allowed = domains?.length ? new Set(domains) : undefined;
    return Object.keys(this.hass.states)
      .filter((entityId) => {
        if (!allowed) {
          return true;
        }
        const [domain] = entityId.split(".");
        return allowed.has(domain);
      })
      .sort((left, right) => left.localeCompare(right));
  }

  private _valueChanged(event: Event) {
    const target = event.currentTarget as HTMLInputElement | HTMLSelectElement;
    const key = target.dataset.key as keyof LawnMowerCardConfig | undefined;
    if (!key) {
      return;
    }

    const previous = this._config || getStubConfig();
    const next: LawnMowerCardConfig = {
      ...previous,
    };

    const value = target.value.trim();
    if (value) {
      next[key] = value as never;
    } else {
      delete next[key];
    }

    if (!next.entity) {
      next.entity = getStubConfig().entity;
    }

    if (key === "entity" && value && value !== previous.entity) {
      this._applyEntityAutofill(next, previous);
    }

    this._emitConfigChanged(next);
  }

  private _applyEntityAutofill(
    next: LawnMowerCardConfig,
    previous: LawnMowerCardConfig,
  ) {
    const previousDetected = this._autoDetectedCompanions(
      previous.entity,
      true,
    );
    const nextDetected = this._autoDetectedCompanions(next.entity);

    this._replaceAutoEntityField("map_entity", next, previousDetected, nextDetected);
    this._replaceAutoEntityField("camera_entity", next, previousDetected, nextDetected);
    this._replaceAutoEntityField("status_entity", next, previousDetected, nextDetected);
    this._replaceAutoEntityField("battery_entity", next, previousDetected, nextDetected);
    this._replaceAutoEntityField("progress_entity", next, previousDetected, nextDetected);
    this._replaceAutoEntityField("coverage_entity", next, previousDetected, nextDetected);
    this._replaceAutoEntityField("coverage_total_entity", next, previousDetected, nextDetected);

    const previousAutoShowMap = Boolean(previousDetected.map_entity);
    if (next.show_map === undefined || next.show_map === previousAutoShowMap) {
      if (nextDetected.map_entity) {
        next.show_map = true;
      } else {
        delete next.show_map;
      }
    }
  }

  private _replaceAutoEntityField(
    key:
      | "map_entity"
      | "camera_entity"
      | "status_entity"
      | "battery_entity"
      | "progress_entity"
      | "coverage_entity"
      | "coverage_total_entity",
    next: LawnMowerCardConfig,
    previousDetected: Partial<LawnMowerCardConfig>,
    nextDetected: Partial<LawnMowerCardConfig>,
  ) {
    const current = next[key];
    const previousValue = previousDetected[key] as string | undefined;
    const nextValue = nextDetected[key] as string | undefined;

    if (!current || (previousValue !== undefined && current === previousValue)) {
      if (nextValue) {
        next[key] = nextValue as never;
      } else {
        delete next[key];
      }
    }
  }

  private _autoDetectedCompanions(
    entityId?: string,
    recognizePriorCamera = false,
  ): Partial<LawnMowerCardConfig> {
    if (!entityId || !this.hass?.states) {
      return {};
    }

    const objectId = entityId.split(".", 2)[1];
    if (!objectId) {
      return {};
    }

    const companion = (
      domain: string,
      ...roles: readonly string[]
    ): string | undefined =>
      resolvedMowerCompanionEntity(
        this.hass.states,
        entityId,
        this.hass.entities,
        domain,
        ...roles,
      );

    const first = (...values: Array<string | undefined>): string | undefined =>
      values.find((value) => Boolean(value));

    const mapEntity = first(
      resolvedMowerInteractiveMapEntity(this.hass.states, entityId, this.hass.entities),
      companion("camera", "live_path_map"),
      companion("camera", "map"),
      companion("camera", "all_maps"),
      companion("camera", "map_data"),
    );
    const cameraEntity = resolvedMowerLiveVideoEntity(
      this.hass.states,
      entityId,
      this.hass.entities,
      { includeIneligible: recognizePriorCamera },
    );

    return {
      map_entity: mapEntity,
      camera_entity: cameraEntity,
      status_entity: first(
        companion("sensor", "state_name"),
        companion("sensor", "activity"),
        companion("sensor", "error"),
      ),
      battery_entity: companion("sensor", "battery"),
      progress_entity: first(
        companion("sensor", "runtime_mission_progress"),
        companion("sensor", "mowing_progress"),
      ),
      coverage_entity: first(
        companion("sensor", "runtime_current_area"),
        companion("sensor", "current_cleaned_area"),
      ),
      coverage_total_entity: companion("sensor", "runtime_total_area"),
    };
  }

  private _toggleChanged(event: Event) {
    const target = event.currentTarget as HTMLInputElement;
    const key = target.dataset.key as
      | "show_map"
      | "show_point_cloud"
      | "show_hero_label"
      | "show_mowing_estimate"
      | "show_default_actions"
      | "show_helper_actions"
      | "show_patrol_actions"
      | "show_photos"
      | "show_advanced_details"
      | "show_recent_conditions"
      | "show_alerts"
      | undefined;
    if (!key) {
      return;
    }

    const next: LawnMowerCardConfig = {
      ...(this._config || getStubConfig()),
      [key]: target.checked,
    };

    if (!next.entity) {
      next.entity = getStubConfig().entity;
    }

    this._emitConfigChanged(next);
  }

  private _dashboardPanelChanged(panel: "camera" | "mission", checked: boolean) {
    const next = { ...(this._config || getStubConfig()) };
    const panels = new Set(next.dashboard_panels ?? ["camera", "mission"]);
    if (checked) panels.add(panel);
    else panels.delete(panel);
    if (panels.size === 2) delete next.dashboard_panels;
    else next.dashboard_panels = (["camera", "mission"] as const).filter(item => panels.has(item));
    this._emitConfigChanged(next);
  }

  private _layoutChanged(event: Event) {
    const target = event.currentTarget as HTMLSelectElement;
    const next: LawnMowerCardConfig = {
      ...(this._config || getStubConfig()),
      layout: target.value as "default" | "compact" | "wide" | "hero" | "map" | "tile",
    };

    if (!next.entity) {
      next.entity = getStubConfig().entity;
    }

    this._emitConfigChanged(next);
  }

  private _emitConfigChanged(next: LawnMowerCardConfig) {
    this._config = next;
    this.dispatchEvent(
      new CustomEvent<ConfigChangedDetail>("config-changed", {
        detail: { config: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

}
