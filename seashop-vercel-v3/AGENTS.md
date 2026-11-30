# Seashop maintenance requirements

This project tracks Anime Adventures. Preserve its existing API, real account values, name masking, traits, duplicates, and inventory/round separation.

- Keep the dark Seashop visual identity with cyan gems, gold currency, violet waves, illustrated resource badges, and responsive battle squad cards. RollinShop is a visual reference only; do not copy its branding or page verbatim.
- Never restrict unit images to a short hardcoded allowlist. Match exact definition IDs first, then exact normalized names. `unit-names.js` maps internal definition IDs from the snapshot; live imported IDs must work without editing this mapping.
- Prefer newly captured artwork, then verified Wiki images. Leave a clear unavailable state for missing images; do not substitute a different unit or evolution, and do not restore old bad crops or the cyan dummy.
- `wiki-images.js` is a separate fallback catalogue. Preserve it and `wiki-sources.json` when applying game exports or replacing `game-images.js`.
- Unit captures use the face decal/head orientation, upper body framing, texture preloading, and balanced lighting. Keep rotation overrides persistent across sessions and include `frontSource` in coverage reports.
- Do not claim that all images exist or that live Roblox rendering was tested unless verified. Check every locally referenced asset, image fallbacks, mobile overflow, and existing tracker/API behavior.
- Update version labels and cache query values together. Root Directory remains `seashop-vercel-v3`.

- The capture helper must open and watch before Lua starts. Accept executor workspace, Seashop_Targeted_Paths, and PNG_Checked without nesting the export path twice; create the capture folder if needed. Never discard a pending unacknowledged Lua job when starting the watcher.
- Item and unit rarity are separate from trait rarity. Apply Rare blue, Epic purple, Legendary gold, Mythic animated rainbow, Secret red, and Exclusive pink. Honor reduced motion. Show Limited and Shiny only from known definition/instance metadata.
- Preserve rarity and Limited through Tracker, API, export manifests, Apply, and the browser. Live values (including explicit limited=false) override historical metadata; unknown metadata stays neutral. Do not interpret definition.shiny=true as ownership of a shiny unit.
