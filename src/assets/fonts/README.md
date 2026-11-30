# Fonts

Self-hosted Google Fonts (Inter, JetBrains Mono, Fraunces and Caveat) under
the SIL Open Font License 1.1. Each `*.woff2` file is the variable font for one unicode
subset, exactly as Google serves it to desktop Chrome on macOS.

Do not edit these files or `src/fonts.css` by hand. Change `FONTS` in
`scripts/self-host-fonts.mjs` and run `npm run fonts`; it downloads the files, rewrites
`src/fonts.css` and removes files that are no longer listed.

`index.html` preloads `inter-latin.woff2` (body text) and `fraunces-latin.woff2`
(headings), the fonts used above the fold on the landing page. Caveat, used for small
handwritten accents, is left to load on demand.
