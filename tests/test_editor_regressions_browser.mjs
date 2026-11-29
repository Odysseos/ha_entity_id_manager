import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const source = await readFile(new URL("../custom_components/entity_id_manager/www/editor.js", import.meta.url), "utf8");
const launchOptions = {
  headless: true,
  args: ["--no-sandbox"],
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
};

async function fixture(autoOpen = false) {
  const browser = await chromium.launch(launchOptions);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await context.route("https://editor.test/**", route => {
    if (new URL(route.request().url()).pathname === "/editor.js")
      return route.fulfill({ contentType: "text/javascript", body: source });
    return route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="ru"><body style="margin:0;--primary-text-color:#222;--primary-color:#009fbd;--secondary-text-color:#606060;--error-color:#ff0000"><entity-id-manager-panel></entity-id-manager-panel><script type="module">
      import '/editor.js';
      const objects={areas:[{id:'room',name:'Room'}],devices:[{id:'device',name:'Device',area_id:'room'}],entities:[]};
      const mappings={areas:{room:'room'},devices:{device:'device'},entities:{}};
      for(let i=0;i<60;i++) {
        objects.entities.push({id:'primary'+i,name:'A '+String(i).padStart(3,'0'),entity_id:'light.primary_'+i,area_id:'room',device_id:'device'});
        mappings.entities['primary'+i]='-';
      }
      objects.entities.push({id:'first',name:'M First',entity_id:'sensor.first',area_id:'room',device_id:'device'}, {id:'second',name:'N Second',entity_id:'sensor.second',area_id:'room',device_id:'device'});
      for(let i=0;i<60;i++) {
        objects.entities.push({id:'configured'+i,name:'Z '+String(i).padStart(3,'0'),entity_id:'sensor.configured_'+i,area_id:'room',device_id:'device'});
        mappings.entities['configured'+i]='configured_'+i;
      }
      window.fixture={snapshot:{revision:'r1',mappings,objects}};
      document.querySelector('entity-id-manager-panel').hass={locale:{language:'ru'},callWS:async msg=>{
        if(msg.type.endsWith('/get'))return structuredClone(window.fixture.snapshot);
        if(msg.type.endsWith('/check'))return {};
        if(msg.type.endsWith('/recommend_omit'))return null;
        return {};
      }};
    </script></body></html>` });
  });
  const page = await context.newPage();
  await page.goto(`https://editor.test/${autoOpen ? '?config_entry=manager' : ''}`);
  const panel = page.locator('entity-id-manager-panel');
  const q = selector => page.locator(`entity-id-manager-panel ${selector}`);
  const select = async id => {
    await panel.evaluate((p, id) => p.revealTreeObject('entities', id), id);
    await q(`.tree-select[data-object-id="${id}"]`).click();
  };
  if (!autoOpen) await q('#open').click();
  await q('#editor-dialog').waitFor({ state: 'visible' });
  return { page, panel, q, select, close: async () => { await context.close(); await browser.close(); } };
}

await test('Each click copies the current ID, including fallback after a previous successful copy', async () => {
  const { page, q, select, close } = await fixture();
  try {
    await select('first');
    await q('#copy-id').click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'sensor.first');
    // Denial on the next click must not leave sensor.first in the clipboard.
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {configurable:true,value:async()=>{throw new Error('permission denied');}});
    });
    await select('second');
    await q('#copy-id').click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'sensor.second');
    // HA over local HTTP has no Clipboard API at all.
    await page.evaluate(() => {
      window.readClipboard = navigator.clipboard.readText.bind(navigator.clipboard);
      Object.defineProperty(navigator, 'clipboard', {configurable:true,value:undefined});
    });
    await select('first');
    await q('#copy-id').click();
    assert.equal(await page.evaluate(() => window.readClipboard()), 'sensor.first');
  } finally { await close(); }
});

await test('Copy feedback is neutral, clears on selection, and cannot return from a delayed request', async () => {
  const { page, q, panel, select, close } = await fixture();
  try {
    await select('first');
    await q('#copy-id').click();
    await q('#copy-status').waitFor({state:'visible',timeout:2000});
    assert.match(await q('#copy-status').textContent(), /Скопировано: sensor\.first/);
    assert.equal(await q('#copy-status').evaluate(el => getComputedStyle(el).color), 'rgb(96, 96, 96)');
    assert.equal(await q('#error').textContent(), '');
    await select('second');
    assert.equal(await q('#copy-status').isVisible(), false);
    await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {configurable:true,value:()=>new Promise(resolve=>{window.finishCopy=resolve;})}));
    await q('#copy-id').click();
    await select('first');
    await page.evaluate(() => window.finishCopy());
    await panel.evaluate(() => new Promise(requestAnimationFrame));
    assert.equal(await q('#copy-status').isVisible(), false);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {configurable:true,value:async()=>{throw new Error('denied');}});
      document.execCommand=()=>false;
    });
    await q('#copy-id').click();
    await q('#copy-status').waitFor({state:'visible'});
    assert.match(await q('#copy-status').textContent(), /Не удалось скопировать/);
    assert.doesNotMatch(await q('#copy-status').textContent(), /Скопировано:/);
    await select('primary0');
    assert.equal(await q('#copy-status').isVisible(), false);
    await q('#cancel').click();
    await q('#open').click();
    assert.equal(await q('#copy-status').isVisible(), false);
  } finally { await close(); }
});

await test('Cold auto-open and every reopening select and position the first truly unset row', async () => {
  const { page, q, panel, close } = await fixture(true);
  try {
    for(let opening=0;opening<3;opening++) {
      const state=await panel.evaluate(p=>{
        const view=p.shadowRoot.querySelector('#object-list');
        const row=view.querySelector('.tree-select[data-object-id="first"]');
        return {kind:p.kind,id:p.selected[p.kind],omitted:p.shadowRoot.querySelector('#omit-segment').checked,
          top:row.getBoundingClientRect().top-view.getBoundingClientRect().top,
          selected:row.closest('[role="treeitem"]').getAttribute('aria-selected')};
      });
      assert.equal(state.kind,'entities');
      assert.equal(state.id,'first');
      assert.equal(state.omitted,false);
      assert.equal(state.selected,'true');
      assert.ok(Math.abs(state.top)<2,`First unset row must be at the top on opening ${opening}; offset=${state.top}`);
      assert.equal(await q('#missing-prev').isDisabled(),true);
      await q('#missing-next').click();
      assert.equal(await panel.evaluate(p=>p.selected[p.kind]),'second');
      await q('#cancel').click();
      if(opening<2) await q('#open').click();
    }
  } finally { await close(); }
});
