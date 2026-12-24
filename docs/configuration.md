# Configuration

[Back to the README](../README.md) · [All card options](options.md) · [Controls](controls.md)

## Visual editor (recommended)

You do not need to write YAML to use the card:

1. Open a dashboard and choose **Edit dashboard**.
2. Select **Add card**, then search for **Lawn Mower Card**.
3. Choose the mower entity and a layout. The editor safely fills compatible
   map, live-video, state, battery, progress, and control entities when it can.
4. Choose whether the map should remain fully visible or crop to fill the card.
   When cropping, select the part of the garden that should stay in view.
5. Review the live preview and save the card.

When schedule switches are available, the card discovers the switches belonging
to the selected mower and shows them in a separate schedule panel. It calls the
standard Home Assistant `switch.turn_on` and `switch.turn_off` services; schedule
protocol details remain owned by the mower integration.

The editor also supports explicit companion entities, control selectors,
summary chips, extra tiles, custom actions, and advanced planning and telemetry
without requiring raw configuration changes.

## Alerts: why it isn't mowing

The card shows a short strip when something needs attention or keeps the mower
from mowing. It reads what the integration already reports on the same device:

| Line | Comes from |
|---|---|
| **The mower's integration isn't running**, with Home Assistant's reason (for example "Setup failed, retrying · Initial device properties are unavailable") and a tap to open the integration's page | the integration's config entry; if it can't be read, the line still shows without the reason |
| **Mower is offline**, with when it was last seen | the mower unavailable while its integration runs, or its **Device Connected** / **Online** sensor off |
| **Can't reach the Dreame cloud** | the **Cloud Connected** sensor off |
| **Mower needs attention**, with the error text | the **Error** sensor, or the mower in the `error` state |
| **Rain delay**, with the time mowing resumes | the **Rain Delay Active** binary sensor and its end time |
| **Maintenance due**, with the parts | the **Maintenance Due** binary sensor |
| **Mowing on hold**, with the garden reason | the mowing automation's permission sensor, when the automation is on |
| The integration's status notice, such as frost protection | the **Status Notice** sensor |
| **Maintenance soon** | the **Maintenance Warning** binary sensor |

Errors come first. While the mower is docked, paused or idle, the first line
that stops a run is labelled **Why it isn't mowing**. Tap a line to open the
entity it comes from. The strip is hidden when nothing is reported, and errors
and rain delays no longer appear as separate summary chips. Set `show_alerts: false`, or
turn off **Show alerts** in the editor, to hide it.

## Week plan

When the mower has schedule plans, the **Schedules** panel in Mower settings
starts with the next seven days: each day's planned start times from the enabled
plans, plus the mowing automation's next start while it is on. Tap **Next run**
on the Hero card to open it.

Set `weather_entity` (or **Weather forecast** in the editor) to a weather entity
with a daily forecast, and days with a planned run and at least a 60% chance of
rain, or a rainy forecast, show the chance and strike the run through as likely
skipped.

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
weather_entity: weather.home
```

## Maintenance

With the Dreame integration, **Mower settings** has a **Maintenance** section
listing each counter the mower reports (blade, cleaning brush, robot maintenance
and edge trimmer) with its remaining life, hours left, and whether it is due or
needs replacing soon. Parts that need attention also show on the settings row.

**Reset** appears next to a part when the integration's matching **Reset …
Maintenance** button is enabled. These buttons are disabled by default; enable
them on the mower's device page in Home Assistant. Reset asks for confirmation
first, because it can't be undone. The **Maintenance due** alert opens this
section. Like the other automatic controls, it is left out when
`controls_mode` is `hidden` or `custom`.

## Recent conditions

When a same-device **Last Mower Notification** sensor exposes a `recent` history,
the card adds a collapsed **Recent conditions** panel in every layout. It shows
up to five faults or warnings with their observation time and recorded active,
cleared, or unknown status. Older integration versions that omit status show
**Current status unknown**. Mower activity does not establish clearance.

Select a **Condition history sensor** in the visual editor if automatic discovery
cannot identify the companion. Turn off **Show recent conditions** to hide it.

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
notification_entity: sensor.my_mower_last_mower_notification
show_recent_conditions: true
```

History remains readable while the mower is offline. The integration owns its
retention and condition state; opening the panel sends no mower command.

## Dashboard composition

In the visual editor, choose **Hero → Hero appearance → Composition → Dashboard**
for a map/media panel beside an on-demand camera and mission totals. On narrow
cards, the panels stack vertically. The existing cinematic composition remains
the default.

Under **Dashboard side panels**, turn off Camera or Mission to give the
remaining content more room. Turn off both for a full-width map. The Camera
tab remains usable when its side panel is hidden.

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
layout: hero
hero_layout: dashboard
hero_default_tab: map
dashboard_panels: [mission] # Optional: show mission beside the map, with camera in its tab
```

Opening the camera keeps the map visible when one is available. Video still
starts only when selected; closing the camera uses the same short reconnection
grace period as the cinematic layout. Mission totals come from the mower, and
the map route shows observed movement—not an inferred cut-area mask.

Set **Hero appearance → Starting tab → Map** in the visual editor, or use
`hero_default_tab: map`, to open either Hero composition on its Map tab. The
card shows Overview if no map is available. Leave the setting on Automatic to
keep the current behavior: the interactive map opens while mowing, and other
states open on Overview.

## Custom Hero background

Select the **Hero** layout to reveal a **Hero appearance** section in the visual
editor. Enter either an HTTPS image URL or a Home Assistant `/local/...` path,
then choose the part of the image that should stay in focus.

For an image stored on your Home Assistant instance:

1. Copy it to `/config/www/mower/my-mower.jpg`.
2. Set **Background image** to `/local/mower/my-mower.jpg`.
3. Choose **Center**, **Left**, **Right**, **Top**, or **Bottom** under
   **Image focus**.

Store personal images outside the installed card directory: Marketplace or
HACS manages that folder and can replace it during an update. Clear
**Background image** to restore the built-in artwork. If a custom image cannot
be loaded, the card also falls back to the built-in artwork automatically.

The equivalent optional YAML is:

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
layout: hero
hero_image: /local/mower/my-mower.jpg
hero_image_position: right
```

## YAML (optional)

The Hero layout keeps mower controls and telemetry together while you choose
Overview, Map, 3D, or Camera. See [maps and video](media.md) for playback behavior
and troubleshooting.

For compatible integrations, this minimal configuration is often enough:

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
layout: hero
```

Use explicit companion entities when your entity names differ from the mower's
object id:

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
name: Backyard mower
layout: hero
map_entity: camera.my_mower_map
map_fit: cover
map_position: right
show_point_cloud: true
camera_entity: camera.my_mower_live_video
status_entity: sensor.my_mower_state_name
battery_entity: sensor.my_mower_battery
progress_entity: sensor.my_mower_runtime_mission_progress
coverage_entity: sensor.my_mower_current_cleaned_area
coverage_total_entity: sensor.my_mower_runtime_total_area
```

Automatic companion discovery can fill most of these entities for compatible
integrations. Existing dashboards keep their current layout unless
`layout: hero` is selected.

The Hero action rail follows `show_default_actions` and
`show_helper_actions`. Both Hero compositions also support configured summary
chips, extra tiles, custom actions, and advanced planning panels. See
[customization](customization.md) for content modes, ordering, visibility, and
appearance settings.

For the traditional map-and-controls layouts, the full configuration remains
available:

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
name: Backyard mower
layout: wide
map_entity: camera.my_mower_map
show_map: true
show_point_cloud: true
status_entity: sensor.my_mower_state_name
battery_entity: sensor.my_mower_battery
progress_entity: sensor.my_mower_runtime_mission_progress
show_default_actions: true
show_helper_actions: true
show_advanced_details: false
actions:
  - type: more-info
    label: Details
tiles:
  - entity: binary_sensor.my_mower_docked
    label: Docked
  - entity: binary_sensor.my_mower_charging
    label: Charging
  - entity: sensor.my_mower_error
    label: Error
```

## Layout Modes

- `default`: balanced layout for most dashboards
- `compact`: tighter spacing for smaller grid cards
- `wide`: puts the map on the left and actions/stats on the right when space allows
- `hero`: image-led overview with live battery, mission, and coverage values;
  Overview, Map, 3D, and Camera views; and a compact primary action rail
- `map`: the garden itself is the control: tap lawns, edges or spots on a drawn
  map, then start exactly those. See [Map layout](#map-layout)
- `tile`: one row like Home Assistant's tile card: the mower's state, progress
  and battery (or the next run, or the reason it isn't mowing) and one button
  to pause or start; tap the tile for the mower's details

### Sizes in a Sections dashboard

The card tells a Sections view its default size, and you can resize it there:

| Layout | Default | Smallest width |
|---|---|---|
| `tile` | half a section, one row | half a section |
| `compact` | full width, height follows content | half a section |
| `default`, `wide`, `hero`, `map` | full width, height follows content | three quarters of a section |

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
layout: tile
```

The older `wide` preset uses a browser-width breakpoint. Use `hero`, `default`,
or `compact` in narrow columns on a wide desktop dashboard until its
container-resizing limitation is addressed.

### Map layout

```yaml
type: custom:lawn-mower-card
entity: lawn_mower.my_mower
layout: map
map_entity: camera.my_mower_map
```

The map shows each lawn with its name, its area and stripes in its saved mowing
direction. Tap lawns to choose them; the main button always names what it will
mow. With nothing chosen it mows the whole garden. **Edges** and **Spots** work
the same way when the mower has them, and a spot always has to be picked.

**Adjust** changes the cutting height and stripe direction. These are the
mower's saved settings, for the whole garden or for one chosen lawn, depending on
the map's preference mode. They stay in place for later and scheduled runs.
**Adjust** is left out when `controls_mode` is `hidden` or `custom`.

While the mower works, the map shows its live position and the route it has
reported as fresh stripes. That is where the mower drove, not a measurement of
the grass it cut. A paused run offers **Continue mowing** before anything new
can be started.

On a phone, one finger scrolls the page past the map; pinch or use **+** to zoom,
then drag to look around. Camera, history and settings sit in the bottom row.
Settings always open in a sheet, so `controls_layout` has no effect here, and the
3D view and header summary belong to the other layouts.

Choosing areas needs a Dreame Lawn Mower integration version that sends garden
shapes. With an older version, or another brand, the layout shows the usual map
picture and Start works as in the other layouts.

With the Dreame integration, completed runtime mission and area values remain
available after docking. The Hero layout labels those values `Last mission` and
`Last coverage`, then switches back to live labels when the next mowing session
starts. Other integrations can opt into the same presentation by exposing
`cached: true` on their progress or coverage entity attributes.

## Header Summary

The card builds header summary chips from the best information it can find.

By default it will try to use:

- battery from the configured battery entity or mower attributes
- runtime mission progress
- current and total area coverage
- an active rain delay
- active error information

You can also add explicit `summary_entities` when you want tighter control over
what appears in the header.
