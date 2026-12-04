# Seashop maintenance requirements

This project tracks Anime Adventures. Preserve its existing API, real account values, name masking, traits, duplicates, and inventory/round separation.

- Keep the dark Seashop visual identity with cyan gems, gold currency, violet waves, illustrated resource badges, and responsive battle squad cards. RollinShop is a visual reference only; do not copy its branding or page verbatim.
- Never restrict unit images to a short hardcoded allowlist. Match exact definition IDs first, then exact normalized names. `unit-names.js` maps internal definition IDs from the snapshot; live imported IDs must work without editing this mapping.
- Prefer newly captured artwork, then verified Wiki images. Leave a clear unavailable state for missing images; do not substitute a different unit or evolution, and do not restore old bad crops or the cyan dummy.
- `wiki-images.js` is a separate fallback catalogue. Preserve it and `wiki-sources.json` when applying game exports or replacing `game-images.js`.
- Unit captures use the face decal/head orientation, upper body framing, texture preloading, and balanced lighting. Keep rotation overrides persistent across sessions and include `frontSource` in coverage reports.
- Do not claim that all images exist or that live Roblox rendering was tested unless verified. Check every locally referenced asset, image fallbacks, mobile overflow, and existing tracker/API behavior.
- Update version labels and cache query values together. Root Directory remains `seashop-vercel-v3`.

- The capture helper must allow either start order; Lua waits for the helper only when a capture is needed. Accept executor workspace, Seashop_Targeted_Paths, and PNG_Checked without nesting the export path twice; create the capture folder if needed. Never discard a pending unacknowledged Lua job when starting the watcher.
- Item and unit rarity are separate from trait rarity. Apply Rare blue, Epic purple, Legendary gold, Mythic animated rainbow, Secret red, and Exclusive pink. Honor reduced motion. Show Limited and Shiny only from known definition/instance metadata.
- Preserve rarity and Limited through Tracker, API, export manifests, Apply, and the browser. Live values (including explicit limited=false) override historical metadata; unknown metadata stays neutral. Do not interpret definition.shiny=true as ownership of a shiny unit.

- Use session nonce challenge/reply for the Lua/helper connection, not wall-clock heartbeat age. Show matching 8-character link codes in Lua and Python. Missing/stopped helpers wait and resume; only explicit cancellation shows STOPPED. Closing/replacing the Lua UI must cancel its old workers and prevent stale report writes.

- Keep all imported artwork and artwork-import-report.json in every future release ZIP. Assets are bundled with this project; users do not need to re-import after a website update. Normalize new artwork with prepare_artwork from the helper, preserving aspect ratios and rejecting isolated capture specks. Preserve artwork-review.json preferences for the same render version.
- Show trait badges only on equipped team cards, pinned to the upper-right; inventory unit cards retain quantity and no trait overlay. Do not apply a global CSS brightness filter to every portrait.

- Skin items must resolve their usage.skin_id to an exact skin rig or a loaded Inventory > Skins view; never substitute the base unit. Support both Models directly inside ViewportFrame and WorldModel wrappers, rich-text/line-wrapped labels, and exact item ID attributes. Keep portrait=true and skinId in export manifests. Save skins only must preserve prior images and non-selected export states.

- When comparing a reference tracker, trace AA-specific inputs through normalization and the posted payload to rendering. Verify reward variants, false victory, missing data, event/UI duplicates, and distinct item/unit artwork namespaces. A stage image ID does not establish the origin of inventory portraits.

- Render catalogue portraits for units and skins in an isolated ViewportFrame with neutral ambient and key lighting. Keep world-stage lighting for non-portrait effects that need it. A model containing particles must not switch a portrait to the live game scene, where ambient lighting and color grading can make it dark or purple. Re-capture old world-stage portraits before reusing them. Verify Spirit Reaper (Masked) and both Summer skins before exporting a full batch when the renderer changes.

- Treat new dashboard metrics as designed cards. Give each metric a clear icon, readable value, and semantic accent color. Keep player level cyan and Battle Pass gold, and check the cards at narrow widths.

- Tracker features must use real, verified game data and run with game menus closed. For Anime Adventures daily quests, use the ORIONS D71 schema at `session.profile_data.quest_handler.quests`. Display unavailable fields honestly. Keep daily quests separate from the Daily Challenge clear state and require evidence for each.
