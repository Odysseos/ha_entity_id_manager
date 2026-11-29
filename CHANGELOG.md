# Changelog

## 0.15.11

- Show pending renames in a virtual area/device/entity tree using the editor's hierarchy and sorting, keeping only pending entities and their required ancestors.
- Select available descendants per branch with partial-selection indicators and branch counts; retain global selection, conflict blocking, statistics and the full HA backup option.
- Keep selection in a nonvisual model across collapsed/offscreen rows and submit selected entities in tree order. Keep the preview window stable when branches collapse.
- Reload metadata on every preview, clear selection on reopen, preserve it on apply errors, and cover 5000 pending renames, keyboard navigation and mobile bounds in a dedicated browser suite added to CI.

## 0.15.10

- Copy an area's effective ID segment and a device's area/device ID prefix from the editor, using drafts and default substitutions without saving or renaming.
- Show the copied value before the action; disable copying invalid segments and handle devices without an area.
- Keep entity copying tied to the existing full entity_id. Clear feedback on value/selection changes and ignore delayed clipboard responses for outdated prefixes.
- Cover actual clipboard contents, fallback copying, neutral feedback, defaults and delayed completions in browser regressions.

## 0.15.9

- Stop creating a text entity for every saved area, device and entity segment.
- Remove this config entry's legacy text mirrors from the entity registry and live states on successful setup, including renamed, disabled and orphaned mirrors.
- Keep saved mappings, reviewed objects, fallback segments, original entities and the editor unchanged. No integration removal or manual storage editing is required.
- Cover selective cleanup, saved-data preservation, editor saves, repeated loading and failed setup with real Home Assistant registries.

## 0.15.8

- Explicitly clear a nonempty search on Escape and update the tree without closing the editor or losing drafts, independently of the browser's native search behavior.
- Preserve normal dialog cancellation when the search is already empty. Navigation buttons and their behavior are unchanged from 0.15.7.

## 0.15.7

- Navigate every matching object while searching, including configured and explicitly omitted segments, respecting the current filter and skipping context-only ancestors.
- Label navigation buttons as previous/next result during search; restore unset-only navigation when the query is cleared.
- Support Enter and Shift+Enter in the search field without moving keyboard focus away from it; stop at result boundaries.
- Reproduce the disabled next button for configured matches in a browser regression and cover filtering, omission, empty results and keyboard navigation.

## 0.15.6

- Copy each selected entity's current ID with a real clipboard fallback for local HTTP and denied Clipboard API writes.
- Show copy feedback in a separate neutral status and clear it on selection changes, close and reopen; discard late feedback from previous requests.
- Align the first unset object to the top of the tree on cold and repeated openings; explicit omission remains set and is skipped.
- Synchronize the frontend module version with the integration release and add a regression check to prevent stale browser modules.
- Add browser regressions for actual clipboard contents, failures, delayed completions, feedback color and initial positioning.

## 0.15.5

- Pin the editor CI runner to Ubuntu 24.04, supported by Playwright 1.51.1, instead of the moving ubuntu-latest label.
- Fix reference preparation when the person integration uses PersonData on newer Home Assistant versions; retain legacy tuple support.
- Report preparation failures before any rename and expose unexpected apply exception details instead of Unknown error, retaining full tracebacks in the HA log.
- Test both person data layouts, reference apply/rollback, and failure reporting before mutations.

## 0.15.4

- Fix editor loading on Home Assistant 2026.11 after removal of async_get_unprefixed_name.
- Use RegistryEntry.entity_name when available and retain the legacy name API for older HA versions.
- Cover editor loading without the removed API, custom entity names, unnamed entities and the legacy path.

## 0.15.3

- Migrate explicit YaHA YAML references through includes and reload YaHA after changes.
- Migrate YaHA masks per rule, fall back to explicit IDs, and record each mask search in the rename log.

## 0.15.0

- Persist reviewed object registry IDs when confirming, including unchanged and filtered objects from the opened snapshot.
- Mark newly discovered objects with a green stripe and New badge, preserving the ID column alignment.
- Allow review-only confirmations and preserve review state on cancellation or failed saves.
- Keep first-unset selection and navigation strictly in tree order without prioritizing new objects.

## 0.14.0

- Offer a standard Home Assistant backup before manual rename, enabled by default.
- Include configuration, registries, database and, on supervised installations, all apps and additional folders.
- Wait for backup completion and stop without renaming on failure; revalidate the preview afterwards.
- Store backups in the standard local HA backup location using configured backup encryption.

## 0.13.0

- Give the same-name segment action its own row and a complete label.
- Navigate between unset segments within the current search/filter from controls below the tree.
- Add select-all, clear-selection, partial selection and totals to the rename preview; exclude conflicts.

## 0.12.1

- Open the editor at the first object with an unset segment in tree order, selecting and revealing it.
- Treat explicit omission as set; retain normal initial selection when every segment is set.

## 0.12.0

- Fill entity segments from current entity IDs, removing exact prefixes derived from current parent names.
- Support domain removal, longest area/device prefixes and explicit omission when no own segment remains.
- Keep extraction independent of saved parent overrides and drafts; wrap action buttons on narrow screens.

## 0.11.1

- Count and fill unset same-name segments even when their current full entity IDs already match generated IDs.
- Continue excluding explicitly matching saved or draft segments; keep rename plan counts independent.

## 0.11.0

- Mark unset segments for all object types with a left-edge stripe and a localized Not set chip.
- Add missing-segment, pending rename, saved rename and session draft filters with live counts.
- Fill segments from generator defaults without saving or renaming; preserve virtual tree rendering.

## 0.10.1

- Display special ID values in angle brackets: omitted segments and localized area/device ID placeholders.
- Use uppercase ID consistently in interface labels.

## 0.10.0

- Suggest omitting the own ID segment for primary device entities marked with has_entity_name and no original_name.
- Check the proposed ID against current entities and draft targets before offering the action; preserve existing segment choices.
- Apply accepted suggestions only to editor drafts and cover eligibility, collisions and acceptance in tests.

## 0.9.0

- Use “ID segment” consistently in the editor, translations, documentation, code and API fields while preserving saved mappings and entity identities.
- Place the omission checkbox beside the segment heading with matching typography and baseline alignment.
- Let heading and action rows wrap on narrow screens without horizontal scrollbars.

## 0.8.0

- Add an entity-only option to omit its own ID segment while keeping empty fields as automatic fallbacks.
- Keep the field editable and disable omission on typing or paste; restore the previous value when toggled off.
- Show omission chips and resulting entity IDs, support bulk copying, and validate collisions and empty results.
- Cover omission, draft reset, focus/input behavior and persistence in model, browser and Home Assistant tests.

## 0.7.3

- Show a bulk-operation result and its undo control only for the object that started the operation; preserve both when navigating away and back.
- Add a browser regression check for switching selection after bulk changes and undo.

## 0.7.2

- Exclude same-name targets whose full entity IDs already match the proposed naming, even without saved ID-segment overrides.
- Evaluate device targets against their child entities, including parent and entity drafts.
- Add a regression test reproducing the incorrect count in 0.7.1.

## 0.7.1

- Count only same-name objects whose ID segment would actually change, using current drafts as well as saved values.
- Show separate counts for unset-only and replace-all operations, and disable operations with no changes.
- Add model and browser regression checks for bulk-operation counts.

## 0.7.0

- Update entity references when applying renames: active YAML includes, automation and template blueprints, Jinja files, Lovelace dashboards, integration data/options and subentries.
- Update area sensor selections, person device trackers and energy preferences through Home Assistant APIs.
- Preserve YAML formatting and object identities, check configuration before renaming, and reload affected configuration.
- Back up changed configuration and roll back renames and reference updates on failure; report components requiring a restart.
- Add reference replacement, transaction rollback and real automation/script reload tests.

## 0.6.2

- Separate the DOM-free tree model from the virtual viewport renderer.
- Update the model synchronously when drafts change, including offscreen rows.
- Create DOM nodes only for rows intersecting the viewport; recycle visible nodes and discard offscreen nodes during scrolling.
- Index object names for bulk operations and avoid scanning all tree rows on each keystroke.
- Test viewport bounds, offscreen edits and typing with 5,000 entities.

## 0.6.1

- Update only affected tree rows while editing ID segments instead of rebuilding the whole tree on each keystroke and conflict response.
- Index parent conflicts once per check result instead of repeatedly scanning all entities for each parent.
- Debounce tree search and preserve existing tree nodes and scroll position during editing.
- Add a browser regression check for typing with 5,000 entities.

## 0.6.0

- Replace separate area, device and entity tabs with one hierarchical tree and a persistent editor.
- Separate branch expansion from object selection and preserve drafts while navigating.
- Keep ancestor context in search and conflict filters, with unassigned objects grouped last.
- Stack the tree above the editor on narrow screens.

## 0.5.0

- Copy ID segments to devices or entities with the same own name across areas and devices.
- Choose between filling unset segments and replacing all matching segments when different values exist.
- Stage bulk edits as drafts, recalculate conflicts and allow undo without overwriting later manual edits.

## 0.4.6

- Give the editor and preview actions matching filled buttons, arranged side by side.

## 0.4.5

- Further compact object rows and reduce the desktop editor height to 80% of the viewport.

## 0.4.4

- Reduce vertical spacing and padding in selected objects and picker rows.
- Keep the compact selected-object height constant across tabs.

## 0.4.3

- Fix editor dialog dimensions and control row positions across tabs.
- Reserve a constant selected-object height and keep the footer in place.
- Scroll details inside the remaining middle region.

## 0.4.2

- Place explicit list filters above the object picker with separate all-conflict and parent-conflict counts.
- Switch directly between all objects, all conflicts and parent-scoped conflicts.
- Keep details links inside the selected row bounds.

## 0.4.1

- Replace parent conflict details with a count and navigation to affected child entities.
- Limit selected entity conflict details to three matches, with expandable scrolling for longer lists.

## 0.4.0

- Check draft mappings for final entity ID conflicts using the same backend naming rules as rename previews, without saving drafts.
- Mark conflicting entities and their parent devices and areas, show conflict details, and filter affected objects.
- Show the current full entity ID on a third line and provide a copy action.
- Preserve the ability to save incomplete mappings while preventing conflicting renames.

## 0.3.12

- Compare area, device and entity names separately so parent ordering matches across tabs regardless of path separators.

## 0.3.11

- Fall back to the effective area name normalized by Home Assistant when no area ID override is set.
- Keep entities without any explicit mapping outside rename plans.

## 0.3.10

- Sort objects by display name and context, independently of saved mappings and drafts.
- Keep devices and entities without an area last.
- Remove saved-mapping priority from fallback options selectors.

## 0.3.9

- Apply parent prefix backgrounds to individual segments, preventing yellow edges around green draft values.

## 0.3.8

- Highlight draft parent ID segments in green within the shared prefix, including placeholders for pending removals.
- Keep unchanged parent segments yellow and omit removed old values from the prefix.

## 0.3.7

- Keep area names and ID segments on one line in both picker views.
- Use the same two-row grid for device and entity list items and the selected object.
- Remove trailing slashes from parent ID prefixes.

## 0.3.6

- Align parent ID prefixes with object names and editable ID segments with descriptions in two rows.

## 0.3.5

- Include integration names in device and entity descriptions.
- Show a shared pale-yellow area/device prefix before each object’s editable ID segment.
- Use parent drafts in the prefix and placeholders for unassigned parent ID segments.

## 0.3.4

- Give unchanged ID chips a subtle accent background so they remain visible on highlighted rows, without borders.

## 0.3.3

- Use the same area-aware sorting for devices and entities, with unassigned objects last.
- Show device model and manufacturer below the name.
- Show the original entity parameter name below the name and include descriptions in search.

## 0.3.2

- Sort devices without an area after all devices assigned to areas.
- Add native links to area, device and entity details in the picker and selected object.
- Open details in a new tab to preserve unsaved editor drafts.

## 0.3.1

- Add icons to object selection rows and the selected object.
- Show devices with their area and entities with their area and device.
- Search entity IDs as well as object names and context paths.
- Install the Home Assistant frontend explicitly for CI tests and configure fixture loop scope.

## 0.3.0

- Open the editor directly when navigating from the integration settings gear.
- Add rename previews, selective application and automatic naming settings to the management page.
- Validate preview rows against current registry state before applying changes.

## 0.2.2

- Display object selection above dialog boundaries using a top-layer popover.
- Adapt list height and opening direction to the available viewport space.
- Keep the search field visible while scrolling long object lists.

## 0.2.1

- Show saved, changed and removed ID segments with neutral, green and red chips without captions.
- Add searchable object selection and keyboard navigation.
- Fix spacing between the search field and the first object row.

## 0.2.0

- Add an admin editor with object selection and inline ID-segment editing.
- Keep drafts across objects and tabs; show saved and draft values as neutral, red and green ID chips without captions.
- Add a searchable object picker with keyboard navigation and diff styling for replacements and removals.
- Add per-object Clear and Reset changes controls, batch confirmation and full cancellation.
- Validate all changes before one configuration write and reject stale editor sessions.
- Add browser interaction tests and backend authorization and batch validation tests.

## 0.1.1

- Expose saved ID segments as editable text entities under the integration.
- Show configured segments in object selectors and list configured objects first.
- Exclude configuration text entities from rename operations.

## 0.1.0

- Add independent area, device and entity ID segments through integration options.
- Add selective rename previews, collision checks and stale-preview validation.
- Preserve display names, registry identities and disabled states.
- Add optional automatic naming for newly registered entities.
- Add HACS installation metadata, Russian and English forms, and automated checks.
