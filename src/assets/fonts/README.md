# Fonts

Inter, JetBrains Mono and Outfit are self-hosted from Google Fonts (Inter v20,
JetBrains Mono v24, Outfit v15) under the SIL Open Font License 1.1. Each
`*.woff2` file is the variable font for one unicode subset, exactly as Google
serves it. `src/fonts.css` declares them, and `index.html` preloads
`inter-latin.woff2` and `outfit-latin.woff2`.

To update, fetch
`https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=JetBrains+Mono:wght@400..600&family=Outfit:wght@700&display=swap`
with a current browser user agent, replace the files, and copy the new
`unicode-range` values into `src/fonts.css`.
