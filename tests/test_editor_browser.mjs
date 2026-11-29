import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const source = await readFile(
  new URL(
    "../custom_components/entity_id_manager/www/editor.js",
    import.meta.url,
  ),
  "utf8",
);
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("http://editor.test/**", (route) => {
    if (new URL(route.request().url()).pathname === "/editor.js")
      return route.fulfill({ contentType: "text/javascript", body: source });
    return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="ru"><meta charset="UTF-8"><body style="margin:0;--primary-text-color:#222;--primary-color:#009fbd;--primary-background-color:#fafafa;--card-background-color:white;--secondary-background-color:#f1f1f1"><entity-id-manager-panel></entity-id-manager-panel><script type="module">
    import '/editor.js';
    const snapshot={revision:'r1',mappings:{areas:{a:'living_room'},devices:{d:'neptun',unassigned:'controller'},entities:{}},objects:{areas:[{id:'a',name:'Гостиная'},{id:'b',name:'Ванная'}],devices:[{id:'unassigned',name:'Адаптер',area_name:null},{id:'d',name:'Нептун',area_id:'b',area_name:'Ванная',description:'Model X · Vendor'}],entities:[{id:'no_area',name:'Адаптер',entity_id:'sensor.no_area',area_name:null},{id:'e',description:'Temperature parameter',name:'Температура',entity_id:'sensor.test',area_id:'a',device_id:'d',area_name:'Кухня',device_name:'Мультисенсор'}]}};
    window.test={snapshot,calls:[],fail:false};
    document.querySelector('entity-id-manager-panel').hass={locale:{language:'ru'},callWS:async(msg)=>{
      if(msg.type.endsWith('/get'))return structuredClone(window.test.snapshot);
      if(msg.type.endsWith('/check'))return window.test.conflicts || {};
      if(msg.type.endsWith('/recommend_omit'))return {target:'sensor.living_room_neptun'};
      window.test.calls.push(structuredClone(msg));
      if(msg.type==='entity_id_manager/automatic'){snapshot.auto_new=msg.enabled;return {auto_new:msg.enabled};}
      if(msg.type==='entity_id_manager/preview')return [{registry_id:'valid2',old:'sensor.old2',new:'sensor.next2',conflict:''},{registry_id:'valid',old:'sensor.old',new:'sensor.next',conflict:''},{registry_id:'blocked',old:'sensor.other',new:'sensor.taken',conflict:'occupied'}];
      if(msg.type==='entity_id_manager/apply')return {count:msg.rows.length};
      if(window.test.fail)throw {code:'stale_editor'};
      for(const[k,v]of Object.entries(msg.changes))for(const[id,segment]of Object.entries(v)){if(segment)window.test.snapshot.mappings[k][id]=segment;else delete window.test.snapshot.mappings[k][id];}
      if(msg.reviewed)window.test.snapshot.reviewed=structuredClone(msg.reviewed);window.test.snapshot.revision='r2';return structuredClone(window.test.snapshot);
    }};
    </script></body></html>`,
    });
  });

  await page.goto("http://editor.test/");
  await page.evaluate(() => {
    window.test.snapshot.objects.entities.find(object => object.id === 'e').omit_candidate = true;
    window.test.snapshot.objects.entities.find(object => object.id === 'e').default_segment = 'temperatura';
    window.test.snapshot.objects.areas.find(object => object.id === 'b').default_segment = 'vannaya';
    window.test.snapshot.objects.entities.push({
      id: "e2",
      name: "Температура",
      entity_id: "sensor.second",
      area_id: "b",
      device_id: "d",
      area_name: "Ванная",
      device_name: "Нептун",
    });
    window.test.snapshot.mappings.entities.e2 = "previous";
  });
  const q = (s) => page.locator(`entity-id-manager-panel ${s}`);
  const select = async (kind, id) => {
    await page
      .locator("entity-id-manager-panel")
      .evaluate((panel, { kind, id }) => panel.revealTreeObject(kind, id), {
        kind,
        id,
      });
    await q(`.tree-select[data-kind-id="${kind}"][data-object-id="${id}"]`)
      .first()
      .click();
  };
  await q("#open").click();
  await q("#editor-dialog").waitFor({ state: "visible" });
  const initialSelection = await page.locator('entity-id-manager-panel').evaluate(panel => ({
    kind: panel.kind, id: panel.selected[panel.kind],
  }));
  assert.deepEqual(initialSelection, {kind: 'areas', id: 'b'});
  assert.equal(await q('.tree-select[data-kind-id="areas"][data-object-id="b"]').evaluate(node => node.closest('[role="treeitem"]').getAttribute('aria-selected')), 'true');
  assert.equal(await q(".tabs").count(), 0);
  assert.equal(await q('#editor-dialog [role="tree"]').count(), 1);
  assert.equal(await q('#missing-prev').isDisabled(), true);
  await q('#missing-next').click();
  assert.equal(await page.locator('entity-id-manager-panel').evaluate(panel => panel.selected[panel.kind]), 'e');
  await q('#missing-prev').click();
  assert.equal(await page.locator('entity-id-manager-panel').evaluate(panel => panel.selected[panel.kind]), 'b');
  // Hidden on areas; verify the permanent row after choosing an entity below.
  const layout = () => q("#editor-dialog").boundingBox();
  const initial = await layout();
  await select("entities", "e");
  assert.equal(await q('#object .id-missing').textContent(), 'Не задан');
  assert.match(await q('#bulk-copy').textContent(), /Применить сегмент к одноимённым объектам/);
  const bulkRect = await q('#bulk-copy').boundingBox(), toolsRect = await q('.tools').boundingBox();
  assert.ok(bulkRect.y >= toolsRect.y + toolsRect.height);
  const navBounds = await q('.missing-navigation').boundingBox(), treeBounds = await q('.tree-pane').boundingBox();
  assert.ok(Math.abs(navBounds.x + navBounds.width - treeBounds.x - treeBounds.width) < 2);

  assert.ok(await q('.virtual-tree-item.missing-segment').count() > 0);
  const extraction = async (entityId, device, suffix) => {
    await page.locator('entity-id-manager-panel').evaluate((panel, values) => {
      const entity = panel.store.byId.entities.get('e');
      entity.entity_id = values.entityId;
      entity.default_segments = {area: 'kids_room', device: values.device, suffix: 'translated_name'};
      panel.refresh();
    }, {entityId, device});
    await q('#from-current-id').click();
    assert.equal(await q('#segment').inputValue(), suffix === '-' ? '' : suffix);
    assert.equal(await q('#omit-segment').isChecked(), suffix === '-');
  };
  await extraction('binary_sensor.carbon_connectivity', 'carbon', 'connectivity');
  await extraction('sensor.samsung_m2020_series_uptime', 'samsung_m2020_series', 'uptime');
  await extraction('sensor.samsung_m2020_series', 'samsung_m2020_series', '-');
  await extraction('sensor.samsung_m2020_series_uptime', 'samsung_m2020_series', 'uptime');
  await page.locator('entity-id-manager-panel').evaluate(panel => {
    const entity = panel.store.byId.entities.get('e');
    entity.entity_id = 'sensor.test';
    delete entity.default_segments;
    panel.refresh();
  });
  await q('#reset').click();
  await q('#from-name').click();
  assert.equal(await q('#segment').inputValue(), 'temperatura');
  assert.equal(await q('#omit-segment').isChecked(), false);
  assert.equal(await q('#object .id-missing').count(), 0);
  await q('#filter-draft').click();
  assert.ok((await q('#filter-draft').textContent()).includes('(1)'));
  assert.equal(await q('.tree-select[data-kind-id="entities"]').count(), 1);
  await q('#reset').click();
  assert.ok((await q('#filter-draft').textContent()).includes('(0)'));
  assert.equal(await q('.tree-select').count(), 0);
  await q('#filter-all').click();
  await q("#omit-suggestion").waitFor({state: "visible"});
  assert.equal(await q("#omit-segment").isChecked(), false);
  await q("#omit-accept").click();
  assert.equal(await q("#omit-segment").isChecked(), true);
  assert.equal(await q("#object .object-own .id-chip").textContent(), "<без сегмента>");
  assert.equal(await q("#omit-suggestion").isVisible(), false);
  assert.equal(await page.evaluate(() => window.test.snapshot.mappings.entities.e), undefined);
  await q("#reset").click();
  assert.equal(await q("#omit-segment").isChecked(), false);
  assert.equal(
    await q("#object .object-current-id").textContent(),
    "sensor.test",
  );
  await q("#segment").fill("temperature");
  await select("devices", "d");
  assert.equal(await q("#segment").inputValue(), "neptun");
  await q("#segment").fill("guard");
  await select("areas", "b");
  await q("#segment").fill("bathroom");
  await select("entities", "e");
  assert.equal(await q("#segment").inputValue(), "temperature");
  assert.deepEqual(await layout(), initial);
  await q("#omit-segment").check();
  assert.equal(await q("#segment").inputValue(), "");
  await q("#segment").focus();
  assert.equal(await q("#omit-segment").isChecked(), true);
  await q("#omit-segment").uncheck();
  assert.equal(await q("#segment").inputValue(), "temperature");
  await q("#omit-segment").check();
  await select("areas", "b");
  assert.equal(await q("#omit-label").isVisible(), false);
  await select("entities", "e");
  assert.equal(await q("#omit-segment").isChecked(), true);
  await q("#segment").fill("temperature");
  assert.equal(await q("#omit-segment").isChecked(), false);
  await q("#bulk-copy").click();
  assert.equal(await q("#bulk-choice").isVisible(), true);
  await q("#bulk-all").click();
  assert.match(await q("#bulk-copy").textContent(), /\(0\)/);
  assert.equal(await q("#bulk-copy").isDisabled(), true);
  await select("entities", "e2");
  assert.equal(await q("#segment").inputValue(), "temperature");
  assert.equal(await q("#bulk-result").isVisible(), false);
  await select("entities", "e");
  assert.equal(await q("#bulk-result").isVisible(), true);
  await q("#bulk-undo").click();
  await select("entities", "e2");
  assert.equal(await q("#bulk-result").isVisible(), false);
  assert.equal(await q("#segment").inputValue(), "previous");
  await q("#object-search").fill("Temperature parameter");
  await page.waitForFunction(
    () =>
      document
        .querySelector("entity-id-manager-panel")
        .shadowRoot.querySelectorAll('.tree-select[data-kind-id="entities"]')
        .length === 1,
  );
  assert.equal(await q('.tree-select[data-kind-id="areas"]').count(), 1);
  assert.equal(await q('.tree-select[data-kind-id="devices"]').count(), 1);
  await q("#object-search").fill("");
  await select("entities", "e");
  const areaToggle = q('.tree-toggle[aria-label="Свернуть: Гостиная"]');
  await areaToggle.click();
  assert.equal(await q('.tree-select[data-object-id="e"]').count(), 0);
  assert.equal(await q("#segment").inputValue(), "temperature");
  await q('.tree-toggle[aria-label="Развернуть: Гостиная"]').click();
  assert.equal(await q('.tree-select[data-object-id="e"]').count(), 1);
  await page.evaluate(() => {
    window.test.conflicts = {
      e: [
        {
          target: "sensor.collision",
          reason: "duplicate_target",
          related: ["e2"],
        },
      ],
      e2: [
        {
          target: "sensor.collision",
          reason: "duplicate_target",
          related: ["e"],
        },
      ],
    };
  });
  await q("#segment").fill("test");
  await q("#conflict-filter").filter({ hasText: "(2)" }).waitFor();
  await q("#conflict-filter").click();
  assert.equal(await q('.tree-select[data-kind-id="entities"]').count(), 2);
  assert.match(await q("#conflict-detail").textContent(), /sensor.collision/);
  assert.equal(await q('.tree-select[data-object-id="no_area"]').count(), 0);
  await q("#filter-all").click();
  assert.equal(
    await page
      .locator("entity-id-manager-panel")
      .evaluate((panel) =>
        panel.treeModel.rows.some((row) => row.key === "entities:no_area"),
      ),
    true,
  );
  await q("#confirm").click();
  await q("#editor-dialog").waitFor({ state: "hidden" });
  const saves = await page.evaluate(() =>
    window.test.calls.filter((call) => call.type.endsWith("/save")),
  );
  assert.equal(saves.length, 1);
  assert.equal(saves[0].changes.entities.e, "test");
  assert.equal(saves[0].changes.devices.d, "guard");
  assert.equal(saves[0].changes.areas.b, "bathroom");
  await q("#open").click();
  await select("entities", "e");
  await q("#segment").fill("discard");
  await q("#cancel").click();
  await q("#open").click();
  await select("entities", "e");
  assert.equal(await q("#segment").inputValue(), "test");
  const headingStyle = await q(".segment-heading").evaluate((node) => {
    const caption = node.querySelector('label[for="segment"]');
    const option = node.querySelector("#omit-label span");
    const rangeBottom = (element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().bottom;
    };
    const style = (element) => {
      const value = getComputedStyle(element);
      return [value.fontFamily, value.fontSize, value.fontWeight];
    };
    return { caption: style(caption), option: style(option), delta: Math.abs(rangeBottom(caption) - rangeBottom(option)) };
  });
  assert.deepEqual(headingStyle.caption, headingStyle.option);
  assert.ok(headingStyle.delta < 1, JSON.stringify(headingStyle));
  for (const selector of [".segment-heading", ".tools"])
    assert.ok(await q(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  if (process.env.EDITOR_SCREENSHOT)
    await page.screenshot({
      path: process.env.EDITOR_SCREENSHOT.replace(".png", "-desktop.png"),
    });
  await page.setViewportSize({ width: 390, height: 720 });
  const bounds = await layout();
  assert.ok(
    bounds.x >= 0 &&
      bounds.x + bounds.width <= 390 &&
      bounds.y >= 0 &&
      bounds.y + bounds.height <= 720,
  );
  assert.ok(await q("#confirm").isVisible());
  assert.ok(await q("#object-list").evaluate((node) => node.clientHeight > 80));
  for (const selector of [".segment-heading", ".tools"])
    assert.ok(await q(selector).evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  if (process.env.EDITOR_SCREENSHOT)
    await page.screenshot({ path: process.env.EDITOR_SCREENSHOT });
  await q("#cancel").click();
  await q("#preview-open").click();
  assert.equal(await q('#preview-backup').isChecked(), true);
  assert.match(await q('#preview-backup-label').textContent(), /Home Assistant/);
  assert.equal(await q('#preview-backup-link').getAttribute('href'), '/config/backup');

  assert.match(await q('#preview-summary').textContent(), /К переименованию: 3 · Доступно: 2 · Конфликты: 1/);
  await q('#preview-select-all').check();
  assert.equal(await q('#preview-rows input[data-preview-entity]:checked').count(), 2);
  assert.equal(await q('#preview-rows input[value="blocked"]').isChecked(), false);
  assert.equal(await q('#preview-apply').textContent(), 'Применить (2)');
  await q('#preview-rows input[value="valid2"]').uncheck();
  assert.equal(await q('#preview-select-all').evaluate(node => node.indeterminate), true);
  await q('#preview-select-none').click();
  assert.equal(await q('#preview-rows input[data-preview-entity]:checked').count(), 0);
  assert.equal(await q('#preview-apply').isDisabled(), true);

  await q('#preview-rows input[value="valid"]').check();
  await q("#preview-apply").click();
  await q("#preview-dialog").waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => window.test.calls.findLast(call => call.type === 'entity_id_manager/apply').backup), true);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("http://editor.test/");
  await page.evaluate(() => {
    const snapshot = window.test.snapshot;
    for (let i = 0; i < 5000; i++)
      snapshot.objects.entities.push({
        id: `perf${i}`,
        name: `Sensor ${i}`,
        entity_id: `sensor.perf_${i}`,
        area_id: "a",
        area_name: "Гостиная",
        device_id: "d",
        device_name: "Нептун",
      });
  });
  await q("#open").click();
  await select("entities", "perf0");
  await page.waitForTimeout(400);
  const timing = await page
    .locator("entity-id-manager-panel")
    .evaluate(async (panel) => {
      const root = panel.shadowRoot,
        first = root.querySelector('[role="treeitem"]');
      let renders = 0,
        signatures = 0;
      const signature = panel.treeSignature.bind(panel);
      panel.treeSignature = (...args) => {
        signatures++;
        return signature(...args);
      };
      const render = panel.renderOptions.bind(panel);
      panel.renderOptions = (...args) => {
        renders++;
        return render(...args);
      };
      const input = root.querySelector("#segment"),
        samples = [];
      for (const value of [
        "t",
        "te",
        "tem",
        "temp",
        "tempe",
        "temper",
        "tempera",
        "temperat",
        "temperatu",
        "temperatur",
        "temperature",
      ]) {
        const start = performance.now();
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        samples.push(performance.now() - start);
        await new Promise(requestAnimationFrame);
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
      return {
        max: Math.max(...samples),
        average: samples.reduce((a, b) => a + b, 0) / samples.length,
        renders,
        signatures,
        domRows: root.querySelectorAll('[role="treeitem"]').length,
        modelRows: panel.treeModel.rows.length,
        sameRoot: first === root.querySelector('[role="treeitem"]'),
        value: input.value,
      };
    });
  console.log("Typing work:", JSON.stringify(timing));
  assert.ok(
    timing.signatures < 300,
    "Typing must only inspect affected tree rows",
  );
  assert.ok(timing.domRows < 20, "Only viewport rows may exist in DOM");
  assert.ok(
    timing.modelRows > 5000,
    "The independent model must keep all entities",
  );
  assert.equal(timing.sameRoot, true);
  assert.equal(timing.value, "temperature");
  assert.ok(
    timing.max < 250,
    `Input handler took ${timing.max}ms for 5000 entities`,
  );
  console.log("5000-entity typing performance:", JSON.stringify(timing));
  const offscreen = await page
    .locator("entity-id-manager-panel")
    .evaluate((panel) => {
      panel.store.set("entities", "perf4999", "changed_offscreen");
      const state = panel.treeModel.state("entities:perf4999");
      return {
        segments: state.segments,
        exists: !!panel.shadowRoot.querySelector(
          '.tree-select[data-object-id="perf4999"]',
        ),
      };
    });
  assert.equal(offscreen.exists, false);
  assert.equal(offscreen.segments.at(-1).value, "changed_offscreen");
  await select("entities", "perf4999");
  assert.equal(await q("#segment").inputValue(), "changed_offscreen");
  assert.ok((await q('[role="treeitem"]').count()) < 20);
  await q("#object-list").focus();
  await page.keyboard.press("End");
  assert.ok((await q('[role="treeitem"]').count()) < 20);
  await q("#cancel").click();
  await page.evaluate(() => {
    const areas = Array.from({length: 100}, (_, i) => ({id: `area${i}`, name: `Room ${String(i).padStart(3, '0')}`}));
    window.test.snapshot = {revision: 'positioning', mappings: {
      areas: Object.fromEntries(areas.map(a => [a.id, a.id])), devices: {last: 'device'}, entities: {},
    }, objects: {areas, devices: [{id: 'last', name: 'Device', area_id: 'area99'}], entities: [{id: 'unset-last', name: 'Temperature', entity_id: 'sensor.last', area_id: 'area99', device_id: 'last'}]}};
    window.test.conflicts = {};
  });
  await q('#open').click();
  await q('#editor-dialog').waitFor({state: 'visible'});
  const positioning = await page.locator('entity-id-manager-panel').evaluate(panel => {
    const list = panel.shadowRoot.querySelector('#object-list');
    const row = list.querySelector('.tree-select[data-object-id="unset-last"]');
    const rect = row?.getBoundingClientRect(), viewport = list.getBoundingClientRect();
    return {kind: panel.kind, id: panel.selected[panel.kind], scrollTop: list.scrollTop,
      visible: !!rect && rect.top >= viewport.top && rect.bottom <= viewport.bottom + 1};
  });
  assert.equal(positioning.kind, 'entities');
  assert.equal(positioning.id, 'unset-last');
  assert.ok(positioning.scrollTop > 0);
  assert.ok(positioning.visible);
  await q('#cancel').click();
  await page.evaluate(() => {
    window.test.snapshot = {revision: 'review-state', reviewed: {areas: ['old'], devices: [], entities: []},
      mappings: {areas: {}, devices: {}, entities: {primary: '-'}},
      objects: {areas: [{id: 'old', name: 'A old'}, {id: 'new', name: 'Z new'}], devices: [], entities: [{id: 'primary', name: 'Primary', area_id: 'new', entity_id: 'sensor.primary'}]}};
    window.test.conflicts = {};
  });
  await q('#open').click();
  assert.equal(await page.locator('entity-id-manager-panel').evaluate(panel => panel.selected[panel.kind]), 'old');
  assert.equal(await q('.virtual-tree-item.new-object').count(), 2);
  assert.equal(await q('.tree-select[data-object-id="new"] .id-missing').textContent(), 'Новый');
  const statusBounds = await q('.tree-select[data-object-id="new"] .id-missing').boundingBox();
  const statusRowBounds = await q('.tree-select[data-object-id="new"]').boundingBox();
  assert.ok(Math.abs(statusRowBounds.x + statusRowBounds.width - statusBounds.x - statusBounds.width) < 6);
  assert.ok(statusBounds.y >= statusRowBounds.y && statusBounds.y + statusBounds.height <= statusRowBounds.y + statusRowBounds.height);

  assert.equal(await q('.tree-select[data-object-id="primary"] .id-missing').textContent(), 'Новый');
  assert.equal(await q('.tree-select[data-object-id="old"] .id-missing').textContent(), 'Не задан');
  assert.equal(await q('#confirm').isDisabled(), false);
  await q('#cancel').click();
  await q('#open').click();
  assert.equal(await q('.virtual-tree-item.new-object').count(), 2);
  // Hidden by search is still reviewed because it was in the opened snapshot.
  await q('#object-search').fill('A old');
  await q('#confirm').click();
  await q('#editor-dialog').waitFor({state: 'hidden'});
  const reviewRequest = await page.evaluate(() => window.test.calls.findLast(call => call.type === 'entity_id_manager/editor/save'));
  assert.deepEqual(reviewRequest.reviewed, {areas: ['old', 'new'], devices: [], entities: ['primary']});
  assert.deepEqual(reviewRequest.changes, {areas: {}, devices: {}, entities: {}});
  await q('#open').click();
  assert.equal(await q('.virtual-tree-item.new-object').count(), 0);
  assert.equal(await q('.tree-select[data-object-id="new"] .id-missing').textContent(), 'Не задан');
  assert.equal(await q('#confirm').isDisabled(), true);
  await q('#cancel').click();
  assert.deepEqual(errors, []);
  console.log(
    "Unified tree: navigation, hierarchy, search, conflicts, bulk undo, batch save, cancellation, fixed layout and mobile bounds passed",
  );
} finally {
  await browser.close();
}
