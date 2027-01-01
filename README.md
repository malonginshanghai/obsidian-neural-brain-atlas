# Neural Brain Atlas

Turn your Obsidian vault into a glowing, firing **3D brain**.

Neural Brain Atlas maps every note in your vault to a functional brain region, places the knowledge points inside a 3D brain volume, connects them as a neural network, and animates electrical pulses traveling along the synapses — while live vault metrics are displayed in panels on the left and right.

![Overview](docs/screenshots/overview.jpg)

## Features

- **3D holographic brain shell** — the cortex outline, ribbed wireframe slices, cerebellum ellipsoid and brainstem tube are projected through the same 3D camera as the neurons, so the entire shell rotates and tilts with the knowledge cloud.
- **Automatic functional regions** — notes are classified by their tags, titles and paths into 8 functional areas: Prefrontal Cortex, Motor Cortex, Parietal Lobe, Temporal Lobe, Occipital Lobe, Limbic System, Cerebellum and Brainstem.
- **3D neural network** — explicit `[[wikilinks]]` become curved synapses; optional co-activation links connect notes sharing a tag. Everything is rendered with real 3D projection: depth-sorted layers, perspective scaling, depth fog and bloom.
- **Firing pulses** — action potentials travel along synapses with glowing trails, trigger node flashes, ripple rings and branching chain reactions. A random region bursts into activity every few seconds.
- **3D interaction** — drag to orbit the whole 3D brain (shell and neuron cloud rotate together), `Shift` + drag (or right-drag) to pan, scroll to zoom.
- **Left panel — vault vitals** — notes, synapses, tags, average connections, isolated neurons, link coverage, live firing telemetry, region distribution with counts, top tags.
- **Right panel — insights & details** — top hubs, recently updated notes, network topology; click any neuron or region to inspect inbound/outbound/co-activation synapses, tags, word count and jump straight to the note.
- **8 interface languages** — 简体中文, English, 日本語, 한국어, Español, Français, Deutsch and Русский. Pick a language in settings or follow Obsidian's language automatically; switching applies instantly to panels, tooltips, notifications, commands and 3D canvas labels.
- **7 color themes** — Deep Space Blue (default), Aurora Teal, Nebula Violet, Ember Amber, Crimson Flare, Glacier Ice and **New Year 2027**. Each theme recolors the interface, 3D brain shell, neuron glow, region palette and panels. Pick one in settings or click the palette icon in the top bar to cycle themes live.
- **New Year 2027 festive theme** — Chinese lacquer-red and gilded gold palette with a gold-gradient top line, a localized "Happy New Year 2027" badge in the top bar, a gold-on-vermilion 3D brain shell and live fireworks, drifting gold dust and warm sparkles painted behind the neuron cloud. The fireworks only run while this theme is active.
- **Search, filter, live rebuild** — search notes or tags to highlight matches; click a region to focus it; the atlas rebuilds incrementally about a second after your vault changes.

![Rotated 3D view](docs/screenshots/rotated-3d.jpg)

## Controls

| Action | Result |
| --- | --- |
| Drag on canvas | Orbit the whole 3D brain — shell and neuron cloud rotate together |
| `Shift` + drag / right-drag | Pan the view |
| Mouse wheel | Zoom |
| Hover a neuron | Tooltip and highlight of its synapses |
| Single click | Select neuron — details in the right panel |
| Double click | Open the note |
| Click a region row (left) | Region profile |
| `全览` button | Reset 3D camera and fit the whole brain |
| `放电` button | Toggle firing animation |
| Palette icon (top bar) | Cycle through the 7 color themes |
| Search box | Highlight matching notes/tags, `Enter` selects the best match |

![Node detail](docs/screenshots/node-detail.jpg)

## How it works

1. **Data** — reads `metadataCache.resolvedLinks`, tags, titles and file stats through Obsidian's public API.
2. **Classification** — weighted tag scoring (`src/10_regions.js`) assigns each note to one primary region and an optional secondary region.
3. **3D layout** — golden-angle spiral inside each region's ellipse plus a deterministic depth inside the brain volume (`src/30_layout.js`).
4. **Rendering** — static layer is rendered off-screen only when data, camera or zoom changes (≈ 8–11 ms for 2,400 nodes / 16,500 synapses); animated pulses, flashes and rings run at 60 fps on a separate pass (`src/40_canvas.js`).

![Zoomed detail](docs/screenshots/zoomed.jpg)

## Settings

- **Interface language** — Auto (follow Obsidian), 简体中文, English, 日本語, 한국어, Español, Français, Deutsch, Русский
- **Color theme** — Deep Space Blue, Aurora Teal, Nebula Violet, Ember Amber, Crimson Flare, Glacier Ice, New Year 2027
- **Firing rate** (0–40 pulses per second)
- **Enable firing animation**
- **Show region labels**
- **Co-activation links** for notes sharing a tag (max 3 per note)
- **Synapse brightness**
- **Excluded folders**
- **Auto-open on startup**
- **Rescan vault**

## Installation

### From the Community Plugins browser (after approval)

*Settings → Community plugins → Browse → search for "Neural Brain Atlas" → Install → Enable.*

### Manual installation

Copy `main.js`, `manifest.json` and `styles.css` from the release matching your `manifest.json` version into:

```
<your-vault>/.obsidian/plugins/neural-brain-graph/
```

Then enable **Neural Brain Atlas** in *Settings → Community plugins*. The atlas opens automatically on startup, or use the brain ribbon icon / command **Open Neural Brain Atlas**.

## Compatibility & performance

- Desktop only (uses Canvas 2D and `ResizeObserver`).
- Tested with Obsidian 1.15.1; minimum app version 1.5.0.
- Designed for vaults with thousands of notes; the atlas caps rendering at 4,000 notes by default and uses depth-banded batching.

## Development

The plugin is dependency-free CommonJS. Sources live in `src/`, concatenated into `main.js`:

```bash
./build.sh                    # concatenate src/*.js → main.js + syntax check
node --test tools/classification.test.cjs        # five synthetic title fixtures; no vault required
node tools/make-sample-vault.js                 # synthetic demo vault (630 notes)
node tools/build-demo.js "$(pwd)/demo/sample-vault"   # build offline fixture
/usr/local/bin/python3 tools/screenshot.py      # offline visual check
/usr/local/bin/python3 tools/interact_test.py   # interaction regression
/usr/local/bin/python3 tools/i18n_test.py       # language switching regression (all 8 locales)
/usr/local/bin/python3 tools/theme_test.py      # color theme regression (all 7 themes, incl. New Year 2027 fireworks + badge)
```

## License

[MIT](LICENSE)
