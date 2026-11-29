import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const source = await readFile(new URL("../custom_components/entity_id_manager/www/editor.js", import.meta.url), "utf8");

async function fixture() {
  const browser = await chromium.launch({headless:true,args:["--no-sandbox"]});
  const page = await browser.newPage({viewport:{width:1280,height:1100}});
  const errors = [];
  page.on("pageerror", error=>errors.push(error.message));
  await page.route("https://preview.test/**", route=>{
    if (new URL(route.request().url()).pathname === "/editor.js")
      return route.fulfill({contentType:"text/javascript",body:source});
    return route.fulfill({contentType:"text/html",body:`<!doctype html><html lang="ru"><meta charset="utf-8"><body style="margin:0;font-family:Arial,sans-serif;--primary-color:#009fbd;--primary-text-color:#222;--primary-background-color:#fafafa;--card-background-color:#fff;--secondary-text-color:#666;--secondary-background-color:#eee;--error-color:#db4437"><entity-id-manager-panel></entity-id-manager-panel><script type="module">
      import '/editor.js';
      const snapshot={revision:'r1',mappings:{areas:{},devices:{},entities:{}},objects:{
        areas:[{id:'living',name:'Гостиная'},{id:'bath',name:'Ванная'},{id:'unused',name:'Лишняя зона'}],
        devices:[{id:'lamp',name:'Лампа',area_id:'living'},{id:'multi',name:'Мультисенсор',area_id:'bath'},{id:'unused',name:'Лишнее устройство',area_id:'unused'}],
        entities:[{id:'humidity',name:'Влажность',area_id:'bath',device_id:'multi',entity_id:'sensor.z_humidity'},
          {id:'temperature',name:'Температура',area_id:'bath',device_id:'multi',entity_id:'sensor.a_temperature'},
          {id:'light',name:'Свет',area_id:'living',device_id:'lamp',entity_id:'light.old'},
          {id:'direct',name:'Статус',area_id:'bath',entity_id:'sensor.direct'},
          {id:'orphan',name:'Без зоны',entity_id:'sensor.orphan'},
          {id:'unused',name:'Лишняя сущность',area_id:'unused',device_id:'unused',entity_id:'sensor.unchanged'}]}};
      const rows=[{registry_id:'light',old:'light.old',new:'light.living_room_lamp',conflict:''},
        {registry_id:'temperature',old:'sensor.a_temperature',new:'sensor.bathroom_multisensor_temperature',conflict:'occupied'},
        {registry_id:'humidity',old:'sensor.z_humidity',new:'sensor.bathroom_multisensor_humidity',conflict:''},
        {registry_id:'direct',old:'sensor.direct',new:'sensor.bathroom_status',conflict:''},
        {registry_id:'orphan',old:'sensor.orphan',new:'sensor.standalone',conflict:''}];
      window.fixture={snapshot,rows,calls:[]};
      document.querySelector('entity-id-manager-panel').hass={locale:{language:'ru'},callWS:async msg=>{
        window.fixture.calls.push(structuredClone(msg));
        if(msg.type.endsWith('/get'))return structuredClone(window.fixture.snapshot);
        if(msg.type.endsWith('/preview'))return structuredClone(window.fixture.rows);
        if(msg.type.endsWith('/apply')){
          if(window.fixture.defer)return new Promise((resolve,reject)=>{window.fixture.finish=resolve;window.fixture.fail=reject;});
          return {count:msg.rows.length};
        }
        return {};
      }};
    </script></body></html>`});
  });
  await page.goto("https://preview.test/");
  const panel = page.locator("entity-id-manager-panel");
  const q = selector=>page.locator(`entity-id-manager-panel ${selector}`);
  const reveal = async key=>panel.evaluate((p,key)=>{
    p.previewModel.reveal(key);
    p.renderPreviewRows();
    p.previewVirtualTree.reveal(key,{align:"start"});
  },key);
  const state = ()=>panel.evaluate(p=>({
    keys:[...p.previewModel.nodes.keys()],order:p.previewModel.orderedRows.map(row=>row.registry_id),
    stats:p.previewModel.stats(),selected:p.previewModel.selectedRows().map(row=>row.registry_id),
  }));
  const open = async()=>{await q("#preview-open").click();await q("#preview-dialog").waitFor({state:"visible"});};
  return {page,panel,q,reveal,state,open,close:async()=>{assert.deepEqual(errors,[]);await browser.close();}};
}

await test("Preview follows editor hierarchy, keeps only required ancestors and selects collapsed branches", async()=>{
  const {page,panel,q,reveal,state,open,close} = await fixture();
  try {
    await open();
    let model = await state();
    assert.deepEqual(model.order,["humidity","temperature","direct","light","orphan"]);
    assert.equal(model.keys.some(key=>key.includes("unused")),false);
    assert.match(await q("#preview-summary").textContent(),/К переименованию: 5 · Доступно: 4 · Конфликты: 1/);
    assert.equal(await q("#preview-backup").isChecked(),true);
    const branch = q('input[data-preview-branch="areas:bath"]');
    await branch.check();
    assert.deepEqual((await state()).selected,["humidity","direct"]);
    await reveal("entities:humidity");
    await q('input[value="humidity"]').uncheck();
    await reveal("areas:bath");
    assert.equal(await branch.evaluate(node=>node.indeterminate),true);
    await branch.check();
    const originalBounds = await q("#preview-dialog").boundingBox();
    await q('[data-node-key="areas:bath"] .tree-toggle').click();
    const collapsedBounds = await q("#preview-dialog").boundingBox();
    assert.ok(Math.abs(originalBounds.height-collapsedBounds.height)<1);
    assert.ok(Math.abs(originalBounds.y-collapsedBounds.y)<1);
    assert.deepEqual((await state()).selected,["humidity","direct"]);
    assert.equal(await q('input[value="humidity"]').count(),0);
    assert.equal(await q("#preview-apply").textContent(),"Применить (2)");
    if (process.env.PREVIEW_SCREENSHOT) {
      await page.setViewportSize({width:1280,height:1280});
      await panel.evaluate(p=>{
        p.previewModel.toggle('areas:bath');
        p.previewModel.toggle('areas:living');
        p.previewModel.toggle('no-area');
        p.renderPreviewRows();
      });
      await q("#preview-dialog").screenshot({path:process.env.PREVIEW_SCREENSHOT});
    }
    await q("#preview-select-all").check();
    assert.deepEqual((await state()).selected,["humidity","direct","light","orphan"]);
    await reveal("entities:temperature");
    assert.equal(await q('input[value="temperature"]').isDisabled(),true);
    await q("#preview-apply").click();
    await q("#preview-dialog").waitFor({state:"hidden"});
    const applied = await page.evaluate(()=>window.fixture.calls.findLast(call=>call.type.endsWith('/apply')));
    assert.deepEqual(applied.rows.map(row=>row.registry_id),["humidity","direct","light","orphan"]);
    assert.equal(applied.backup,true);
    assert.deepEqual(Object.keys(applied.rows[0]).sort(),["new","old","registry_id"]);
    assert.equal(await panel.evaluate(p=>p.previewVirtualTree===null),true);
  } finally {await close();}
});

await test("Empty preview and keyboard navigation remain usable, including conflict rows", async()=>{
  const {page,panel,q,reveal,open,close} = await fixture();
  try {
    await open();
    await reveal("entities:humidity");
    await q('input[value="humidity"]').focus();
    await page.keyboard.press("ArrowDown");
    assert.equal(await panel.evaluate(p=>p.shadowRoot.activeElement.dataset.nodeKey),"entities:temperature");
    await page.keyboard.press("ArrowDown");
    assert.equal(await panel.evaluate(p=>p.shadowRoot.activeElement.value),"direct");
    await page.keyboard.press("End");
    assert.equal(await panel.evaluate(p=>p.shadowRoot.activeElement.value),"orphan");
    await page.keyboard.press("Home");
    assert.equal(await panel.evaluate(p=>p.shadowRoot.activeElement.dataset.previewBranch),"areas:bath");
    await page.keyboard.press("Space");
    assert.equal(await q("#preview-apply").textContent(),"Применить (2)");
    await q("#preview-cancel").click();
    await page.evaluate(()=>{window.fixture.rows=[];});
    await open();
    assert.match(await q("#preview-rows").textContent(),/Нет сущностей/);
    assert.equal(await q("#preview-apply").isDisabled(),true);
    assert.equal(await q("#preview-select-all").isDisabled(),true);
    assert.equal(await q("#preview-rows [role=treeitem]").count(),0);
  } finally {await close();}
});

await test("Cancel and reopen reset selection, reload fresh names and preserve no obsolete branches", async()=>{
  const {page,q,state,open,close} = await fixture();
  try {
    await open();
    await q("#preview-select-all").check();
    await q("#preview-cancel").click();
    await page.evaluate(()=>{
      window.fixture.snapshot.objects.entities.find(e=>e.id==='humidity').name='Новая влажность';
      window.fixture.rows=window.fixture.rows.filter(row=>row.registry_id==='humidity');
    });
    await open();
    assert.deepEqual((await state()).stats,{total:1,available:1,conflicts:0,selected:0});
    assert.deepEqual((await state()).keys,["areas:bath","devices:multi@areas:bath","entities:humidity"]);
    assert.match(await q("#preview-rows").textContent(),/Новая влажность/);
    assert.equal(await q("#preview-apply").isDisabled(),true);
  } finally {await close();}
});

await test("Backup choice and selection survive apply errors; busy state locks every visible control", async()=>{
  const {page,q,state,open,close} = await fixture();
  try {
    await open();
    await q("#preview-select-all").check();
    await q("#preview-backup").uncheck();
    await page.evaluate(()=>{window.fixture.defer=true;});
    await q("#preview-apply").click();
    assert.equal(await q("#preview-cancel").isDisabled(),true);
    assert.equal(await q("#preview-backup").isDisabled(),true);
    assert.equal(await q("#preview-rows input:not(:disabled)").count(),0);
    assert.equal(await q("#preview-rows button:not(:disabled)").count(),0);
    await page.keyboard.press("Escape");
    assert.equal(await q("#preview-dialog").isVisible(),true);
    await page.evaluate(()=>window.fixture.fail(new Error('stale preview')));
    await q("#preview-error").waitFor({state:"visible"});
    assert.match(await q("#preview-error").textContent(),/stale preview/);
    assert.equal((await state()).stats.selected,4);
    assert.equal(await q("#preview-backup").isChecked(),false);
    assert.equal(await q("#preview-apply").isEnabled(),true);
  } finally {await close();}
});

await test("Preview virtualizes 5000 changes and applies selections outside the visible rectangle", async()=>{
  const {page,panel,q,reveal,state,open,close} = await fixture();
  try {
    await page.evaluate(()=>{
      for(let i=0;i<5000;i++){
        const id='perf'+i;
        window.fixture.snapshot.objects.entities.push({id,name:'Датчик '+String(i).padStart(4,'0'),entity_id:'sensor.'+id,area_id:'bath',device_id:'multi'});
        window.fixture.rows.push({registry_id:id,old:'sensor.'+id,new:'sensor.bathroom_'+id,conflict:''});
      }
    });
    await open();
    assert.equal((await state()).stats.total,5005);
    assert.ok(await q("#preview-rows [role=treeitem]").count()<12);
    await q("#preview-select-all").check();
    assert.equal((await state()).stats.selected,5004);
    await reveal("entities:perf4999");
    assert.equal(await q('input[value="perf4999"]').isChecked(),true);
    await q('input[value="perf4999"]').uncheck();
    assert.equal((await state()).stats.selected,5003);
    assert.equal(await q("#preview-select-all").evaluate(node=>node.indeterminate),true);
    await page.setViewportSize({width:390,height:844});
    await panel.evaluate(()=>new Promise(requestAnimationFrame));
    assert.ok(await q("#preview-rows").evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    assert.ok(await q("#preview-dialog").evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    await q("#preview-apply").click();
    await q("#preview-dialog").waitFor({state:"hidden"});
    const sent = await page.evaluate(()=>window.fixture.calls.findLast(call=>call.type.endsWith('/apply')).rows.map(row=>row.registry_id));
    assert.equal(sent.length,5003);
    assert.equal(sent.includes("perf4999"),false);
    assert.equal(sent.includes("temperature"),false);
    assert.equal(sent.includes("perf0"),true);
  } finally {await close();}
});
