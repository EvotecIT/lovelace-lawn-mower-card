# Development

[Back to the README](../README.md) · [Integration compatibility](integration-compatibility.md)

The [quality ledger](quality.md) tracks acceptance criteria, evidence boundaries,
and the remaining browser and installed-artifact checks.

```bash
npm install
npm test
npm run check
npm run build
```

To verify the exact release payload locally:

```bash
npm run pack
```

For watch mode:

```bash
npm run dev
```

For a standalone browser preview with mocked mower data:

```bash
npm run preview
```

Then open:

```text
http://localhost:4173/
```

The preview page renders multiple layout presets inside a mocked Home Assistant
dashboard shell so spacing, summary chips, helper actions, and surrounding
context are easier to judge at a glance. It serves a small synthetic PCD
fixture—never real garden geometry—for testing the 3D tab and load controls. You
can switch mower states, toggle rain delay, and focus on a single layout preset
or compare all of them side by side.

Use `/?automation=waiting` to preview the integration-owned mowing automation
panel. Other scenarios are `blocked`, `permitted`, `paused`, `disabled`,
`unavailable` and `unconfigured`. These states and switch calls are simulated.

For a focused Dashboard preview, open
`http://localhost:4173/demo/customization.html?composition=dashboard`. Its
toolbar switches themes, card widths, and Camera/Mission side panels. Add
`&capture=1` to hide the toolbar and show only the card for screenshots. The
checked-in Dashboard images use this capture mode at 1080 px (light theme,
both panels), 390 px (dark theme, both panels), and 1080 px (light theme,
`panels=none`). These are simulated previews, not live mower captures.

| Image | Preview URL after `localhost:4173` | Viewport |
| --- | --- | --- |
| Light Dashboard | `/demo/customization.html?composition=dashboard&theme=light&width=1080&capture=1` | 1080 px wide |
| Dark phone Dashboard | `/demo/customization.html?composition=dashboard&theme=dark&width=390&capture=1` | 390 px wide |
| Map layout | `/demo/map.html`, with `theme=dark`, `state=mowing`, `state=paused`, `mode=global`, `map=picture`, `width=1000` | 420 px wide by default |
| Full-width map | `/demo/customization.html?composition=dashboard&theme=light&width=1080&panels=none&capture=1` | 1080 px wide |

## Releases

Merged pull requests drive releases. Add one release label before merging when
the default policy is not enough: `release:none`, `release:patch`,
`release:minor`, or `release:major`. PowerForge updates the package metadata,
runs the repository tests and type check, packages `lawn-mower-card.js`, and
publishes the matching GitHub release from the prepared version commit.

The Release workflow can also recover a merged pull request. Run it manually
with the pull request number and, when available, its merge commit SHA; leave
the increment on `auto` unless the original label decision must be overridden.

## Scope

The integration owns mower commands and safety checks. Interactive map and
no-go editing are outside the card's current scope; any future editing UI needs
a verified backend write and readback contract first. Map alignment follows that
rule: **Align** writes only through `dreame_lawn_mower.set_georeference`, and the
saved `georeference` is read back from the mowing-map response.

## Media implementation and diagnostics

These details are for contributors investigating the viewer. For normal use,
see [maps, video, and 3D](media.md).

The Dreame Lawn Mower integration can advertise a local
`point_cloud_api_path` on its map camera. The card validates that the path
belongs to `/api/dreame_lawn_mower/point-cloud/`, asks Home Assistant to sign it
for 60 seconds, and parses the returned PCD in a worker before handing bounded
geometry to Three.js. The 3D renderer and Three.js stay compressed inside the
single HACS JavaScript resource and are decompressed only when 3D is first
opened.

The browser renders at most 750,000 points on ordinary devices and 300,000 on
devices that report 4 GB of memory or less. Larger supported PCDs are
deterministically sampled in the worker, keeping parsing away from the main
thread. For larger clouds, a spatially sampled preview appears first, then full
detail replaces it without resetting the camera. Returning to the Hero 3D tab
reuses the same scene and camera view
without downloading or parsing it again. Compatible integration versions also
serve the private response with an ETag and a five-minute revalidation window.

For performance troubleshooting, the viewer exposes `data-load-stage` and
`data-load-timings` on its element and emits a `lawn-mower-media-timing` event.
Timings cover authorization, response headers, download, preview rendering,
full-detail rendering, and parsing. Render milestones mean submission to the
graphics renderer, not a measurement of when pixels reached the display.
