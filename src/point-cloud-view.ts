import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import {
  Box3,
  BufferGeometry,
  Float32BufferAttribute,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
  Uint8BufferAttribute,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import {
  normalizePointCloudApiPath,
  pointCloudClientFailure,
  type PointCloudClientFailureStage,
  type PointCloudProblem,
  pointCloudProblemFromResponse,
  pointCloudProblemHintKey,
  pointCloudRequestPath,
  pointCloudRenderBudget,
  pointCloudRetryDelayMs,
  signedPathFromResponse,
} from "./point-cloud-logic";
import { POINT_CLOUD_WORKER_SOURCE } from "./point-cloud-assets";
import { MediaLoadTiming } from "./media-load-timing";
import type { PointCloudWorkerResult } from "./point-cloud-worker";
import { createTranslator, type SupportedLocale, type TranslationKey } from "./localization";

export type PointCloudHomeAssistant = {
  connection?: unknown;
  user?: { id?: string };
  callWS<T>(message: Record<string, unknown>): Promise<T>;
  hassUrl(path: string): string;
};

type ViewerStatus = "idle" | "loading" | "ready" | "error";

const EXPECTED_GENERATION_SECONDS = 45;
const BROWSER_REQUEST_TIMEOUT_MS = 65_000;
const DEFAULT_RENDER_POINT_LIMIT = 750_000;
const LOW_MEMORY_RENDER_POINT_LIMIT = 300_000;

@customElement("lawn-mower-point-cloud")
export class LawnMowerPointCloud extends LitElement {
  @property({ attribute: false }) public hass?: PointCloudHomeAssistant;
  @property() public path?: string;
  @property({ type: Boolean }) public active = false;
  @property({ type: Boolean }) public autoLoad = false;
  @property({ type: Boolean }) public unverified = false;
  @property({ type: Boolean, reflect: true }) public compact = false;
  @property({ attribute: false }) public locale: SupportedLocale = "en";

  @query(".viewport") private _viewport?: HTMLDivElement;

  @state() private _status: ViewerStatus = "idle";
  @state() private _problem?: PointCloudProblem;
  @state() private _downloadProblem?: PointCloudProblem;
  @state() private _loadingElapsedSeconds = 0;
  @state() private _pointCount?: number;
  @state() private _renderedPointCount?: number;
  @state() private _pointSize = 1;
  @state() private _refreshing = false;
  @state() private _downloadPending = false;
  @state() private _retryDelaySeconds?: number;

  private _abortController?: AbortController;
  private _loadingTimer?: number;
  private _retryTimer?: number;
  private _retryAttempt = 0;
  private _worker?: Worker;
  private _scene?: Scene;
  private _camera?: PerspectiveCamera;
  private _renderer?: WebGLRenderer;
  private _controls?: OrbitControls;
  private _points?: Points;
  private _resizeObserver?: ResizeObserver;
  private _basePointSize = 0.01;
  private _downloadAbortController?: AbortController;
  private _downloadGeneration = 0;
  private _loadRequested = false;
  private _reloadOnConnect = false;
  private _detailPending = false;

  private get _t() {
    return createTranslator(this.locale);
  }

  private _problemTitle(problem: PointCloudProblem): string {
    const keys: Record<string, TranslationKey> = {
      point_cloud_browser_timeout: "pointCloud.timeoutTitle",
      point_cloud_parse_failed: "pointCloud.formatTitle",
      point_cloud_renderer_failed: "pointCloud.clientRendererTitle",
      point_cloud_card_failed: "pointCloud.clientLoadTitle",
    };
    return problem.code && keys[problem.code]
      ? this._t(keys[problem.code])
      : problem.title;
  }

  private _problemDetail(problem: PointCloudProblem): string {
    const keys: Record<string, TranslationKey> = {
      point_cloud_browser_timeout: "pointCloud.timeoutDetail",
      point_cloud_parse_failed: "pointCloud.formatDetail",
      point_cloud_renderer_failed: "pointCloud.clientRendererDetail",
      point_cloud_card_failed: "pointCloud.clientLoadDetail",
    };
    return problem.code && keys[problem.code]
      ? this._t(keys[problem.code])
      : problem.detail;
  }

  private _problemHint(problem: PointCloudProblem): string {
    return this._t(pointCloudProblemHintKey(problem));
  }

  public static styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      min-height: 280px;
      color: var(--primary-text-color, #f7faf7);
    }

    .shell {
      position: relative;
      width: 100%;
      height: 100%;
      min-height: inherit;
      overflow: hidden;
      border-radius: inherit;
      background:
        radial-gradient(circle at 50% 44%, rgba(121, 174, 95, 0.12), transparent 42%),
        #080b09;
    }

    .viewport {
      position: absolute;
      inset: 0;
    }

    .viewport:focus-visible { outline:3px solid var(--mower-accent,var(--primary-color)); outline-offset:-4px; }
    .viewport canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }

    .empty,
    .loading,
    .error {
      position: absolute;
      z-index: 1;
      inset: 0;
      display: grid;
      place-content: safe center;
      justify-items: center;
      gap: 12px;
      padding: 24px;
      box-sizing: border-box;
      overflow: auto;
      text-align: center;
      color: rgba(247, 250, 247, 0.76);
    }

    .empty ha-icon,
    .error ha-icon {
      --mdc-icon-size: 36px;
      color: #9fca8b;
    }

    .error ha-icon {
      color: #ef9a91;
    }

    .empty p {
      max-width: 36rem;
      margin: 0;
      line-height: 1.45;
    }

    .loading-copy {
      display: grid;
      gap: 5px;
      max-width: 34rem;
    }

    .loading-copy strong {
      color: rgba(247, 250, 247, 0.92);
      font-size: 0.95rem;
    }

    .loading-copy small {
      color: rgba(247, 250, 247, 0.62);
      line-height: 1.4;
    }

    .loading-progress {
      width: min(280px, 72vw);
      height: 4px;
      overflow: hidden;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
    }

    .loading-progress::after {
      display: block;
      width: var(--point-cloud-progress, 0%);
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, #78ad60, #b5da9e);
      content: "";
      transition: width 0.3s ease;
    }

    .problem {
      display: grid;
      justify-items: center;
      gap: 8px;
      max-width: 38rem;
    }

    .problem-title,
    .problem-detail,
    .problem-hint {
      margin: 0;
    }

    .download-error {
      position: absolute;
      z-index: 3;
      right: 12px;
      bottom: 68px;
      left: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
      border: 1px solid rgba(239, 154, 145, 0.4);
      border-radius: 10px;
      padding: 9px 12px;
      background: rgba(54, 20, 18, 0.94);
      color: rgba(255, 235, 232, 0.96);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      font-size: 0.78rem;
    }

    .connection-notice {
      position: absolute;
      box-sizing: border-box;
      max-height: calc(100% - 100px);
      overflow: auto;
      z-index: 3;
      top: 12px;
      right: 12px;
      left: 12px;
      display: flex;
      align-items: center;
      gap: 9px;
      border: 1px solid rgba(159, 202, 139, 0.4);
      border-radius: 10px;
      padding: 9px 12px;
      background: rgba(21, 38, 20, 0.94);
      color: rgba(239, 250, 235, 0.96);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      font-size: 0.78rem;
    }

    .connection-notice ha-icon {
      --mdc-icon-size: 18px;
      flex: 0 0 auto;
      color: #9fca8b;
    }

    .download-error ha-icon {
      --mdc-icon-size: 18px;
      flex: 0 0 auto;
      color: #ef9a91;
    }

    .problem-title {
      color: rgba(255, 235, 232, 0.96);
      font-size: 1rem;
      font-weight: 700;
    }

    .problem-detail {
      color: rgba(247, 250, 247, 0.78);
      line-height: 1.45;
    }

    .problem-meta {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      margin-top: 2px;
    }

    .problem-meta span {
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 999px;
      padding: 3px 7px;
      color: rgba(247, 250, 247, 0.58);
      font-family: var(--code-font-family, monospace);
      font-size: 0.68rem;
    }

    .problem-hint {
      max-width: 36rem;
      color: rgba(247, 250, 247, 0.6);
      font-size: 0.78rem;
      line-height: 1.4;
    }

    .loading-indicator {
      width: 32px;
      height: 32px;
      border: 3px solid rgba(255, 255, 255, 0.16);
      border-top-color: #9fca8b;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }

    .toolbar {
      position: absolute;
      z-index: 2;
      inset: auto 10px 10px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 12px;
      background: rgba(8, 12, 9, 0.76);
      backdrop-filter: blur(14px) saturate(1.2);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.3);
    }

    .point-count {
      padding: 0 5px;
      color: rgba(247, 250, 247, 0.72);
      font-size: 0.78rem;
      white-space: nowrap;
    }

    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 34px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 8px;
      padding: 7px 10px;
      color: #f7faf7;
      font: inherit;
      font-size: 0.8rem;
      cursor: pointer;
      background: rgba(255, 255, 255, 0.07);
    }

    button:hover {
      background: rgba(255, 255, 255, 0.13);
    }

    button:focus-visible {
      outline: 2px solid var(--primary-color, #86c66b);
      outline-offset: 2px;
    }

    button.primary {
      border-color: rgba(147, 196, 125, 0.42);
      background: rgba(117, 164, 94, 0.24);
    }

    button ha-icon {
      --mdc-icon-size: 18px;
    }

    label {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      color: rgba(247, 250, 247, 0.72);
      font-size: 0.78rem;
    }

    input[type="range"] {
      width: 84px;
      accent-color: #93c47d;
    }

    :host([compact]) .shell {
      min-height: 240px;
    }

    :host([compact]) .toolbar {
      inset: auto 8px 8px;
    }

    :host([compact]) .point-count,
    :host([compact]) label span,
    :host([compact]) .toolbar button span {
      display: none;
    }

    :host([compact]) .retry-button span {
      display: inline;
    }

    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .loading-indicator {
        animation-duration: 1.8s;
      }
    }
  `;

  protected render() {
    const path = normalizePointCloudApiPath(this.path);
    const progress = Math.min(
      100,
      (this._loadingElapsedSeconds / EXPECTED_GENERATION_SECONDS) * 100,
    );
    return html`
      <div class="shell" lang=${this.locale} aria-label=${this._t("pointCloud.label")}>
        <div class="viewport" role="group" aria-label=${this._t("pointCloud.label")}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Plus Minus Home"
          tabindex=${this._status === "ready" && this.active ? 0 : -1}
          @keydown=${this._navigate}></div>
        ${this._status === "idle"
          ? html`
              <div class="empty">
                <ha-icon icon="mdi:rotate-3d-variant"></ha-icon>
                <p>
                  ${path
                    ? this._t(this.unverified
                      ? "pointCloud.unverifiedDescription"
                      : "pointCloud.loadDescription")
                    : this._t("pointCloud.unsupportedDescription")}
                </p>
                ${path
                  ? html`
                      <button
                        type="button"
                        class="primary"
                        aria-label=${this._t("pointCloud.load")}
                        @click=${this._requestInitialLoad}
                      >
                        <ha-icon icon="mdi:cube-scan"></ha-icon>
                        <span>${this._t("pointCloud.load")}</span>
                      </button>
                    `
                  : nothing}
              </div>
            `
          : nothing}
        ${this._status === "loading"
          ? html`
              <div class="loading" role="status" aria-live="polite">
                <span class="loading-indicator" aria-hidden="true"></span>
                <span class="loading-copy">
                  <strong>${this._t("pointCloud.loading")}</strong>
                  <small>
                    ${this._t("pointCloud.elapsed", { seconds: this._loadingElapsedSeconds })}
                    ${this._loadingElapsedSeconds <= EXPECTED_GENERATION_SECONDS
                      ? this._t("pointCloud.generationTime", { seconds: EXPECTED_GENERATION_SECONDS })
                      : this._t("pointCloud.requestPending")}
                  </small>
                </span>
                <span
                  class="loading-progress"
                  style=${`--point-cloud-progress: ${progress}%`}
                  aria-hidden="true"
                ></span>
              </div>
            `
          : nothing}
        ${this._status === "error"
          ? html`
              <div class="error" role="alert">
                <ha-icon icon="mdi:cube-off-outline"></ha-icon>
                <div class="problem">
                  <p class="problem-title">
                    ${this._problem
                      ? this._problemTitle(this._problem)
                      : this._t("pointCloud.unavailable")}
                  </p>
                  <p class="problem-detail">
                    ${this._problem
                      ? this._problemDetail(this._problem)
                      :
                    this._t("pointCloud.loadFailed")}
                  </p>
                  ${this._problem
                    ? html`
                        <div class="problem-meta" aria-label=${this._t("pointCloud.diagnostic")}>
                          ${this._problem.code
                            ? html`<span>${this._problem.code}</span>`
                            : nothing}
                          ${this._problem.stage
                            ? html`<span>${this._t("pointCloud.stage", { stage: this._problem.stage })}</span>`
                            : nothing}
                          ${this._problem.elapsedMs !== undefined
                            ? html`<span
                                >${(this._problem.elapsedMs / 1000).toFixed(1)}s</span
                              >`
                            : nothing}
                        </div>
                        <p class="problem-hint">
                          ${this._problemHint(this._problem)}
                        </p>
                      `
                    : nothing}
                </div>
                ${path
                  ? html`
                      <button
                        type="button"
                        class="primary retry-button"
                        aria-label=${this._t("pointCloud.tryAgain")}
                        @click=${() => this._load(true)}
                      >
                        <ha-icon icon="mdi:refresh"></ha-icon>
                        <span>${this._t("pointCloud.tryAgain")}</span>
                      </button>
                    `
                  : nothing}
              </div>
            `
          : nothing}
        ${this._status === "ready"
          ? html`
              <div class="toolbar" aria-label=${this._t("pointCloud.controls")}>
                <span class="point-count">
                  ${this._renderedPointCount !== this._pointCount
                      ? this._t("pointCloud.visiblePoints", {
                        visible: this._renderedPointCount?.toLocaleString(this.locale) || "0",
                        total: this._pointCount?.toLocaleString(this.locale) || "0",
                        pluralCount: this._pointCount ?? 0,
                      })
                    : this._t("pointCloud.points", {
                        count: this._renderedPointCount?.toLocaleString(this.locale) || "0",
                        pluralCount: this._renderedPointCount ?? 0,
                      })}
                </span>
                <label>
                  <span>${this._t("pointCloud.pointSize")}</span>
                  <input
                    aria-label=${this._t("pointCloud.pointSize")}
                    type="range"
                    min="0.4"
                    max="3"
                    step="0.1"
                    .value=${String(this._pointSize)}
                    @input=${this._pointSizeChanged}
                  />
                </label>
                <button
                  type="button"
                  aria-label=${this._t("pointCloud.resetView")}
                  title=${this._t("pointCloud.resetView")}
                  @click=${this._resetView}
                >
                  <ha-icon icon="mdi:camera-retake-outline"></ha-icon>
                  <span>${this._t("pointCloud.reset")}</span>
                </button>
                <button
                  type="button"
                  aria-label=${this._t("pointCloud.refreshMap")}
                  title=${this._t("pointCloud.refreshMap")}
                  ?disabled=${this._refreshing}
                  @click=${() => this._load(true)}
                >
                  <ha-icon icon="mdi:refresh"></ha-icon>
                  <span>${this._t("pointCloud.refresh")}</span>
                </button>
                <button
                  type="button"
                  aria-label=${this._t("pointCloud.downloadOriginal")}
                  title=${this._t("pointCloud.downloadOriginal")}
                  aria-busy=${this._downloadPending ? "true" : "false"}
                  ?disabled=${this._downloadPending}
                  @click=${this._download}
                >
                  <ha-icon icon="mdi:download"></ha-icon>
                  <span>${this._downloadPending ? this._t("pointCloud.downloading") : "PCD"}</span>
                </button>
              </div>
            `
          : nothing}
        ${this._points && (this._refreshing || this._problem)
          ? html`
              <div class="connection-notice" role="status" aria-live="polite">
                <ha-icon icon="mdi:wifi-sync"></ha-icon>
                <span>
                  ${this._refreshing
                    ? this._t("pointCloud.refreshing")
                    : `${this._problem ? this._problemTitle(this._problem) : this._t("pointCloud.interrupted")}. ${
                        this._retryDelaySeconds !== undefined
                          ? this._t("pointCloud.retrying", { seconds: this._retryDelaySeconds })
                          : this._t("pointCloud.lastGood")
                      }`}
                  ${!this._refreshing && this._problem && !this._problem.retryable
                    ? html`<br />${this._problemHint(this._problem)}`
                    : nothing}
                </span>
              </div>
            `
          : nothing}
        ${this._downloadProblem
          ? html`
              <div class="download-error" role="alert">
                <ha-icon icon="mdi:download-off-outline"></ha-icon>
                <span>
                  ${this._problemTitle(this._downloadProblem)}: ${this._problemDetail(this._downloadProblem)}
                  ${this._downloadProblem.code
                    ? ` (${this._downloadProblem.code})`
                    : ""}
                </span>
              </div>
            `
          : nothing}
      </div>
    `;
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    const previous = changedProperties.get("hass");
    const sessionChanged = changedProperties.has("hass") && (
      previous?.connection !== this.hass?.connection || previous?.user?.id !== this.hass?.user?.id);
    if (changedProperties.has("path") || sessionChanged) {
      this._cancelRetry();
      this._cancelDownload();
      this._downloadProblem = undefined;
      this._abortController?.abort();
      this._worker?.terminate();
      this._worker = undefined;
      this._disposeScene();
      this._status = "idle";
      this._problem = undefined;
      this._pointCount = undefined;
      this._renderedPointCount = undefined;
      this._refreshing = false;
      this._retryAttempt = 0;
      this._retryDelaySeconds = undefined;
      this._loadRequested = this.autoLoad;
      this._reloadOnConnect = false;
      this._detailPending = false;
      this._stopLoadingTimer();
    }
    if (changedProperties.has("active") && !this.active) {
      this._abortController?.abort();
      this._cancelRetry();
      this._refreshing = false;
      if (!this._points && this._status === "loading") {
        this._status = "idle";
        this._problem = undefined;
        this._stopLoadingTimer();
      }
    }
    if (changedProperties.has("active") && this.active) this._resize();
    if (
      this.active &&
      (this.autoLoad || this._loadRequested) &&
      (this._status === "idle" ||
        (this._status === "error" && this._problem?.retryable !== false) ||
        (this._status === "ready" && (this._problem?.retryable === true || this._detailPending))) &&
      (sessionChanged || changedProperties.has("active") || changedProperties.has("path") ||
        (changedProperties.has("autoLoad") && this.autoLoad))
    ) {
      void this._load(false);
    }
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (!this.hasUpdated || !this._reloadOnConnect) {
      return;
    }
    this._reloadOnConnect = false;
    queueMicrotask(() => {
      if (
        this.isConnected &&
        this.active &&
        (this.autoLoad || this._loadRequested) &&
        this._status === "idle"
      ) {
        // Reconnection should reuse a completed or stored point cloud. A
        // transient browser/Wi-Fi interruption must not force another slow
        // mower-side generation; only the explicit Refresh action does that.
        void this._load(false);
      }
    });
  }

  public disconnectedCallback(): void {
    this._cancelDownload();
    this._abortController?.abort();
    this._worker?.terminate();
    this._worker = undefined;
    this._cancelRetry();
    this._stopLoadingTimer();
    this._disposeScene();
    this._pointCount = undefined;
    this._renderedPointCount = undefined;
    this._refreshing = false;
    if (
      this.active &&
      (this.autoLoad || this._loadRequested) &&
      this._problem?.retryable !== false
    ) {
      this._status = "idle";
      this._reloadOnConnect = true;
    } else if (this._status === "ready") {
      this._status = this._problem ? "error" : "idle";
    }
    super.disconnectedCallback();
  }

  private async _load(refresh: boolean): Promise<void> {
    this._cancelRetry();
    this._cancelDownload();
    this._downloadProblem = undefined;
    const path = normalizePointCloudApiPath(this.path);
    if (!path || !this.hass) {
      this._status = "error";
      this._problem = {
        title: path ? this._t("pointCloud.hassNotReady") : this._t("pointCloud.notConfigured"),
        detail: path
          ? this._t("pointCloud.hassNotReadyDetail")
          : this._t("pointCloud.notConfiguredDetail"),
        retryable: Boolean(path),
      };
      return;
    }

    this._abortController?.abort();
    const abortController = new AbortController();
    this._abortController = abortController;
    this._refreshing = Boolean(this._points);
    if (!this._points) {
      this._status = "loading";
    }
    this._problem = undefined;
    this._startLoadingTimer();
    let browserTimedOut = false;
    let rejectOnAbort: (reason: Error) => void;
    const aborted = new Promise<never>((_, reject) => {
      rejectOnAbort = reject;
    });
    const handleAbort = (): void => {
      rejectOnAbort(new Error("Point-cloud request aborted."));
    };
    abortController.signal.addEventListener("abort", handleAbort, { once: true });
    const requestTimeout = window.setTimeout(() => {
      browserTimedOut = true;
      abortController.abort();
    }, BROWSER_REQUEST_TIMEOUT_MS);
    let failureStage: PointCloudClientFailureStage = "delivery";
    const timing = new MediaLoadTiming();
    let timingOutcome: "ready" | "error" | "cancelled" = "error";
    let parseMs: number | undefined;
    this.dataset.loadStage = "authorization";

    try {
      const signed = await Promise.race([
        this.hass.callWS<unknown>({
          type: "auth/sign_path",
          path: pointCloudRequestPath(path, refresh),
          expires: 60,
        }),
        aborted,
      ]);
      if (
        this._abortController !== abortController ||
        abortController.signal.aborted
      ) {
        return;
      }
      const signedPath = signedPathFromResponse(signed);
      timing.mark("authorization");
      this.dataset.loadStage = "download";
      if (!signedPath) {
        throw new Error(this._t("pointCloud.invalidSignedPath"));
      }
      const response = await Promise.race([
        fetch(this.hass.hassUrl(signedPath), {
          credentials: "same-origin",
          signal: abortController.signal,
        }),
        aborted,
      ]);
      if (!response.ok) {
        const problem = await Promise.race([
          pointCloudProblemFromResponse(response),
          aborted,
        ]);
        if (
          this._abortController !== abortController ||
          abortController.signal.aborted
        ) {
          return;
        }
        this._handleLoadFailure(problem);
        return;
      }
      timing.mark("headers");
      const content = await Promise.race([response.arrayBuffer(), aborted]);
      timing.mark("download");
      this.dataset.loadStage = "parse";
      if (
        this._abortController !== abortController ||
        abortController.signal.aborted
      ) {
        return;
      }

      failureStage = "parser";
      const parsed = await this._parsePointCloud(
        content, abortController.signal, async (preview) => {
          if (abortController.signal.aborted || this._abortController !== abortController) return;
          this._pointCount = preview.sourcePoints;
          this._renderedPointCount = preview.renderedPoints;
          this._status = "ready";
          this._refreshing = true;
          this._detailPending = true;
          await this.updateComplete;
          if (abortController.signal.aborted || this._abortController !== abortController) return;
          failureStage = "renderer";
          this._mountPointCloud(this._pointsFromWorker(preview));
          timing.mark("preview_render");
          this.dataset.loadStage = "detail";
          failureStage = "parser";
        },
      );
      if (
        this._abortController !== abortController ||
        abortController.signal.aborted
      ) {
        return;
      }
      const points = this._pointsFromWorker(parsed);
      parseMs = parsed.parseMs;
      this._pointCount = parsed.sourcePoints;
      this._renderedPointCount = parsed.renderedPoints;
      this._detailPending = false;
      this._status = "ready";
      this._problem = undefined;
      this._refreshing = false;
      this._retryAttempt = 0;
      this._retryDelaySeconds = undefined;
      await this.updateComplete;
      if (
        this._abortController !== abortController ||
        abortController.signal.aborted
      ) {
        points.geometry.dispose();
        this._disposeMaterial(points.material);
        return;
      }
      failureStage = "renderer";
      this._mountPointCloud(points, true);
      timing.mark("detail_render");
      timingOutcome = "ready";
      this.dataset.loadStage = "ready";
    } catch {
      if (this._abortController !== abortController) {
        return;
      }
      if (abortController.signal.aborted && !browserTimedOut) {
        return;
      }
      const problem = pointCloudClientFailure(failureStage, browserTimedOut);
      this._handleLoadFailure(problem);
    } finally {
      window.clearTimeout(requestTimeout);
      abortController.signal.removeEventListener("abort", handleAbort);
      if (this._abortController === abortController) {
        this._refreshing = false;
        this._stopLoadingTimer();
        if (abortController.signal.aborted && !browserTimedOut) timingOutcome = "cancelled";
        if (timingOutcome !== "ready") this.dataset.loadStage = timingOutcome;
        const detail = timing.snapshot(timingOutcome, parseMs);
        this.dataset.loadTimings = JSON.stringify(detail);
        this.dispatchEvent(new CustomEvent("lawn-mower-media-timing", {
          detail, bubbles: true, composed: true,
        }));
      }
    }
  }

  private _requestInitialLoad = (): void => {
    this._loadRequested = true;
    this.dispatchEvent(
      new CustomEvent("point-cloud-load-requested", {
        bubbles: true,
        composed: true,
      }),
    );
    void this._load(false);
  };

  private _handleLoadFailure(problem: PointCloudProblem): void {
    this._problem = problem;
    this._refreshing = false;
    this._status = this._points ? "ready" : "error";
    const delay = pointCloudRetryDelayMs(problem, this._retryAttempt);
    if (delay === undefined || !this.active || !this.isConnected) {
      this._retryDelaySeconds = undefined;
      return;
    }
    this._retryAttempt += 1;
    this._retryDelaySeconds = Math.ceil(delay / 1000);
    this._retryTimer = window.setTimeout(() => {
      this._retryTimer = undefined;
      this._retryDelaySeconds = undefined;
      if (this.active && this.isConnected) {
        void this._load(false);
      }
    }, delay);
  }

  private _cancelRetry(): void {
    if (this._retryTimer !== undefined) {
      window.clearTimeout(this._retryTimer);
      this._retryTimer = undefined;
    }
    this._retryDelaySeconds = undefined;
  }

  private _mountPointCloud(points: Points, refine = false): void {
    if (refine && this._scene && this._points && this._renderer) {
      this._scene.remove(this._points);
      this._points.geometry.dispose();
      this._disposeMaterial(this._points.material);
      (points.material as PointsMaterial).size = this._basePointSize * this._pointSize;
      this._scene.add(points);
      this._points = points;
      this._renderScene();
      return;
    }
    const viewport = this._viewport;
    if (!viewport) {
      points.geometry.dispose();
      this._disposeMaterial(points.material);
      this._status = "error";
      this._problem = {
        title: this._t("pointCloud.rendererUnavailable"),
        detail: this._t("pointCloud.rendererInitFailed"),
        code: "point_cloud_renderer_unavailable",
        stage: "renderer",
        retryable: false,
      };
      return;
    }

    this._disposeScene();
    points.geometry.computeBoundingBox();
    points.geometry.computeBoundingSphere();

    const bounds = new Box3().setFromObject(points);
    const sphere = bounds.getBoundingSphere(new Sphere());
    const radius = Math.max(sphere.radius, 0.001);
    this._basePointSize = Math.max(radius / 350, 0.001);
    const material = points.material as PointsMaterial;
    material.size = this._basePointSize * this._pointSize;
    material.sizeAttenuation = true;
    material.needsUpdate = true;

    const scene = new Scene();
    scene.add(points);
    const camera = new PerspectiveCamera(45, 1, radius / 1000, radius * 100);
    camera.up.set(0, 0, 1);
    const budget = pointCloudRenderBudget(this._pointCount || 0, window.devicePixelRatio);
    const renderer = new WebGLRenderer({
      alpha: true,
      // The source count is known even while only the preview is mounted.
      // Reserve the large-cloud budget before creating the WebGL context.
      antialias: budget.antialias,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(budget.pixelRatio);
    viewport.replaceChildren(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.addEventListener("change", this._renderScene);

    this._scene = scene;
    this._camera = camera;
    this._renderer = renderer;
    this._controls = controls;
    this._points = points;
    this._resizeObserver = new ResizeObserver(this._resize);
    this._resizeObserver.observe(viewport);
    this._fitView();
    this._resize();
  }

  private _fitView = (): void => {
    if (!this._points || !this._camera || !this._controls) {
      return;
    }
    const bounds = new Box3().setFromObject(this._points);
    const sphere = bounds.getBoundingSphere(new Sphere());
    const radius = Math.max(sphere.radius, 0.001);
    const center = sphere.center;
    this._camera.position.copy(
      center.clone().add(new Vector3(radius * 1.55, -radius * 1.55, radius * 1.2)),
    );
    this._camera.near = Math.max(radius / 1000, 0.0001);
    this._camera.far = Math.max(radius * 100, 10);
    this._camera.updateProjectionMatrix();
    this._controls.target.copy(center);
    this._controls.update();
    this._renderScene();
  };

  private _navigate(event: KeyboardEvent): void {
    const controls = this._controls;
    if (!this.active || !controls || event.altKey || event.ctrlKey || event.metaKey) return;
    const step = Math.PI / 12;
    switch (event.key) {
      case "ArrowLeft": controls.rotateLeft(step); break;
      case "ArrowRight": controls.rotateLeft(-step); break;
      case "ArrowUp": controls.rotateUp(step); break;
      case "ArrowDown": controls.rotateUp(-step); break;
      case "+": case "=": controls.dollyIn(0.8); break;
      case "-": controls.dollyOut(0.8); break;
      case "Home": this._resetView(); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  private _resetView = (): void => {
    this._fitView();
  };

  private _resize = (): void => {
    const viewport = this._viewport;
    if (!viewport || !this._renderer || !this._camera) {
      return;
    }
    const width = Math.max(viewport.clientWidth, 1);
    const height = Math.max(viewport.clientHeight, 1);
    this._renderer.setSize(width, height, false);
    this._camera.aspect = width / height;
    this._camera.updateProjectionMatrix();
    this._renderScene();
  };

  private _renderScene = (): void => {
    if (this.active && this._scene && this._camera && this._renderer) {
      this._renderer.render(this._scene, this._camera);
    }
  };

  private _pointSizeChanged = (event: Event): void => {
    const input = event.currentTarget as HTMLInputElement;
    this._pointSize = Number(input.value);
    if (this._points?.material instanceof PointsMaterial) {
      this._points.material.size = this._basePointSize * this._pointSize;
      this._points.material.needsUpdate = true;
      this._renderScene();
    }
  };

  private _download = async (): Promise<void> => {
    const path = normalizePointCloudApiPath(this.path);
    if (!path || !this.hass || this._downloadPending) {
      return;
    }
    const generation = ++this._downloadGeneration;
    const abortController = new AbortController();
    this._downloadAbortController = abortController;
    this._downloadPending = true;
    this._downloadProblem = undefined;
    const isCurrentDownload = (): boolean =>
      generation === this._downloadGeneration &&
      path === normalizePointCloudApiPath(this.path) &&
      !abortController.signal.aborted;
    try {
      const signed = await this.hass.callWS<unknown>({
        type: "auth/sign_path",
        path: pointCloudRequestPath(path, false),
        expires: 60,
      });
      if (!isCurrentDownload()) {
        return;
      }
      const signedPath = signedPathFromResponse(signed);
      if (!signedPath) {
        throw new Error(this._t("pointCloud.invalidSignedPath"));
      }
      const response = await fetch(this.hass.hassUrl(signedPath), {
        credentials: "same-origin",
        signal: abortController.signal,
      });
      if (!response.ok) {
        const problem = await pointCloudProblemFromResponse(response);
        if (isCurrentDownload()) {
          this._downloadProblem = problem;
        }
        return;
      }
      const blob = await response.blob();
      if (!isCurrentDownload()) {
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const pathSegments = this.path?.split("/") || [];
      anchor.href = url;
      anchor.download =
        `dreame-map-${pathSegments[pathSegments.length - 1] || "0"}.pcd`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      if (isCurrentDownload()) {
        this._downloadProblem = {
          title: this._t("pointCloud.downloadFailed"),
          detail: this._t("pointCloud.downloadDetail"),
          code: "point_cloud_download_failed",
          stage: "download",
          retryable: true,
        };
      }
    } finally {
      if (generation === this._downloadGeneration) {
        this._downloadAbortController = undefined;
        this._downloadPending = false;
      }
    }
  };

  private _cancelDownload(): void {
    this._downloadGeneration += 1;
    this._downloadAbortController?.abort();
    this._downloadAbortController = undefined;
    this._downloadPending = false;
  }

  private async _parsePointCloud(
    content: ArrayBuffer,
    signal: AbortSignal,
    onPreview: (result: PointCloudWorkerResult) => Promise<void>,
  ): Promise<PointCloudWorkerResult> {
    this._worker?.terminate();
    const workerUrl = URL.createObjectURL(
      new Blob([POINT_CLOUD_WORKER_SOURCE], { type: "text/javascript" }),
    );
    const worker = new Worker(workerUrl, {
      name: "lawn-mower-point-cloud",
    });
    URL.revokeObjectURL(workerUrl);
    this._worker = worker;
    const id = Date.now();
    const deviceMemory = Number(
      (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    );
    const maxPoints =
      Number.isFinite(deviceMemory) && deviceMemory <= 4
        ? LOW_MEMORY_RENDER_POINT_LIMIT
        : DEFAULT_RENDER_POINT_LIMIT;
    return await new Promise<PointCloudWorkerResult>((resolve, reject) => {
      const finish = (): void => {
        signal.removeEventListener("abort", abort);
        worker.terminate();
        if (this._worker === worker) {
          this._worker = undefined;
        }
      };
      const abort = (): void => {
        finish();
        reject(new Error("Point-cloud parsing was aborted."));
      };
      signal.addEventListener("abort", abort, { once: true });
      worker.onerror = (event): void => {
        finish();
        reject(new Error(event.message || "Point-cloud worker failed."));
      };
      worker.onmessage = (
        event: MessageEvent<PointCloudWorkerResult & { error?: string }>,
      ): void => {
        if (event.data.id !== id) {
          return;
        }
        if (event.data.stage === "preview") {
          void onPreview(event.data).then(() => {
            // Let the coarse geometry paint before transferring/uploading detail.
            requestAnimationFrame(() => requestAnimationFrame(() => {
              if (!signal.aborted && this._worker === worker) {
                worker.postMessage({ id, type: "detail" });
              }
            }));
          }).catch((error: unknown) => {
            finish();
            reject(error);
          });
          return;
        }
        finish();
        if (event.data.error) {
          reject(new Error(event.data.error));
          return;
        }
        resolve(event.data);
      };
      worker.postMessage({ id, content, maxPoints }, [content]);
    });
  }

  private _pointsFromWorker(result: PointCloudWorkerResult): Points {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(new Float32Array(result.positions), 3),
    );
    if (result.center) {
      geometry.translate(-result.center[0], -result.center[1], -result.center[2]);
    } else {
      geometry.center();
    }
    if (result.colors) {
      geometry.setAttribute(
        "color",
        new Uint8BufferAttribute(new Uint8Array(result.colors), 3, true),
      );
    }
    const material = new PointsMaterial({
      color: 0xffffff,
      size: 1,
      sizeAttenuation: true,
      vertexColors: result.hasColors,
    });
    return new Points(geometry, material);
  }

  private _startLoadingTimer(): void {
    this._stopLoadingTimer();
    const startedAt = performance.now();
    this._loadingElapsedSeconds = 0;
    this._loadingTimer = window.setInterval(() => {
      this._loadingElapsedSeconds = Math.floor(
        (performance.now() - startedAt) / 1000,
      );
    }, 1000);
  }

  private _stopLoadingTimer(): void {
    if (this._loadingTimer !== undefined) {
      window.clearInterval(this._loadingTimer);
      this._loadingTimer = undefined;
    }
  }

  private _disposeScene(): void {
    this._resizeObserver?.disconnect();
    this._resizeObserver = undefined;
    this._controls?.removeEventListener("change", this._renderScene);
    this._controls?.dispose();
    this._controls = undefined;
    if (this._points) {
      this._points.parent?.remove(this._points);
      this._points.geometry.dispose();
      this._disposeMaterial(this._points.material);
      this._points = undefined;
    }
    this._renderer?.dispose();
    this._renderer?.forceContextLoss();
    this._renderer?.domElement.remove();
    this._renderer = undefined;
    this._camera = undefined;
    this._scene = undefined;
  }

  private _disposeMaterial(material: Points["material"]): void {
    if (Array.isArray(material)) {
      for (const item of material) {
        item.dispose();
      }
      return;
    }
    material.dispose();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "lawn-mower-point-cloud": LawnMowerPointCloud;
  }
}
