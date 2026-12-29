# Motiva — Switchback V2

Refined vector identity based on the selected Switchback concept. The custom first "m" is identical geometry in the wordmark and all monograms; o, t, i, v and single-storey a are outlined paths. No font dependency. Approved as Motiva’s official visual identity on 26 December 2026 (user-approved Switchback V2). Not yet installed in the application. Production integration and trademark clearance remain separate.

## Palette

| Role | Hex |
| --- | --- |
| Light mode wordmark / primary app background | #173C53 |
| Dark mode wordmark / primary app mark | #FFFFFF |
| Light canvas | #F3F5F6 |
| Dark canvas | #12181E |
| Optional dark icon tile | #26333D |
| Optional dark icon mark | #8ABFCC |

## Asset selection

- Light surface: `wordmark-light.svg` / `monogram-light.svg`.
- Dark surface: `wordmark-dark.svg` / `monogram-dark.svg`.
- For PNG-only use: corresponding transparent wordmark PNG.
- Monochrome print: `wordmark-monochrome.svg`.
- Browser tab: `favicon.svg` with prefers-color-scheme and `favicon.ico` as legacy light fallback. Transparent PNG versions are available at 16, 32 and 48 pixels for both themes.
- PWA primary: `icon-192.png` and `icon-512.png` (solid petrol blue / white mark). Maskable alternatives: `icon-maskable-192.png` and `icon-maskable-512.png`. Keep icon backgrounds square in source; OS masks apply corner styles. Optional dark icons are supplied, but installed PWA icon theme behavior depends on platform; do not promise automatic switching.
- `switchback-light-dark-proof.png`: exact raster rendering of wordmark and symbol, visual comparison of the two app icon colorways, plus favicon samples left-to-right (16, 32, 48 px canvas sizes) in each half.

## Usage

Keep the mark's proportions and original path intact; scale uniformly. Keep at least one main stem width as external clear space around wordmark, excluding its built-in SVG crop margin. For small canvases use the monogram rather than the full wordmark. Recommended starting minimum wordmark display width 120 CSS px (recheck per context); favicon uses standalone mark. Do not add outlines, gradients, glows, skewing, or another M in front of "motiva".

The maskable icon's entire geometry lies within a centered circle of radius 40% of the icon canvas. Final browser, home-screen masking, and contrast in actual UI should be checked after integration. No trademark clearance performed.

## Rebuild without additional dependencies

`node brand/motiva-v2/build-assets.mjs` regenerates the SVG, PNG, ICO and proof files from one set of custom vector paths.
