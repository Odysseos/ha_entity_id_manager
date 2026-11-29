const KEYS = ["areas", "devices", "entities"];
const SEGMENT = /^[a-z][a-z0-9_]*$/;
const WORDS = {
  ru: {
    title: "Сегменты ID",
    areas: "Зоны",
    devices: "Устройства",
    entities: "Сущности",
    choose: "Выберите объект",
    segment: "Сегмент ID",
    clear: "Очистить",
    reset: "Сбросить изменения",
    confirm: "Подтвердить",
    cancel: "Отмена",
    close: "Закрыть",
    open: "Открыть редактор",
    saved:
      "Соответствия сохранены. Для переименования сущностей нажмите «Просмотр и применение» на этой странице.",
    intro:
      "Измените сегменты ID нескольких объектов и подтвердите их одной операцией. Отображаемые названия не меняются.",
    settings: "Настройки интеграции: просмотр и применение",
    invalid:
      "Используйте строчные латинские буквы, цифры и подчёркивания; начните с буквы.",
    changed: "Изменено объектов",
    failed: "Не удалось сохранить. Черновик сохранён в открытом редакторе.",
    stale:
      "Соответствия изменились в другом окне. Отмените черновик и откройте редактор заново.",
    missing:
      "Объект больше не существует. Очистите его черновое значение или отмените изменения.",
    loadError: "Не удалось загрузить соответствия.",
    retry: "Повторить",
    saving: "Сохранение…",
    search: "Поиск",
  },
  en: {
    title: "ID segments",
    areas: "Areas",
    devices: "Devices",
    entities: "Entities",
    choose: "Select object",
    segment: "ID segment",
    clear: "Clear",
    reset: "Reset changes",
    confirm: "Confirm",
    cancel: "Cancel",
    close: "Close",
    open: "Open editor",
    saved:
      "Mappings saved. Rename entities using Preview and apply on this page.",
    intro:
      "Edit ID segments for several objects and confirm them together. Display names stay unchanged.",
    settings: "Integration options: preview and apply",
    invalid:
      "Use lowercase ASCII letters, digits and underscores; start with a letter.",
    changed: "Changed objects",
    failed: "Could not save. Your draft remains in the open editor.",
    stale:
      "Mappings changed in another window. Cancel the draft and reopen the editor.",
    missing:
      "Object no longer exists. Clear its draft value or cancel changes.",
    loadError: "Could not load mappings.",
    retry: "Retry",
    saving: "Saving…",
    search: "Search",
  },
};

Object.assign(WORDS.ru, {
  preview: "Просмотр и применение",
  apply: "Применить выбранные",
  automatic: "Автоматически переименовывать новые сущности",
  noChanges: "Нет сущностей, требующих переименования.",
  references: "При применении обновляются ссылки в подключённых YAML-файлах, шаблонах, панелях и настройках интеграций. Перед изменениями создаётся резервная копия.",
  applied: "Переименовано сущностей",
  previewError:
    "Не удалось применить изменения. Откройте предпросмотр заново и проверьте журнал HA.",
  occupied: "ID занят",
  duplicate_target: "Одинаковый целевой ID",
});
Object.assign(WORDS.en, {
  preview: "Preview and apply",
  apply: "Apply selected",
  automatic: "Automatically rename new entities",
  noChanges: "No entities need renaming.",
  references: "Applying updates references in included YAML, templates, dashboards and integration settings. A backup is created first.",
  applied: "Entities renamed",
  previewError: "Could not apply changes. Reopen preview and check the HA log.",
  occupied: "ID is occupied",
  duplicate_target: "Duplicate target ID",
});

Object.assign(WORDS.ru, { noArea: "Без зоны", noDevice: "Без устройства" });
Object.assign(WORDS.en, { noArea: "No area", noDevice: "No device" });

Object.assign(WORDS.ru, {
  conflicts: "Конфликтующих сущностей",
  conflictCheck: "Проверка конфликтов…",
  checkFailed: "Не удалось проверить конфликты",
  conflictWith: "Совпадает с",
  occupiedBy: "ID занят",
  copyId: "Скопировать текущий ID",
  copyAreaId: "Скопировать сегмент ID",
  copyDeviceId: "Скопировать префикс ID",
  copiedId: "Скопировано: ",
  copyFailed: "Не удалось скопировать в буфер. Выделите и скопируйте ID вручную: ",
  openCard: "Открыть карточку",
});
Object.assign(WORDS.en, {
  conflicts: "Conflicting entities",
  conflictCheck: "Checking conflicts…",
  checkFailed: "Could not check conflicts",
  conflictWith: "Conflicts with",
  occupiedBy: "ID occupied",
  copyId: "Copy current ID",
  copyAreaId: "Copy ID segment",
  copyDeviceId: "Copy ID prefix",
  copiedId: "Copied: ",
  copyFailed: "Could not copy to the clipboard. Select and copy this ID manually: ",
  openCard: "Open details",
});

async function writeClipboard(value, container) {
  try {
    if (globalThis.navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* Local HTTP or browser permissions may require the legacy copy path. */ }
  const doc = container.ownerDocument;
  const active = container.getRootNode().activeElement || doc.activeElement;
  const start = active?.selectionStart, end = active?.selectionEnd;
  const input = doc.createElement("textarea");
  input.value = value;
  input.readOnly = true;
  input.tabIndex = -1;
  input.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
  // A modal dialog makes elements outside it inert, including copy helpers.
  container.append(input);
  try {
    input.focus({preventScroll: true});
    input.select();
    input.setSelectionRange(0, value.length);
    return doc.execCommand("copy") === true;
  } catch {
    return false;
  } finally {
    input.remove();
    if (active?.isConnected) {
      active.focus({preventScroll: true});
      if (start != null && end != null) active.setSelectionRange(start, end);
    }
  }
}

export class DraftStore {
  constructor(snapshot, language = "ru") {
    this.language = language;
    this.listeners = new Set();
    this.batching = 0;
    this.revision = snapshot.revision;
    this.versions = {};
    this.bulkUndo = null;
    this.omittedValues = new Map();
    this.objects = structuredClone(snapshot.objects);
    this.reviewed = snapshot.reviewed == null ? null : Object.fromEntries(KEYS.map(key => [key, new Set(snapshot.reviewed[key] || [])]));
    this.treeDirty = new Set();
    this.byId = {};
    this.byName = {};
    for (const key of KEYS) {
      this.byId[key] = new Map();
      this.byName[key] = new Map();
      for (const object of this.objects[key]) {
        this.byId[key].set(object.id, object);
        const name = object.name.trim().normalize("NFC").toLocaleLowerCase();
        if (!this.byName[key].has(name)) this.byName[key].set(name, []);
        this.byName[key].get(name).push(object);
      }
    }
    this.saved = structuredClone(snapshot.mappings);
    this.deviceEntities = new Map();
    for (const entity of this.objects.entities) {
      if (!this.deviceEntities.has(entity.device_id)) this.deviceEntities.set(entity.device_id, []);
      this.deviceEntities.get(entity.device_id).push(entity);
    }
    this.drafts = Object.fromEntries(KEYS.map((k) => [k, {}]));
  }
  isNew(key, id) {
    return this.reviewed !== null && !this.reviewed[key].has(id);
  }
  reviewedObjects() {
    return Object.fromEntries(KEYS.map(key => [key, this.objects[key].map(object => object.id)]));
  }
  get needsReview() {
    return this.reviewed === null || KEYS.some(key => this.objects[key].some(object => this.isNew(key, object.id)));
  }
  value(key, id) {
    return Object.hasOwn(this.drafts[key], id)
      ? this.drafts[key][id]
      : this.saved[key][id] || "";
  }
  set(key, id, value) {
    this.versions[`${key}:${id}`] = (this.versions[`${key}:${id}`] || 0) + 1;
    this.treeDirty.add(`${key}:${id}`);
    const next = value.trim();
    if (next === (this.saved[key][id] || "")) delete this.drafts[key][id];
    else this.drafts[key][id] = next;
    this.filterCache = null;
    this.emit();
  }
  omit(id, enabled) {
    if (enabled) {
      this.omittedValues.set(id, this.value("entities", id));
      this.set("entities", id, "-");
    } else this.set("entities", id, this.omittedValues.get(id) || "");
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  emit() {
    if (!this.batching) for (const listener of this.listeners) listener();
  }
  reset(key, id) {
    this.set(key, id, this.saved[key][id] || "");
  }
  get count() {
    return KEYS.reduce((n, k) => n + Object.keys(this.drafts[k]).length, 0);
  }
  get valid() {
    return KEYS.every((k) =>
      Object.values(this.drafts[k]).every((v) => !v || (k === "entities" && v === "-") || SEGMENT.test(v)),
    );
  }
  segments(key, id) {
    const saved = this.saved[key][id] || "";
    const changed = Object.hasOwn(this.drafts[key], id);
    const result = [];
    if (saved)
      result.push({ value: saved, kind: changed ? "removed" : "saved" });
    if (changed && this.drafts[key][id])
      result.push({ value: this.drafts[key][id], kind: "added" });
    return result;
  }
  parentSegments(key, object) {
    if (key === "areas") return [];
    const segments = [["areas", object.area_id, this.language === "ru" ? "<ID зоны>" : "<area ID>"]];
    if (key === "entities")
      segments.push(["devices", object.device_id, this.language === "ru" ? "<ID устройства>" : "<device ID>"]);
    return segments.map(([section, id, placeholder]) => ({
      value: this.value(section, id) || placeholder,
      kind: Object.hasOwn(this.drafts[section], id) ? "added" : "prefix",
    }));
  }
  prefix(key, object) {
    return this.parentSegments(key, object)
      .map((segment) => segment.value)
      .join("/");
  }
  namesakes(key, id) {
    if (key === "areas") return [];
    const current = this.byId[key].get(id);
    if (!current) return [];
    const name = current.name.trim().normalize("NFC").toLocaleLowerCase();
    return (this.byName[key].get(name) || []).filter(
      (object) => object.id !== id,
    );
  }
  defaultSegment(key, id) {
    const object = this.byId[key].get(id);
    return object?.default_segment ?? (key === "entities" ? object?.default_segments?.suffix : "") ?? "";
  }
  copyValue(key, id) {
    const object = this.byId[key]?.get(id);
    if (!object) return "";
    if (key === "entities") return object.entity_id || "";
    const own = this.value(key, id) || this.defaultSegment(key, id);
    if (!SEGMENT.test(own)) return "";
    if (key === "areas" || !object.area_id) return own;
    const area = this.value("areas", object.area_id) || this.defaultSegment("areas", object.area_id);
    return SEGMENT.test(area) ? `${area}_${own}` : "";
  }
  currentIdSegment(id) {
    const object = this.byId.entities.get(id);
    const current = object?.entity_id;
    if (!current?.includes(".")) return null;
    const own = current.slice(current.indexOf(".") + 1);
    if (!own) return null;
    // Defaults contain transliterations of current parent names from HA.
    // Saved overrides and session drafts must not affect prefix recognition.
    const {area = "", device = ""} = object.default_segments || {};
    const prefixes = [...new Set([area && device ? `${area}_${device}` : "", device, area].filter(Boolean))]
      .sort((a, b) => b.length - a.length);
    for (const prefix of prefixes) {
      if (own === prefix) return "-";
      if (own.startsWith(`${prefix}_`)) return own.slice(prefix.length + 1);
    }
    return own;
  }
  entityTarget(entity, savedOnly = false) {
    if (!entity?.default_segments || !entity.entity_id) return "";
    const value = (key, id) => savedOnly ? this.saved[key][id] || "" : this.value(key, id);
    const area = value("areas", entity.area_id), device = value("devices", entity.device_id), own = value("entities", entity.id);
    if (!(area || device || own)) return entity.entity_id;
    const defaults = entity.default_segments;
    const suffix = own || defaults.suffix;
    return entity.entity_id.split(".", 1)[0] + "." + [
      area || defaults.area, device || defaults.device, suffix === "-" ? "" : suffix,
    ].filter(Boolean).join("_");
  }
  filterSets() {
    if (this.filterCache) return this.filterCache;
    const sets = Object.fromEntries(["missing", "pending", "saved", "draft"].map(key => [key, new Set()]));
    for (const key of KEYS) for (const object of this.objects[key]) {
      const token = `${key}:${object.id}`;
      if (!this.value(key, object.id)) sets.missing.add(token);
      if (Object.hasOwn(this.drafts[key], object.id)) sets.draft.add(token);
      if (key === "entities") {
        const current = object.entity_id;
        const pending = this.entityTarget(object), saved = this.entityTarget(object, true);
        if (pending && pending !== current) sets.pending.add(token);
        if (saved && saved !== current) sets.saved.add(token);
      }
    }
    this.filterCache = sets;
    return sets;
  }
  namesakeTargets(key, id, replace) {
    const after = this.value(key, id);
    if (!after || !(SEGMENT.test(after) || (key === "entities" && after === "-"))) return [];
    return this.namesakes(key, id).filter((object) => {
      const before = this.value(key, object.id);
      return before !== after && (replace || !before);
    });
  }
  copyToNamesakes(key, id, replace) {
    const after = this.value(key, id);
    if (!after || !(SEGMENT.test(after) || (key === "entities" && after === "-"))) return 0;
    const segments = [];
    this.batching++;
    for (const object of this.namesakeTargets(key, id, replace)) {
      const before = this.value(key, object.id);
      this.set(key, object.id, after);
      segments.push({
        id: object.id,
        before,
        version: this.versions[`${key}:${object.id}`],
      });
    }
    this.batching--;
    this.emit();
    this.bulkUndo = segments.length ? { key, segments } : this.bulkUndo;
    return segments.length;
  }
  undoBulk() {
    if (!this.bulkUndo) return 0;
    const { key, segments } = this.bulkUndo;
    let count = 0;
    this.batching++;
    for (const segment of segments) {
      if (this.versions[`${key}:${segment.id}`] !== segment.version) continue;
      this.set(key, segment.id, segment.before);
      count++;
    }
    this.batching--;
    this.emit();
    this.bulkUndo = null;
    return count;
  }
  changes() {
    return structuredClone(this.drafts);
  }
}

export function buildTree(objects) {
  const roots = objects.areas.map((object) => ({
    key: `areas:${object.id}`,
    kind: "areas",
    object,
    children: [],
  }));
  const missing = { key: "no-area", kind: null, object: null, children: [] };
  const areas = new Map(roots.map((node) => [node.object.id, node]));
  const devices = new Map(objects.devices.map((object) => [object.id, object]));
  const branches = new Map();
  const areaNode = (id) => areas.get(id) || missing;
  const deviceNode = (object, areaId) => {
    const parent = areaNode(areaId),
      key = `devices:${object.id}@${parent.key}`;
    if (!branches.has(key)) {
      const node = { key, kind: "devices", object, children: [] };
      parent.children.push(node);
      branches.set(key, node);
    }
    return branches.get(key);
  };
  for (const object of objects.devices) deviceNode(object, object.area_id);
  for (const object of objects.entities) {
    const device = devices.get(object.device_id);
    const parent = device
      ? deviceNode(device, object.area_id)
      : areaNode(object.area_id);
    parent.children.push({
      key: `entities:${object.id}`,
      kind: "entities",
      object,
      children: [],
    });
  }
  const sort = (nodes) => {
    nodes.sort(
      (a, b) =>
        Number(a.kind === "entities") - Number(b.kind === "entities") ||
        a.object.name.localeCompare(b.object.name) ||
        a.key.localeCompare(b.key),
    );
    for (const node of nodes) sort(node.children);
  };
  sort(roots);
  if (missing.children.length) {
    sort(missing.children);
    roots.push(missing);
  }
  return roots;
}

export class PreviewTreeModel {
  constructor(objects, changes) {
    const renames = new Map(changes.map(row => [row.registry_id, row]));
    const entities = new Map(objects.entities.map(object => [object.id, object]));
    const candidates = [...renames.values()].map(row => entities.get(row.registry_id) || {
      id: row.registry_id, name: row.old, entity_id: row.old,
    });
    const deviceIds = new Set(candidates.map(object => object.device_id));
    const devices = objects.devices.filter(object => deviceIds.has(object.id));
    const areaIds = new Set([...candidates, ...devices].map(object => object.area_id));
    const prune = nodes => nodes.flatMap(node => {
      node.children = prune(node.children);
      return node.kind === "entities" || node.children.length ? [node] : [];
    });
    this.roots = prune(buildTree({
      areas: objects.areas.filter(object => areaIds.has(object.id)), devices, entities: candidates,
    }));
    this.nodes = new Map();
    this.leaves = new Map();
    this.orderedRows = [];
    this.closed = new Set();
    this.selected = new Set();
    const index = (nodes, parentKey = null, depth = 0) => {
      for (const node of nodes) {
        node.parentKey = parentKey;
        node.depth = depth;
        node.selected = 0;
        this.nodes.set(node.key, node);
        index(node.children, node.key, depth + 1);
        if (node.kind === "entities") {
          node.rename = renames.get(node.object.id);
          this.leaves.set(node.object.id, node);
          this.orderedRows.push(node.rename);
          node.total = 1;
          node.selectableIds = node.rename.conflict ? [] : [node.object.id];
        } else {
          node.total = node.children.reduce((sum, child) => sum + child.total, 0);
          node.selectableIds = node.children.flatMap(child => child.selectableIds);
        }
        node.available = node.selectableIds.length;
      }
    };
    index(this.roots);
    this.availableIds = this.roots.flatMap(node => node.selectableIds);
    this.rebuild();
  }
  stats() {
    const total = this.orderedRows.length, available = this.availableIds.length;
    return {total, available, conflicts: total - available, selected: this.selected.size};
  }
  select(key, checked) {
    const ids = key == null ? this.availableIds : this.nodes.get(key)?.selectableIds || [];
    for (const id of ids) {
      if (this.selected.has(id) === checked) continue;
      if (checked) this.selected.add(id);
      else this.selected.delete(id);
      let node = this.leaves.get(id);
      while (node) {
        node.selected += checked ? 1 : -1;
        node = this.nodes.get(node.parentKey);
      }
    }
  }
  selectedRows() {
    return this.orderedRows.filter(row => !row.conflict && this.selected.has(row.registry_id));
  }
  toggle(key) {
    if (!this.nodes.get(key)?.children.length) return;
    if (this.closed.has(key)) this.closed.delete(key);
    else this.closed.add(key);
    this.rebuild();
  }
  reveal(key) {
    let node = this.nodes.get(key);
    while (node?.parentKey) {
      this.closed.delete(node.parentKey);
      node = this.nodes.get(node.parentKey);
    }
    this.rebuild();
  }
  rebuild() {
    this.rows = [];
    let top = 0;
    const flatten = nodes => nodes.forEach((node, index) => {
      const height = node.rename ? (node.rename.conflict ? 112 : 96) : node.kind === "devices" ? 56 : 48;
      const expanded = !this.closed.has(node.key);
      this.rows.push({key: node.key, node, top, height, expanded, hasChildren: node.children.length > 0,
        pos: index + 1, size: nodes.length});
      top += height;
      if (expanded) flatten(node.children);
    });
    flatten(this.roots);
    this.height = top;
  }
}

export class TreeModel {
  constructor(store, noArea = "No area") {
    this.store = store;
    this.noArea = noArea;
    this.roots = buildTree(store.objects);
    this.nodes = new Map();
    this.closed = new Set();
    this.query = "";
    this.conflictOnly = false;
    this.filter = "all";
    this.conflicts = {};
    this.scope = null;
    this.revision = 0;
    const index = (nodes, parentKey = null, depth = 0) => {
      for (const node of nodes) {
        node.parentKey = parentKey;
        node.depth = depth;
        this.nodes.set(node.key, node);
        index(node.children, node.key, depth + 1);
      }
    };
    index(this.roots);
    this.unsubscribe = store.subscribe(() => {
      this.revision++;
      if (this.query || this.filter !== "all") this.rebuild();
    });
    this.rebuild();
  }
  firstUnset() {
    for (const node of this.nodes.values()) {
      if (node.object && !this.store.value(node.kind, node.object.id)) return node;
    }
    return null;
  }
  adjacentUnset(key, direction) {
    return this.adjacentObject(key, direction, {unsetOnly: true});
  }
  adjacentObject(key, direction, {unsetOnly = false} = {}) {
    const nodes = this.navigationNodes || [];
    const index = nodes.findIndex(entry => entry.node.key === key);
    let cursor = index < 0 ? (direction > 0 ? 0 : nodes.length - 1) : index + direction;
    for (; cursor >= 0 && cursor < nodes.length; cursor += direction) {
      const {node, own} = nodes[cursor];
      if (own && node.object && (!unsetOnly || !this.store.value(node.kind, node.object.id))) return node;
    }
    return null;
  }
  state(key) {
    const node = this.nodes.get(key);
    return node?.object
      ? {
          segments: this.store.segments(node.kind, node.object.id),
          parents: this.store.parentSegments(node.kind, node.object),
          conflicts: this.conflicts[node.object.id] || [],
        }
      : null;
  }
  update({ query, conflictOnly, conflicts, scope, filter = "all" }) {
    const next = query.trim().toLocaleLowerCase();
    if (
      filter === this.filter &&
      next === this.query &&
      conflictOnly === this.conflictOnly &&
      conflicts === this.conflicts &&
      scope === this.scope
    )
      return;
    const structural =
      filter !== this.filter ||
      next !== this.query ||
      conflictOnly !== this.conflictOnly ||
      (conflictOnly && (conflicts !== this.conflicts || scope !== this.scope));
    this.filter = filter;
    this.query = next;
    this.conflictOnly = conflictOnly;
    this.conflicts = conflicts;
    this.scope = scope;
    if (structural) this.rebuild();
    else this.revision++;
  }
  toggle(key) {
    if (this.query || this.conflictOnly || this.filter !== "all") return;
    if (this.closed.has(key)) this.closed.delete(key);
    else this.closed.add(key);
    this.rebuild();
  }
  reveal(key) {
    let node = this.nodes.get(key);
    while (node?.parentKey) {
      this.closed.delete(node.parentKey);
      node = this.nodes.get(node.parentKey);
    }
    this.rebuild();
  }
  rebuild() {
    const selectedSet = this.filter === "all" ? null : this.store.filterSets()[this.filter];
    const filtered = (nodes, ancestor = false) =>
      nodes.flatMap((node) => {
        const object = node.object;
        let match = !this.query || ancestor;
        if (!match) {
          const text = object
            ? [
                object.name,
                object.area_name,
                object.device_name,
                object.description,
                object.entity_id,
                ...this.store
                  .segments(node.kind, object.id)
                  .map((segment) => segment.value),
                this.store.prefix(node.kind, object),
              ].join(" ")
            : this.noArea;
          match = text.toLocaleLowerCase().includes(this.query);
        }
        const children = filtered(node.children, Boolean(this.query && match));
        const own =
          match &&
          (!selectedSet || (object && selectedSet.has(`${node.kind}:${object.id}`))) &&
          (!this.conflictOnly ||
            (node.kind === "entities" &&
              this.conflicts[object.id]?.length &&
              (!this.scope || object[this.scope.field] === this.scope.id)));
        return own || children.length ? [{ node, children, own }] : [];
      });
    this.rows = [];
    let top = 0;
    const flatten = (entries) =>
      entries.forEach(({ node, children }, index) => {
        const height =
          node.kind === "entities"
            ? 80
            : node.kind === "devices"
              ? 64
              : node.kind === "areas"
                ? 48
                : 36;
        const expanded = Boolean(
          this.query || this.conflictOnly || this.filter !== "all" || !this.closed.has(node.key),
        );
        this.rows.push({
          key: node.key,
          node,
          top,
          height,
          expanded,
          hasChildren: children.length > 0,
          pos: index + 1,
          size: entries.length,
        });
        top += height;
        if (expanded) flatten(children);
      });
    const entries = filtered(this.roots);
    this.navigationNodes = [];
    const indexNavigation = entries => {
      for (const entry of entries) {
        this.navigationNodes.push(entry);
        indexNavigation(entry.children);
      }
    };
    indexNavigation(entries);
    flatten(entries);
    this.height = top;
    this.revision++;
  }
  destroy() {
    this.unsubscribe();
  }
}

export class VirtualTree {
  constructor(viewport, create, update) {
    this.viewport = viewport;
    this.create = create;
    this.update = update;
    this.items = new Map();
    this.rows = [];
    this.surface = document.createElement("div");
    this.surface.className = "virtual-tree-surface";
    this.surface.setAttribute("role", "presentation");
    viewport.replaceChildren(this.surface);
    this.onScroll = () => {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        this.render();
      });
    };
    viewport.addEventListener("scroll", this.onScroll, { passive: true });
    this.resize = new ResizeObserver(() => this.render());
    this.resize.observe(viewport);
  }
  setRows(rows) {
    this.rows = rows;
    const last = rows.at(-1);
    this.surface.style.height = `${last ? last.top + last.height : 0}px`;
    this.render();
  }
  render() {
    const { rows, viewport } = this;
    const active = viewport.getRootNode().activeElement;
    const activeKey = active?.dataset?.nodeKey;
    const activeToggle = active?.classList?.contains("tree-toggle");
    const top = viewport.scrollTop,
      bottom = top + viewport.clientHeight;
    let low = 0,
      high = rows.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (rows[middle].top + rows[middle].height <= top) low = middle + 1;
      else high = middle;
    }
    const visible = [];
    if (viewport.clientHeight)
      for (let i = low; i < rows.length && rows[i].top < bottom; i++)
        visible.push(rows[i]);
    const keys = new Set(visible.map((row) => row.key));
    for (const [key, element] of this.items)
      if (!keys.has(key)) {
        element.remove();
        this.items.delete(key);
      }
    let cursor = this.surface.firstElementChild;
    for (const row of visible) {
      let item = this.items.get(row.key);
      if (!item) {
        item = this.create(row);
        this.items.set(row.key, item);
      }
      item.style.top = `${row.top}px`;
      item.style.height = `${row.height}px`;
      this.update(item, row);
      if (item !== cursor) this.surface.insertBefore(item, cursor);
      else cursor = cursor.nextElementSibling;
    }
    if (activeKey && !active.isConnected)
      this.items
        .get(activeKey)
        ?.querySelector(activeToggle ? ".tree-toggle" : ".tree-select")
        ?.focus({ preventScroll: true });
  }
  reveal(key, {align = "nearest"} = {}) {
    const row = this.rows.find((row) => row.key === key);
    if (!row) return;
    const view = this.viewport;
    if (align === "start" || row.top < view.scrollTop) view.scrollTop = row.top;
    else if (row.top + row.height > view.scrollTop + view.clientHeight)
      view.scrollTop = row.top + row.height - view.clientHeight;
    this.render();
  }
  destroy() {
    this.resize.disconnect();
    this.viewport.removeEventListener("scroll", this.onScroll);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.items.clear();
  }
}

export class IDManagerPanel extends (globalThis.HTMLElement || class {}) {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.kind = "areas";
    this.selected = {};
    this.busy = false;
  }
  set hass(value) {
    this._hass = value;
    if (!this.initialized && this.isConnected) this.initialize();
  }
  get words() {
    return WORDS[this._hass?.locale?.language?.startsWith("ru") ? "ru" : "en"];
  }
  connectedCallback() {
    if (this._hass && !this.initialized) this.initialize();
  }
  disconnectedCallback() {
    this.cancel();
    this.previewVirtualTree?.destroy();
    this.previewVirtualTree = null;
    this.previewModel = null;
    this.viewportEvents?.abort();
    this.initialized = false;
  }
  initialize() {
    this.initialized = true;
    this.render();
    this.loadAutomatic();
    if (new URL(window.location.href).searchParams.has("config_entry"))
      this.open();
    this.viewportEvents = new AbortController();
    const options = { signal: this.viewportEvents.signal, capture: true };
    const reposition = () => this.positionPicker();
    window.addEventListener("resize", reposition, options);
    window.addEventListener("scroll", reposition, options);
    window.visualViewport?.addEventListener("resize", reposition, options);
    window.visualViewport?.addEventListener("scroll", reposition, options);
  }
  render() {
    const w = this.words;
    this.shadowRoot.innerHTML = `<style>
      :host{display:block;height:100%;overflow:auto;color:var(--primary-text-color);background:var(--primary-background-color);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
      header{display:flex;align-items:center;gap:16px;height:64px;padding:0 20px;background:var(--app-header-background-color,var(--primary-color));color:var(--app-header-text-color,white)}h1{font-size:20px;margin:0}main{max-width:760px;margin:32px auto;padding:24px;background:var(--card-background-color,white);border-radius:16px}p{line-height:1.5}a{color:var(--primary-color)}
      .main-actions{display:flex;gap:12px;flex-wrap:wrap}
      button{font:inherit;padding:11px 18px;border:0;border-radius:24px;cursor:pointer;color:var(--primary-color);background:transparent}button.primary{background:var(--primary-color,#03a9c4);color:var(--text-primary-color,white)}button:disabled{opacity:.45;cursor:default}button:focus-visible,input:focus-visible{outline:2px solid var(--primary-color);outline-offset:3px}
      dialog{box-sizing:border-box;width:min(760px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:28px;border:0;border-radius:28px;color:var(--primary-text-color,#222);background:var(--card-background-color,white)}dialog::backdrop{background:#0006}.heading{display:flex;align-items:center;gap:12px}.heading h2{font-size:24px;margin:0}.heading button{font-size:28px;padding:0 8px}.tabs{display:flex;gap:8px;margin:24px 0}.tabs button[aria-selected=true]{background:var(--secondary-background-color,#eee);font-weight:bold}
      label{display:block;margin:22px 0 6px;font-size:14px;color:var(--secondary-text-color,#666)}input{box-sizing:border-box;width:100%;padding:16px 12px;font:inherit;color:var(--primary-text-color,#222);background:var(--secondary-background-color,#f5f5f5);border:0;border-bottom:1px solid var(--secondary-text-color,#777);border-radius:4px 4px 0 0}.tools{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.actions{display:flex;justify-content:flex-end;gap:12px;margin-top:28px}.hint,.count{font-size:14px;color:var(--secondary-text-color,#666)}.error{color:var(--error-color,#b00020);white-space:pre-wrap}#status{white-space:pre-wrap}@media(max-width:600px){main{margin:16px}dialog{padding:20px}.tabs{gap:0}.tabs button{padding:10px}}

      [hidden]{display:none!important}.picker{position:relative}#object{border-radius:4px 4px 0 0;border-bottom:1px solid var(--secondary-text-color,#777);background:var(--secondary-background-color,#f5f5f5);padding:16px 12px;width:100%;text-align:left}#object::after{content:"⌄";margin-left:auto;color:var(--secondary-text-color,#666)}
      .object-row{display:grid;grid-template-columns:24px minmax(0,1fr) minmax(0,1fr) auto;align-items:center;column-gap:10px;row-gap:0;line-height:1.15;color:var(--primary-text-color,#222);font-weight:normal}.object-icon{grid-column:1;grid-row:1 / 3;--mdc-icon-size:24px;color:var(--secondary-text-color,#666)}.object-text{display:contents}.object-name{grid-column:2;grid-row:1}.object-description{grid-column:2;grid-row:2}.object-prefix{grid-column:3;grid-row:1}.object-own{grid-column:3;grid-row:2}.object-prefix,.object-own{display:flex;flex-wrap:wrap;gap:6px;min-width:0}.object-row::after{grid-column:4;grid-row:1 / 3}.object-name{display:block;overflow-wrap:anywhere}.object-description{display:block;font-size:.8em;line-height:1.2;color:var(--secondary-text-color,#666);margin-top:0}.id-chip{font-family:monospace;font-size:.92em;border-radius:4px;padding:1px 7px;overflow-wrap:anywhere;background:color-mix(in srgb,#2196f3 18%,var(--card-background-color,#fff));color:var(--primary-text-color,#222)}.id-chip.prefix{background:transparent;padding:0;display:inline-flex;align-items:baseline;flex-wrap:wrap}.parent-segment{padding:1px 7px;border-radius:4px}.parent-segment.prefix{background:color-mix(in srgb,#ffc107 22%,var(--card-background-color,#fff))}.parent-segment.added{background:color-mix(in srgb,var(--success-color,#0f9d58) 24%,var(--card-background-color,white))}.id-chip.removed{background:color-mix(in srgb,var(--error-color,#db4437) 22%,var(--card-background-color,white));text-decoration:line-through;text-decoration-thickness:1.5px}.id-chip.added{background:color-mix(in srgb,var(--success-color,#0f9d58) 24%,var(--card-background-color,white))}
      .area-row{grid-template-columns:24px auto minmax(0,1fr) auto}.area-row .object-icon,.area-row::after{grid-row:1}.area-row .object-own{grid-row:1}.area-row .object-prefix{display:none}
      .object-filters{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:16px;font-size:.85em}.object-filters button{padding:6px 10px;max-width:100%;overflow-wrap:anywhere}.object-filters button[aria-pressed=true]{background:var(--secondary-background-color,#eee);box-shadow:inset 0 0 0 1px var(--primary-color,#03a9f4)}#check-status{color:var(--secondary-text-color,#666)}
      .object-current-id{grid-column:2 / 4;grid-row:3;font-family:monospace;font-size:.75em;color:var(--secondary-text-color,#666);overflow-wrap:anywhere;user-select:all}.object-conflict{color:var(--error-color,#db4437);--mdc-icon-size:20px}#conflict-filter[aria-pressed=true]{background:var(--secondary-background-color,#eee)}#conflict-detail{font-size:.85em;overflow-wrap:anywhere;white-space:pre-wrap;max-height:180px;overflow:auto}.conflict-jump{display:flex;align-items:center;gap:4px;color:var(--error-color,#db4437);padding:8px;flex:0 0 auto}#conflict-more{padding:4px 0;font-size:.85em}#copy-id{font-size:.85em;padding:4px 0}#copy-status{font-size:.85em;color:var(--secondary-text-color,#666);white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;margin:4px 0}
      #object-dropdown{display:flex;flex-direction:column;position:fixed;inset:auto;margin:0;box-sizing:border-box;overflow:hidden;z-index:2;background:var(--card-background-color,white);border:1px solid var(--divider-color,#ccc);border-radius:0 0 8px 8px;box-shadow:0 6px 18px #0003}#object-search{display:block;flex:0 0 auto;border-radius:0;margin:0;line-height:1.5;min-height:56px}#object-search:focus-visible{outline-offset:-2px}#object-list{flex:1 1 auto;min-height:0;max-height:none;overflow:auto;overscroll-behavior:contain;padding-top:6px}#object-list .object-option{box-sizing:border-box;min-height:40px;line-height:1.2;border-radius:0;width:100%;text-align:left;padding:3px 12px}#object-list .object-option:hover,#object-list .object-option:focus-visible,#object-list .object-option[aria-selected=true]{background:var(--secondary-background-color,#eee)}
      .automatic{display:flex;align-items:center;gap:12px}.automatic input,.preview-row input{width:auto;min-height:0;flex:0 0 auto}.preview-row{display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-bottom:1px solid var(--divider-color,#ddd)}.preview-ids{overflow-wrap:anywhere;line-height:1.6}.preview-ids code{display:block}.preview-row .error{font-size:14px}
      #selected-link{display:flex;flex:0 0 auto;min-width:40px;align-items:center}.selected-row,.object-choice{display:flex;align-items:center;min-width:0}.selected-row{box-sizing:border-box;width:100%;background:var(--secondary-background-color,#f5f5f5)}.selected-row #object{flex:1;min-width:0;width:auto}.object-link{display:flex;align-items:center;justify-content:center;flex:0 0 40px;width:40px;box-sizing:border-box;min-height:44px;text-decoration:none;color:var(--secondary-text-color,#666);--mdc-icon-size:20px}.object-link:focus-visible{outline:2px solid var(--primary-color);outline-offset:-2px}.object-link:hover{color:var(--primary-color)}#object-list .object-option{flex:1;min-width:0;width:auto}.object-choice:hover{background:var(--secondary-background-color,#eee)}
      #editor-dialog{width:min(960px,calc(100vw - 32px));height:80dvh;max-height:calc(100dvh - 16px);padding:20px;overflow:hidden;margin:auto;position:fixed;inset:0}
      #editor-dialog[open]{display:grid;grid-template-rows:32px 40px 44px 18px 66px 18px 48px 36px minmax(0,1fr) 64px;gap:4px}
      #editor-dialog .heading{min-width:0}#editor-dialog .heading h2{font-size:22px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #editor-dialog .tabs{margin:0;align-items:center}#editor-dialog .object-filters{margin:0;min-height:0;overflow:auto;align-content:center}#editor-dialog label{margin:0;align-self:end}
      #editor-dialog .picker,#editor-dialog .selected-row{height:100%;min-height:0}#editor-dialog #object{box-sizing:border-box;height:100%;padding:3px 12px;grid-template-rows:20px 20px 16px;align-content:center;row-gap:0}
      #editor-dialog #object.area-row{grid-template-rows:1fr}#editor-dialog #object .object-name,#editor-dialog #object .object-description,#editor-dialog #object .object-current-id{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
      #editor-dialog #object .object-prefix,#editor-dialog #object .object-own{flex-wrap:nowrap;overflow:hidden}#editor-dialog #object .id-chip{white-space:nowrap;flex-shrink:0}#editor-dialog #object .id-chip.prefix{flex-wrap:nowrap}
      #editor-dialog .segment-heading{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;min-height:26px;font:inherit}#editor-dialog .segment-heading label{align-self:baseline;font:inherit;line-height:24px}#editor-dialog #omit-label{display:inline-block;white-space:nowrap;font:inherit}#omit-label span{font:inherit}#omit-segment{width:18px;height:18px;margin:0 6px 0 0;padding:0;vertical-align:middle}#editor-dialog #segment{height:48px;padding:12px}#editor-dialog .tools{margin:0;flex-wrap:wrap;align-items:baseline;overflow:visible;min-width:0;min-height:32px;gap:4px}#editor-dialog .tools button{white-space:nowrap;flex-shrink:0}#bulk-choice,#bulk-result{font-size:.85em}#bulk-choice button,#bulk-result button{padding:4px 10px}#editor-dialog .tools button{padding:6px 12px}
      .editor-details{min-height:0;overflow:auto;overscroll-behavior:contain;padding:2px 0}.editor-details p{margin:4px 0}.editor-details #conflict-detail{max-height:180px}.editor-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}.editor-footer .count{margin:0}.editor-footer .actions{margin:0;gap:8px}
      @media(max-width:600px),(max-height:700px){#editor-dialog{width:calc(100vw - 16px);height:calc(100dvh - 16px);padding:12px;border-radius:18px}.editor-footer{font-size:.85em}.editor-footer .actions button{padding:10px}.editor-footer .count{max-width:45%}}
      @media(max-height:550px){#editor-dialog[open]{grid-template-rows:28px 32px 40px 16px 80px 16px 40px 30px minmax(0,1fr) 48px;gap:2px}#editor-dialog #object{padding:2px 12px}#editor-dialog #segment{height:40px}}
      #editor-dialog{width:min(1240px,calc(100vw - 32px))}#editor-dialog[open]{grid-template-rows:32px 44px minmax(0,1fr) 64px}
      .tree-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:18px;min-height:0}.tree-pane,.editor-pane{min-width:0;min-height:0}.tree-pane{contain:layout style;border:1px solid var(--divider-color,#ddd);border-radius:8px;overflow:hidden}.editor-pane{display:grid;grid-template-rows:18px 66px auto 48px auto minmax(0,1fr);gap:4px}
      #object-dropdown{position:static;display:flex;height:100%;width:100%;border:0;box-shadow:none;border-radius:0;box-sizing:border-box}#object-list{padding:4px 0;overflow:auto;flex:1;min-height:0}#object-search{min-height:42px;padding:10px;line-height:1.2}
      .tree-line{display:flex;align-items:center;min-width:0;box-sizing:border-box}.tree-toggle,.tree-spacer{flex:0 0 24px;width:24px;padding:4px 0;text-align:center}.tree-group-title{padding:8px}.tree-select{flex:1;min-width:0;border-radius:0;text-align:left;padding:4px;grid-template-columns:22px minmax(0,1fr);column-gap:6px;row-gap:2px}.tree-select .object-name{grid-column:2;grid-row:1}.tree-select .object-description{grid-column:2;grid-row:2}.tree-select .object-current-id{grid-column:2;grid-row:3}.tree-select .object-prefix{display:none}.tree-select .object-own{grid-column:2;grid-row:4}.tree-select .object-name,.tree-select .object-description,.tree-select .object-current-id{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tree-select .object-icon{grid-column:1;grid-row:1 / 3}.tree-select .object-own:empty{display:none}.tree-select.area-row{grid-template-columns:22px minmax(0,1fr)}.tree-select.area-row .object-own{grid-column:2;grid-row:2}.tree-select::after{display:none}[role=treeitem][aria-selected=true] > .tree-line{background:var(--secondary-background-color,#eee)}.tree-line:hover{background:var(--secondary-background-color,#eee)}.tree-line .object-link{flex-basis:28px;width:28px;--mdc-icon-size:18px}.tree-line .conflict-jump{padding:4px;font-size:.8em}
      #editor-dialog #object::after{display:none}
      @media(max-width:700px){#editor-dialog .object-filters{flex-wrap:nowrap;align-content:normal;overflow-x:auto;white-space:nowrap}#editor-dialog .object-filters > *{flex-shrink:0}#editor-dialog[open]{grid-template-rows:32px 40px minmax(0,1fr) 56px}.tree-layout{grid-template-columns:1fr;grid-template-rows:minmax(100px,1fr) minmax(220px,1fr);gap:8px}.editor-pane{grid-template-rows:16px 66px auto 40px auto minmax(0,1fr)}#editor-dialog #segment{height:40px}.editor-pane .tools{font:inherit}.tree-select .object-description,.tree-select .object-current-id{display:none}}
      .virtual-tree-surface{position:relative;width:100%;contain:layout style}.virtual-tree-item{position:absolute;inset-inline:0;overflow:hidden;box-sizing:border-box}.virtual-tree-item > .tree-line{height:100%;content-visibility:visible;contain-intrinsic-size:none}.virtual-tree-item .tree-select{height:100%;box-sizing:border-box;align-content:center;overflow:hidden}.virtual-tree-item .object-own{flex-wrap:nowrap;overflow:hidden}.virtual-tree-item .id-chip{flex-shrink:0}#object-list{padding:0;position:relative;overflow-anchor:none}
      .id-missing{font:inherit;font-size:.75em;color:var(--secondary-text-color,#666);background:color-mix(in srgb,var(--primary-text-color,#222) 7%,var(--card-background-color,white));padding:2px 6px;border-radius:4px;white-space:nowrap}
      .virtual-tree-item.missing-segment:before{content:"";position:absolute;inset-inline-start:0;top:5px;bottom:5px;width:4px;border-radius:0 3px 3px 0;background:var(--id-missing-segment-color,#9676be);z-index:1;pointer-events:none}
      #editor-dialog[open]{grid-template-rows:32px auto minmax(0,1fr) 64px}
      #editor-dialog .object-filters{flex-wrap:wrap;overflow:visible;white-space:normal;min-height:44px}
      @media(max-width:700px){#editor-dialog[open]{grid-template-rows:32px auto minmax(0,1fr) 56px}#editor-dialog .object-filters{flex-wrap:wrap;white-space:normal;overflow:visible}}
      .bulk-tools{min-width:0;min-height:32px}.bulk-tools button{padding:6px 12px;text-align:start;white-space:normal;overflow-wrap:anywhere}
      .editor-pane{grid-template-rows:18px 66px auto 48px auto auto minmax(0,1fr)}
      .editor-footer{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:18px}
      .tree-footer{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}.missing-navigation{display:flex;gap:2px;flex-wrap:wrap;margin-inline-start:auto;justify-content:flex-end}.missing-navigation button{font-size:.8em;padding:6px;white-space:nowrap}.editor-footer .actions{justify-self:end}
      #editor-dialog[open]{grid-template-rows:32px auto minmax(0,1fr) auto}.editor-footer{min-height:64px}
      .preview-selection{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:12px 0}.preview-selection label{display:flex;align-items:center;gap:8px;margin:0;font:inherit}.preview-selection input{width:18px;height:18px;padding:0;flex:0 0 18px}#preview-summary,#preview-selected{font-size:.9em;color:var(--secondary-text-color,#666)}
      @media(max-width:700px){.editor-pane{grid-template-rows:16px 66px auto 40px auto auto minmax(0,1fr)}.editor-footer{grid-template-columns:1fr;gap:4px}.editor-footer .count{max-width:none}#editor-dialog[open]{grid-template-rows:32px auto minmax(0,1fr) auto}.missing-navigation button{white-space:normal}}
      .preview-backup{margin-top:16px;padding:12px;background:var(--secondary-background-color,#eee);border-radius:8px}.preview-backup label{display:flex;gap:8px;align-items:flex-start;font:inherit;margin:0}.preview-backup input{width:18px;height:18px;flex:0 0 18px;padding:0;margin:2px 0}.preview-backup p{font-size:.85em;color:var(--secondary-text-color,#666);margin:8px 0}.preview-backup a{font-size:.85em;color:var(--primary-color)}#preview-progress{font-size:.9em;overflow-wrap:anywhere}
      #preview-dialog{width:min(1040px,calc(100vw - 32px))}#preview-rows{position:relative;overflow:auto;overscroll-behavior:contain;height:min(42dvh,var(--preview-tree-height,400px));min-height:48px;border:1px solid var(--divider-color,#ddd);border-radius:8px}.preview-treeitem{position:absolute;box-sizing:border-box;left:0;right:0;display:flex;align-items:center;gap:8px;padding:6px 12px 6px calc(8px + var(--depth,0)*20px);min-width:0}.preview-treeitem:hover{background:var(--secondary-background-color,#eee)}.preview-treeitem input{flex:0 0 18px;width:18px;height:18px;min-height:0;padding:0;margin:0}.preview-treeitem .tree-toggle{flex:0 0 24px;width:24px;padding:6px 0}.preview-treeitem .tree-spacer{flex:0 0 24px;width:24px}.preview-node-content{flex:1;min-width:0}.preview-node-name{display:flex;align-items:center;gap:6px;min-width:0;font-size:.95em;line-height:22px}.preview-node-name span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.preview-node-name ha-icon{flex:0 0 20px;--mdc-icon-size:20px;color:var(--secondary-text-color,#666)}.preview-parent .preview-node-name{font-weight:500}.preview-branch-count{flex:0 0 auto;font-size:.8em;color:var(--secondary-text-color,#666);white-space:nowrap}.preview-treeitem .preview-ids{line-height:1.4;min-width:0;box-sizing:border-box;padding-inline-start:26px}.preview-treeitem .preview-ids code{display:block;width:fit-content;max-width:100%;box-sizing:border-box;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:.85rem;margin-top:2px}.preview-conflict{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:.8em;line-height:18px}.preview-empty{margin:0;padding:12px;font-size:.9em;color:var(--secondary-text-color,#666)}
      .virtual-tree-item.new-object:before{content:"";position:absolute;inset-inline-start:0;top:5px;bottom:5px;width:4px;border-radius:0 3px 3px 0;background:var(--id-new-object-color,#287044);z-index:1;pointer-events:none}
      .id-missing.new-object{color:var(--primary-text-color,#222);background:color-mix(in srgb,var(--success-color,#0f9d58) 22%,var(--card-background-color,white))}
      .tree-select:has(.id-missing){grid-template-columns:22px minmax(0,1fr) minmax(60px,35%)}.tree-select .object-own:has(.id-missing){grid-column:3;grid-row:1 / 5;align-self:center;justify-self:end;max-width:100%;justify-content:flex-end;flex-wrap:wrap}
    </style><header><ha-menu-button></ha-menu-button><h1>Entity ID Manager</h1></header><main><h2>${w.title}</h2><p>${w.intro}</p><div class="main-actions"><button id="open" class="primary">${w.open}</button><button id="preview-open" class="primary">${w.preview}</button></div><label class="automatic"><input id="automatic" type="checkbox" disabled> ${w.automatic}</label><p id="status" role="status"></p></main>
    <dialog id="editor-dialog"><div class="heading"><button id="close" aria-label="${w.close}">×</button><h2>${w.title}</h2></div><div class="object-filters" role="group" aria-label="${this.words === WORDS.ru ? "Фильтр списка" : "List filter"}"><span>${this.words === WORDS.ru ? "Фильтр:" : "Filter:"}</span><button id="filter-all"></button><button id="filter-missing"></button><button id="filter-pending"></button><button id="filter-saved"></button><button id="filter-draft"></button><button id="conflict-filter"></button><button id="filter-scope" hidden></button><span id="check-status" role="status"></span></div><div class="tree-layout"><section class="tree-pane"><div id="object-dropdown"><input id="object-search" type="search" aria-label="${w.search}" placeholder="${w.search}" autocomplete="off"><div id="object-list" role="tree" aria-label="${w.choose}"></div></div></section><section class="editor-pane"><label id="object-label">${w.choose}</label><div class="picker"><div class="selected-row"><div id="object" class="object-row" aria-labelledby="object-label"></div><span id="selected-link"></span></div></div><div class="segment-heading"><label for="segment">${w.segment}</label><label id="omit-label"><input id="omit-segment" type="checkbox"><span>${this.words === WORDS.ru ? "Без собственного сегмента ID" : "No own ID segment"}</span></label></div><input id="segment" type="text" autocomplete="off" autocapitalize="none" spellcheck="false"><div class="tools"><button id="from-name"></button><button id="from-current-id" hidden></button><button id="clear">${w.clear}</button><button id="reset">${w.reset}</button></div><div class="bulk-tools"><button id="bulk-copy"></button></div><div class="editor-details"><p id="target-id"></p><div id="omit-suggestion" hidden><span id="omit-reason"></span> <button id="omit-accept"></button></div><div id="bulk-choice" hidden><p id="bulk-question"></p><button id="bulk-empty"></button><button id="bulk-all"></button><button id="bulk-cancel"></button></div><div id="bulk-result" hidden><span id="bulk-message" role="status"></span><button id="bulk-undo"></button></div><p id="validation" class="error" role="status"></p><div id="conflict-detail" class="error" role="status"></div><button id="conflict-more" hidden></button><button id="copy-id" hidden></button><p id="copy-status" role="status" hidden></p><p id="error" class="error" role="alert"></p></div></section></div><div class="editor-footer"><div class="tree-footer"><p id="count" class="count"></p><div class="missing-navigation"><button id="missing-prev"></button><button id="missing-next"></button></div></div><div class="actions"><button id="cancel">${w.cancel}</button><button id="confirm" class="primary">${w.confirm}</button></div></div></dialog><dialog id="preview-dialog"><div class="heading"><button id="preview-close" aria-label="${w.close}">×</button><h2>${w.preview}</h2></div><p>${w.references}</p><div id="preview-summary" role="status"></div><div class="preview-selection"><label><input id="preview-select-all" type="checkbox"><span id="preview-select-label"></span></label><button id="preview-select-none"></button></div><div id="preview-rows"></div><p id="preview-selected" role="status"></p><div class="preview-backup"><label><input id="preview-backup" type="checkbox" checked><span id="preview-backup-label"></span></label><p id="preview-backup-description"></p><a href="/config/backup" target="_blank" rel="noopener" id="preview-backup-link"></a></div><p id="preview-progress" role="status"></p><p id="preview-error" class="error" role="alert"></p><div class="actions"><button id="preview-cancel">${w.cancel}</button><button id="preview-apply" class="primary" disabled>${w.apply}</button></div></dialog>`;
    const q = (s) => this.shadowRoot.querySelector(s);
    const menu = q("ha-menu-button");
    if (menu) menu.hass = this._hass;
    q("#open").onclick = () => this.open();
    q("#preview-open").onclick = () => this.openPreview();
    q("#automatic").onchange = () => this.setAutomatic();
    q("#missing-prev").onclick = () => this.navigateObject(-1);
    q("#missing-next").onclick = () => this.navigateObject(1);
    q("#preview-select-all").onchange = event => this.selectPreview(event.target.checked);
    q("#preview-select-none").onclick = () => this.selectPreview(false);
    q("#preview-close").onclick = q("#preview-cancel").onclick = () =>
      this.closePreview();
    q("#preview-dialog").addEventListener("cancel", (event) => {
      event.preventDefault();
      this.closePreview();
    });
    q("#preview-apply").onclick = () => this.applyPreview();
    q("#object-search").oninput = () => this.renderOptions();
    q("#object-search").onkeydown = (event) => {
      if (event.key === "Escape" && event.target.value && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        event.target.value = "";
        this.renderOptions();
        return;
      }
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      this.navigateObject(event.shiftKey ? -1 : 1, {keepSearchFocus: true});
    };
    q("#object-list").tabIndex = 0;
    q("#object-list").onkeydown = (event) => {
      if (!this.treeModel) return;
      const current = event.target.closest("[data-node-key]");
      let index = this.treeModel.rows.findIndex(
        (row) => row.key === current?.dataset.nodeKey,
      );
      if (index < 0) index = 0;
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        index =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? this.treeModel.rows.length - 1
              : Math.max(
                  0,
                  Math.min(
                    this.treeModel.rows.length - 1,
                    index + (event.key === "ArrowDown" ? 1 : -1),
                  ),
                );
        this.focusTreeRow(this.treeModel.rows[index]?.key);
      }
      if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        const row = this.treeModel.rows[index];
        if (!row) return;
        if (row.hasChildren && (event.key === "ArrowRight") !== row.expanded) {
          this.treeModel.toggle(row.key);
          this.renderOptions();
          this.focusTreeRow(row.key);
        } else if (event.key === "ArrowLeft")
          this.focusTreeRow(row.node.parentKey);
        else this.focusTreeRow(this.treeModel.rows[index + 1]?.key);
      }
    };
    q("#omit-accept").onclick = () => {
      if (!this.omitSuggestion || this.busy) return;
      this.store.omit(this.selected.entities, true);
      this.fill();
    };
    q("#omit-segment").onchange = (e) => {
      this.store.omit(this.selected.entities, e.target.checked);
      this.fill();
    };
    q("#segment").oninput = (e) => {
      this.store.set(this.kind, this.selected[this.kind], e.target.value);
      this.refresh();
    };
    q("#from-current-id").onclick = () => {
      const id = this.selected.entities;
      const value = this.store.currentIdSegment(id);
      if (this.kind !== "entities" || !value || !(value === "-" || SEGMENT.test(value))) return;
      if (value === "-") this.store.omit(id, true);
      else this.store.set("entities", id, value);
      this.fill();
    };
    q("#from-name").onclick = () => {
      this.store.set(this.kind, this.selected[this.kind], this.store.defaultSegment(this.kind, this.selected[this.kind]));
      this.fill();
    };
    q("#clear").onclick = () => {
      this.store.set(this.kind, this.selected[this.kind], "");
      this.fill();
    };
    q("#reset").onclick = () => {
      this.store.reset(this.kind, this.selected[this.kind]);
      this.fill();
    };
    for (const id of ["close", "cancel"])
      q(`#${id}`).onclick = () => this.cancel();
    q("#bulk-copy").onclick = () => {
      const key = this.kind,
        id = this.selected[key],
        value = this.store.value(key, id);
      const different = this.store
        .namesakeTargets(key, id, true)
        .filter(
          (object) =>
            this.store.value(key, object.id) &&
            this.store.value(key, object.id) !== value,
        );
      if (different.length) {
        this.bulkPending = { key, id, value };
        this.refresh();
      } else this.applyBulk(key, id, false);
    };
    q("#bulk-empty").onclick = () =>
      this.applyBulk(this.bulkPending.key, this.bulkPending.id, false);
    q("#bulk-all").onclick = () =>
      this.applyBulk(this.bulkPending.key, this.bulkPending.id, true);
    q("#bulk-cancel").onclick = () => {
      this.bulkPending = null;
      this.refresh();
    };
    q("#bulk-undo").onclick = () => {
      const count = this.store.undoBulk();
      this.bulkMessage = `${this.words === WORDS.ru ? "Отменено изменений" : "Changes undone"}: ${count}`;
      this.fill();
    };
    q("#confirm").onclick = () => this.save();
    q("#conflict-more").onclick = () => {
      this.expandedConflict =
        this.expandedConflict === this.selected.entities
          ? null
          : this.selected.entities;
      this.refresh();
    };
    for (const mode of ["filter-all", "filter-missing", "filter-pending", "filter-saved", "filter-draft", "conflict-filter", "filter-scope"]) {
      q(`#${mode}`).onclick = (event) => {
        event.stopPropagation();
        this.objectFilter = mode.startsWith("filter-") && mode !== "filter-scope" ? mode.slice(7) : "all";
        this.conflictOnly = mode === "conflict-filter" || mode === "filter-scope";
        this.conflictScope = mode === "filter-scope" ? this.scopeChoice : null;
        this.refresh();
        this.togglePicker(true);
      };
    }
    q("#copy-id").onclick = () => this.copyCurrentId();
    q("dialog").addEventListener("cancel", (e) => {
      e.preventDefault();
      this.cancel();
    });
    q("dialog").onclick = (e) => {
      if (e.target === q("dialog")) {
        const rect = e.target.getBoundingClientRect();
        if (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        )
          this.cancel();
      }
    };
    for (const button of this.shadowRoot.querySelectorAll("[data-kind]"))
      button.onclick = () => {
        this.kind = button.dataset.kind;
        if (this.kind !== "entities") this.conflictScope = null;
        this.selectKind();
      };
  }
  async loadAutomatic() {
    const checkbox = this.shadowRoot.querySelector("#automatic");
    try {
      const data = await this._hass.callWS({
        type: "entity_id_manager/editor/get",
      });
      checkbox.checked = Boolean(data.auto_new);
      checkbox.disabled = false;
    } catch (error) {
      this.shadowRoot.querySelector("#status").textContent =
        `${this.words.loadError} ${error.message || ""}`;
    }
  }
  async setAutomatic() {
    const checkbox = this.shadowRoot.querySelector("#automatic"),
      requested = checkbox.checked;
    checkbox.disabled = true;
    try {
      await this._hass.callWS({
        type: "entity_id_manager/automatic",
        enabled: requested,
      });
    } catch (error) {
      checkbox.checked = !requested;
      this.shadowRoot.querySelector("#status").textContent =
        error.message || this.words.failed;
    } finally {
      checkbox.disabled = false;
    }
  }
  closePreview() {
    if (this.previewBusy) return;
    this.shadowRoot.querySelector("#preview-dialog").close();
    this.previewVirtualTree?.destroy();
    this.previewVirtualTree = null;
    this.previewModel = null;
    this.previewRows = [];
  }
  selectPreview(selected) {
    if (this.previewBusy) return;
    this.previewModel?.select(null, selected);
    this.updatePreviewControls();
  }
  updatePreviewControls() {
    const q = (s) => this.shadowRoot.querySelector(s), ru = this.words === WORDS.ru;
    const {total, available, conflicts, selected: count} = this.previewModel?.stats() ||
      {total:0, available:0, conflicts:0, selected:0};
    q("#preview-summary").textContent = ru
      ? `К переименованию: ${total} · Доступно: ${available} · Конфликты: ${conflicts}`
      : `To rename: ${total} · Available: ${available} · Conflicts: ${conflicts}`;
    q("#preview-select-label").textContent = `${ru ? "Выбрать все доступные" : "Select all available"} (${available})`;
    q("#preview-select-none").textContent = ru ? "Снять выбор" : "Clear selection";
    q("#preview-select-all").checked = available > 0 && count === available;
    q("#preview-select-all").indeterminate = count > 0 && count < available;
    q("#preview-select-all").disabled = this.previewBusy || !available;
    q("#preview-select-none").disabled = this.previewBusy || !count;
    q("#preview-backup-label").textContent = ru ? "Создать резервную копию Home Assistant перед применением" : "Create a Home Assistant backup before applying";
    q("#preview-backup-description").textContent = ru ? "Настройки HA, реестры, панели, автоматизации, скрипты и база данных. В HA OS также сохраняются дополнения и дополнительные папки. Применение начнётся после завершения копирования." : "HA configuration, registries, dashboards, automations, scripts and database. On HA OS, apps and additional folders are included too. Changes start after the backup completes.";
    q("#preview-backup-link").textContent = ru ? "Резервные копии Home Assistant" : "Home Assistant backups";
    q("#preview-backup").disabled = this.previewBusy;
    q("#preview-selected").textContent = ru ? `Выбрано: ${count} из ${available}` : `Selected: ${count} of ${available}`;
    q("#preview-apply").textContent = `${ru ? "Применить" : "Apply"} (${count})`;
    q("#preview-apply").disabled = this.previewBusy || !count;
    for (const selector of ["#preview-close", "#preview-cancel"])
      q(selector).disabled = Boolean(this.previewBusy);
    this.previewVirtualTree?.render();
  }
  renderPreviewRows() {
    if (!this.previewModel || !this.previewVirtualTree) return;
    const viewport = this.shadowRoot.querySelector("#preview-rows");
    viewport.style.setProperty("--preview-tree-height", `${this.previewTreeHeight}px`);
    this.previewVirtualTree.setRows(this.previewModel.rows);
  }
  createPreviewRow(row) {
    const {node} = row, item = document.createElement("div");
    item.className = `preview-treeitem${node.rename ? "" : " preview-parent"}`;
    item.setAttribute("role", "treeitem");
    item.tabIndex = -1;
    item.dataset.nodeKey = node.key;
    item.style.setProperty("--depth", node.depth);
    if (node.children.length) {
      const toggle = document.createElement("button");
      toggle.className = "tree-toggle";
      toggle.dataset.nodeKey = node.key;
      toggle.onclick = () => {
        if (this.previewBusy) return;
        this.previewModel.toggle(node.key);
        this.renderPreviewRows();
      };
      item.append(toggle);
    } else {
      const spacer = document.createElement("span");
      spacer.className = "tree-spacer";
      item.append(spacer);
    }
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.nodeKey = node.key;
    if (node.rename) {
      checkbox.dataset.previewEntity = "true";
      checkbox.value = node.rename.registry_id;
      checkbox.dataset.conflict = String(Boolean(node.rename.conflict));
    } else checkbox.dataset.previewBranch = node.key;
    checkbox.onchange = () => {
      if (this.previewBusy) return;
      this.previewModel.select(node.key, checkbox.checked);
      this.updatePreviewControls();
    };
    const name = node.object?.name || this.words.noArea;
    checkbox.setAttribute("aria-label", node.rename ? name :
      `${this.words === WORDS.ru ? "Выбрать все доступные в" : "Select all available in"} «${name}»`);
    const content = document.createElement("div");
    content.className = "preview-node-content";
    const heading = document.createElement("div");
    heading.className = "preview-node-name";
    const icon = document.createElement("ha-icon");
    icon.setAttribute("icon", node.object?.icon || (node.kind === "entities" ? "mdi:shape" :
      node.kind === "devices" ? "mdi:devices" : "mdi:floor-plan"));
    const label = document.createElement("span");
    label.textContent = name;
    label.title = name;
    heading.append(icon, label);
    content.append(heading);
    if (node.rename) {
      const ids = document.createElement("div");
      ids.className = "preview-ids";
      for (const [kind, value] of [["removed", node.rename.old], ["added", node.rename.new]]) {
        const code = document.createElement("code");
        code.className = `id-chip ${kind}`;
        code.textContent = value;
        code.title = value;
        ids.append(code);
      }
      if (node.rename.conflict) {
        const reason = document.createElement("span");
        reason.className = "preview-conflict error";
        reason.textContent = this.words[node.rename.conflict] || node.rename.conflict;
        reason.title = reason.textContent;
        ids.append(reason);
      }
      content.append(ids);
    }
    item.append(checkbox, content);
    if (!node.rename) {
      const count = document.createElement("span");
      count.className = "preview-branch-count";
      item.append(count);
    }
    return item;
  }
  updatePreviewRow(item, row) {
    const {node} = row, checkbox = item.querySelector("input");
    const mixed = node.selected > 0 && node.selected < node.available;
    checkbox.checked = node.available > 0 && node.selected === node.available;
    checkbox.indeterminate = mixed;
    checkbox.disabled = Boolean(this.previewBusy || !node.available);
    item.setAttribute("aria-level", node.depth + 1);
    item.setAttribute("aria-posinset", row.pos);
    item.setAttribute("aria-setsize", row.size);
    item.setAttribute("aria-checked", mixed ? "mixed" : String(checkbox.checked));
    item.setAttribute("aria-disabled", String(checkbox.disabled));
    const toggle = item.querySelector(".tree-toggle");
    if (toggle) {
      item.setAttribute("aria-expanded", String(row.expanded));
      toggle.textContent = row.expanded ? "▾" : "▸";
      toggle.disabled = Boolean(this.previewBusy);
      toggle.setAttribute("aria-label", row.expanded
        ? (this.words === WORDS.ru ? "Свернуть" : "Collapse")
        : (this.words === WORDS.ru ? "Развернуть" : "Expand"));
    }
    const count = item.querySelector(".preview-branch-count");
    if (count) {
      count.textContent = `${node.selected} / ${node.available}`;
      count.title = this.words === WORDS.ru
        ? `Выбрано: ${node.selected} · Доступно: ${node.available} · Конфликты: ${node.total - node.available}`
        : `Selected: ${node.selected} · Available: ${node.available} · Conflicts: ${node.total - node.available}`;
    }
  }
  async openPreview() {
    if (this.busy || this.previewBusy || this.previewLoading) return;
    const q = (s) => this.shadowRoot.querySelector(s),
      w = this.words;
    q("#preview-open").disabled = true;
    this.previewLoading = true;
    try {
      const [changes, snapshot] = await Promise.all([
        this._hass.callWS({type: "entity_id_manager/preview"}),
        this._hass.callWS({type: "entity_id_manager/editor/get"}),
      ]);
      if (!this.isConnected) return;
      this.previewRows = changes;
      this.previewModel = new PreviewTreeModel(snapshot.objects, changes);
      this.previewTreeHeight = Math.max(48, this.previewModel.height);
      this.previewVirtualTree?.destroy();
      q("#preview-rows").replaceChildren();
      q("#preview-rows").scrollTop = 0;
      q("#preview-rows").setAttribute("role", "tree");
      q("#preview-rows").setAttribute("aria-label", w.preview);
      q("#preview-error").textContent = "";
      q("#preview-progress").textContent = "";
      q("#preview-backup").checked = true;
      this.previewVirtualTree = new VirtualTree(q("#preview-rows"),
        row => this.createPreviewRow(row), (item, row) => this.updatePreviewRow(item, row));
      if (!changes.length) {
        const empty = document.createElement("p");
        empty.className = "preview-empty";
        empty.textContent = w.noChanges;
        q("#preview-rows").append(empty);
      }
      q("#preview-rows").onkeydown = event => {
        if (this.previewBusy || !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const rows = this.previewModel.rows;
        const key = event.target.closest("[data-node-key]")?.dataset.nodeKey;
        const current = rows.findIndex(row => row.key === key);
        const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1
          : Math.max(0, Math.min(rows.length - 1, current + (event.key === "ArrowDown" ? 1 : -1)));
        if (!rows[next]) return;
        this.previewVirtualTree.reveal(rows[next].key);
        const item = this.previewVirtualTree.items.get(rows[next].key);
        (item?.querySelector("input:not(:disabled)") || item?.querySelector(".tree-toggle") || item)?.focus({preventScroll:true});
      };
      this.updatePreviewControls();
      q("#preview-dialog").showModal();
      this.renderPreviewRows();
    } catch (error) {
      q("#status").textContent = error.message || w.loadError;
    } finally {
      this.previewLoading = false;
      q("#preview-open").disabled = false;
    }
  }
  async applyPreview() {
    if (this.previewBusy) return;
    const q = (s) => this.shadowRoot.querySelector(s);
    const rows = (this.previewModel?.selectedRows() || [])
      .map(({ registry_id, old, new: next }) => ({
        registry_id,
        old,
        new: next,
      }));
    if (!rows.length) return;
    const backup = q("#preview-backup").checked;
    q("#preview-error").textContent = "";
    q("#preview-progress").textContent = this.words === WORDS.ru
      ? backup ? "Резервное копирование Home Assistant и применение изменений… Не закрывайте окно." : "Применение изменений…"
      : backup ? "Backing up Home Assistant and applying changes… Keep this window open." : "Applying changes…";
    this.previewBusy = true;
    this.updatePreviewControls();
    try {
      const result = await this._hass.callWS({
        type: "entity_id_manager/apply",
        rows,
        backup,
      });
      this.previewBusy = false;
      this.closePreview();
      const report = result.references;
      const ru = this.words === WORDS.ru;
      const lines = [`${this.words.applied}: ${result.count}`];
      if (report) {
        if (report.homeassistant_backup) lines.push(`${ru ? "Резервная копия HA" : "HA backup"}: ${report.homeassistant_backup}`);
        lines.push(`${ru ? "Обновлено ссылок" : "References updated"}: ${report.references}`);
        if (report.backup) lines.push(`${ru ? "Резервная копия" : "Backup"}: ${report.backup}`);
        if (report.restart_required?.length) lines.push(`${ru ? "Для применения настроек нужен перезапуск HA" : "Restart HA to apply settings"}: ${report.restart_required.join(", ")}`);
      }
      q("#status").textContent = lines.join("\n");
    } catch (error) {
      q("#preview-error").textContent =
        `${this.words.previewError} ${error.message || ""}`;
    } finally {
      q("#preview-progress").textContent = "";
      this.previewBusy = false;
      this.updatePreviewControls();
    }
  }
  async open() {
    if (this.busy || this.previewBusy || this.previewLoading) return;
    this.busy = true;
    const q = (s) => this.shadowRoot.querySelector(s),
      w = this.words;
    q("#open").disabled = true;
    q("#status").textContent = "";
    try {
      const snapshot = await this._hass.callWS({
        type: "entity_id_manager/editor/get",
      });
      if (!this.isConnected) return;
      this.store = new DraftStore(snapshot, this.words === WORDS.ru ? "ru" : "en");
      this.bulkPending = null;
      this.bulkMessage = "";
      this.bulkSource = null;
      this.conflicts = {};
      this.conflictOnly = false;
      this.objectFilter = "all";
      this.conflictScope = null;
      this.scopeChoice = null;
      this.expandedConflict = null;
      this.checkKey = null;
      this.checkError = "";
      this.selected = {};
      this.kind = "areas";
      this.virtualTree?.destroy();
      this.treeModel?.destroy();
      this.treeModel = new TreeModel(this.store, this.words.noArea);
      this.entityLookup = new Map(
        this.store.objects.entities.map((object) => [object.id, object]),
      );
      this.indexedConflicts = null;
      q("#object-search").value = "";
      this.busy = false;
      q("#error").textContent = "";
      const initial = this.treeModel.firstUnset();
      this.navigationKey = initial?.key;
      if (initial) {
        this.kind = initial.kind;
        this.selected[initial.kind] = initial.object.id;
      }
      q("#object-list").scrollTop = 0;
      this.selectKind();
      q("dialog").showModal();
      if (initial) {
        this.revealTreeObject(initial.kind, initial.object.id, {align: "start"});
        this.focusTreeRow(initial.key);
      }
    } catch (error) {
      q("#status").textContent = `${w.loadError} ${error.message || ""}`;
    } finally {
      this.busy = false;
      q("#open").disabled = false;
    }
  }
  selectKind() {
    if (!this.store) return;
    this.closePicker();
    const rows = [...this.store.objects[this.kind]].sort((a, b) =>
      this.compareObjects(a, b),
    );
    if (!rows.some((o) => o.id === this.selected[this.kind]))
      this.selected[this.kind] = rows[0]?.id || "";
    for (const button of this.shadowRoot.querySelectorAll("[data-kind]"))
      button.setAttribute(
        "aria-selected",
        String(button.dataset.kind === this.kind),
      );
    this.fill();
  }
  compareObjects(a, b) {
    if (this.kind !== "areas") {
      const unassigned = Number(!a.area_name) - Number(!b.area_name);
      if (unassigned) return unassigned;
    }
    if (this.kind !== "areas") {
      const area = (a.area_name || "").localeCompare(b.area_name || "");
      if (area) return area;
    }
    if (this.kind === "entities") {
      const missing = Number(!a.device_name) - Number(!b.device_name);
      if (missing) return missing;
      const device = (a.device_name || "").localeCompare(b.device_name || "");
      if (device) return device;
    }
    return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  }
  cardLink(object) {
    const link = document.createElement("a");
    link.className = "object-link";
    link.href =
      this.kind === "areas"
        ? `/config/areas/area/${encodeURIComponent(object.id)}`
        : this.kind === "devices"
          ? `/config/devices/device/${encodeURIComponent(object.id)}`
          : `/config/entities?more-info-entity-id=${encodeURIComponent(object.entity_id || object.name)}`;
    link.target = "_blank";
    link.rel = "noopener";
    link.title = this.words.openCard;
    link.setAttribute(
      "aria-label",
      `${this.words.openCard}: ${this.objectLabel(object)}`,
    );
    const icon = document.createElement("ha-icon");
    icon.icon = "mdi:open-in-new";
    link.append(icon);
    return link;
  }
  objectLabel(object) {
    if (this.kind === "areas") return object.name;
    if (this.kind === "devices")
      return `${object.area_name || this.words.noArea}/${object.name}`;
    return `${object.area_name || this.words.noArea}/${object.device_name || this.words.noDevice}/${object.name}`;
  }
  renderObject(node, object) {
    node.replaceChildren();
    node.classList.toggle("area-row", this.kind === "areas");
    if (!object) return;
    const state = object.entity_id
      ? this._hass.states?.[object.entity_id]
      : null;
    const icon = document.createElement(state ? "ha-state-icon" : "ha-icon");
    icon.className = "object-icon";
    icon.setAttribute("aria-hidden", "true");
    if (state) {
      icon.hass = this._hass;
      icon.stateObj = state;
      if (object.icon) icon.icon = object.icon;
    } else {
      const domain = object.entity_id?.split(".")[0];
      const defaults = {
        sensor: "mdi:eye",
        binary_sensor: "mdi:radiobox-marked",
        switch: "mdi:toggle-switch",
        light: "mdi:lightbulb",
        cover: "mdi:window-shutter",
        climate: "mdi:thermostat",
        text: "mdi:form-textbox",
        select: "mdi:form-select",
        number: "mdi:numeric",
        button: "mdi:gesture-tap-button",
      };
      icon.icon =
        object.icon ||
        (this.kind === "areas"
          ? "mdi:floor-plan"
          : this.kind === "devices"
            ? "mdi:devices"
            : defaults[domain] || "mdi:shape");
    }
    node.append(icon);
    const name = document.createElement("span");
    name.className = "object-name";
    name.textContent = this.objectLabel(object);
    if (object.entity_id) name.title = object.entity_id;
    const text = document.createElement("span");
    text.className = "object-text";
    text.append(name);
    if (object.description) {
      const description = document.createElement("span");
      description.className = "object-description";
      description.textContent = object.description;
      text.append(description);
    }
    if (object.entity_id) {
      const fullId = document.createElement("span");
      fullId.className = "object-current-id";
      fullId.textContent = object.entity_id;
      text.append(fullId);
    }
    node.append(text);
    const parentRow = document.createElement("span");
    parentRow.className = "object-prefix";
    const ownRow = document.createElement("span");
    ownRow.className = "object-own";
    node.append(parentRow, ownRow);
    if (this.kind === "entities" && this.objectConflicts(object).length) {
      const warning = document.createElement("ha-icon");
      warning.icon = "mdi:alert-circle";
      warning.className = "object-conflict";
      warning.title = this.words.conflicts;
      warning.setAttribute("aria-label", this.words.conflicts);
      ownRow.append(warning);
    }
    const prefix = this.store.prefix(this.kind, object);
    if (prefix) {
      const chip = document.createElement("span");
      chip.className = "id-chip prefix";
      for (const [index, segment] of this.store
        .parentSegments(this.kind, object)
        .entries()) {
        if (index) chip.append("/");
        const span = document.createElement("span");
        span.className = `parent-segment ${segment.kind}`;
        span.textContent = segment.value;
        chip.append(span);
      }
      parentRow.append(chip);
    }
    const isNew = this.store.isNew(this.kind, object.id);
    if (isNew || !this.store.value(this.kind, object.id)) {
      const missing = document.createElement("span");
      missing.className = `id-missing${isNew ? " new-object" : ""}`;
      missing.textContent = isNew ? (this.words === WORDS.ru ? "Новый" : "New") : (this.words === WORDS.ru ? "Не задан" : "Not set");
      missing.title = isNew ? (this.words === WORDS.ru ? "Новый объект с момента предыдущего подтверждения" : "New object since the previous confirmation") : this.words === WORDS.ru ? "Сегмент ID не задан — используется значение по умолчанию" : "ID segment is not set — the default value is used";
      ownRow.append(missing);
    }
    for (const segment of this.store.segments(this.kind, object.id)) {
      const chip = document.createElement("span");
      chip.className = `id-chip ${segment.kind}`;
      chip.textContent = segment.value === "-" ? (this.words === WORDS.ru ? "<без сегмента>" : "<no segment>") : segment.value;
      ownRow.append(chip);
    }
  }
  renderOptions() {
    if (!this.store || !this.treeModel) return;
    const root = this.shadowRoot.querySelector("#object-list");
    this.treeModel.update({
      query: this.shadowRoot.querySelector("#object-search").value,
      conflictOnly: this.conflictOnly,
      conflicts: this.conflicts,
      scope: this.conflictScope,
      filter: this.objectFilter || "all",
    });
    if (!this.virtualTree)
      this.virtualTree = new VirtualTree(
        root,
        () => {
          const item = document.createElement("div");
          item.className = "virtual-tree-item";
          item.setAttribute("role", "treeitem");
          return item;
        },
        (item, row) => this.renderVirtualRow(item, row),
      );
    this.virtualTree.setRows(this.treeModel.rows);
    this.updateMissingNavigation();
  }
  renderVirtualRow(item, row) {
    const node = row.node,
      previousKind = this.kind;
    const selected =
      previousKind === node.kind &&
      this.selected[node.kind] === node.object?.id;
    item.setAttribute("aria-level", String(node.depth + 1));
    item.setAttribute("aria-posinset", String(row.pos));
    item.setAttribute("aria-setsize", String(row.size));
    if (node.object) item.setAttribute("aria-selected", String(selected));
    if (row.hasChildren)
      item.setAttribute("aria-expanded", String(row.expanded));
    else item.removeAttribute("aria-expanded");
    const signature = JSON.stringify([
      node.object ? this.treeSignature(node) : "",
      selected,
      row.expanded,
      row.hasChildren,
      this.treeModel.query,
      this.conflictOnly,
    ]);
    if (item.dataset.signature === signature) return;
    item.dataset.signature = signature;
    item.classList.toggle("missing-segment", Boolean(node.object && !this.store.value(node.kind, node.object.id)));
    item.classList.toggle("new-object", Boolean(node.object && this.store.isNew(node.kind, node.object.id)));
    const line = document.createElement("div");
    line.className = "tree-line";
    line.style.paddingInlineStart = `${node.depth * 18}px`;
    if (row.hasChildren) {
      const toggle = document.createElement("button");
      toggle.className = "tree-toggle";
      toggle.dataset.nodeKey = node.key;
      toggle.textContent = row.expanded ? "▾" : "▸";
      toggle.setAttribute(
        "aria-label",
        `${row.expanded ? (this.words === WORDS.ru ? "Свернуть" : "Collapse") : this.words === WORDS.ru ? "Развернуть" : "Expand"}: ${node.object?.name || this.words.noArea}`,
      );
      toggle.disabled = Boolean(this.treeModel.query || this.conflictOnly || this.objectFilter && this.objectFilter !== "all");
      toggle.onclick = () => {
        this.treeModel.toggle(node.key);
        this.renderOptions();
      };
      line.append(toggle);
    } else {
      const spacer = document.createElement("span");
      spacer.className = "tree-spacer";
      line.append(spacer);
    }
    if (node.object) {
      this.kind = node.kind;
      const button = document.createElement("button");
      button.className = "tree-select object-row";
      button.dataset.nodeKey = node.key;
      button.dataset.kindId = node.kind;
      button.dataset.objectId = node.object.id;
      button.tabIndex = selected ? 0 : -1;
      this.renderObject(button, node.object);
      button.querySelector(".object-name").textContent = node.object.name;
      button.querySelector(".object-name").title = this.objectLabel(
        node.object,
      );
      button.disabled = this.busy;
      button.onclick = () => {
        this.navigationKey = node.key;
        this.kind = node.kind;
        this.selected[node.kind] = node.object.id;
        this.fill();
      };
      line.append(button);
      const jump = this.conflictJump(node.object);
      if (jump) line.append(jump);
      line.append(this.cardLink(node.object));
      this.kind = previousKind;
    } else {
      const title = document.createElement("span");
      title.className = "tree-group-title";
      title.textContent = this.words.noArea;
      line.append(title);
    }
    item.replaceChildren(line);
  }
  focusTreeRow(key) {
    if (!key || !this.virtualTree) return;
    this.virtualTree.reveal(key);
    const item = this.virtualTree.items.get(key);
    (
      item?.querySelector(".tree-select") || item?.querySelector(".tree-toggle")
    )?.focus({ preventScroll: true });
  }
  revealTreeObject(kind, id, options) {
    const node = [...this.treeModel.nodes.values()].find(
      (node) => node.kind === kind && node.object?.id === id,
    );
    if (!node) return;
    this.treeModel.reveal(node.key);
    this.renderOptions();
    this.virtualTree.reveal(node.key, options);
  }
  selectedTreeKey() {
    const selected = this.treeModel.nodes.get(this.navigationKey);
    if (selected?.kind === this.kind && selected.object?.id === this.selected[this.kind]) return selected.key;
    return [...this.treeModel.nodes.values()].find(node => node.kind === this.kind && node.object?.id === this.selected[this.kind])?.key;
  }
  navigationTarget(direction) {
    if (!this.treeModel) return null;
    const key = this.selectedTreeKey();
    return this.treeModel.query
      ? this.treeModel.adjacentObject(key, direction)
      : this.treeModel.adjacentUnset(key, direction);
  }
  navigateObject(direction, {keepSearchFocus = false} = {}) {
    if (this.busy || !this.treeModel) return;
    this.renderOptions();
    const node = this.navigationTarget(direction);
    if (!node) return;
    this.navigationKey = node.key;
    this.kind = node.kind;
    this.selected[node.kind] = node.object.id;
    this.fill();
    this.revealTreeObject(node.kind, node.object.id);
    if (!keepSearchFocus) this.focusTreeRow(node.key);
  }
  updateMissingNavigation() {
    const ru = this.words === WORDS.ru;
    const searching = Boolean(this.treeModel.query);
    const previous = searching ? (ru ? "↑ Предыдущий результат" : "↑ Previous result") : (ru ? "↑ Предыдущий без сегмента" : "↑ Previous unset");
    const next = searching ? (ru ? "Следующий результат ↓" : "Next result ↓") : (ru ? "Следующий без сегмента ↓" : "Next unset ↓");
    for (const [selector, direction, label] of [["#missing-prev", -1, previous], ["#missing-next", 1, next]]) {
      const button = this.shadowRoot.querySelector(selector);
      button.textContent = label;
      button.disabled = this.busy || !this.navigationTarget(direction);
    }
  }
  positionPicker() {}
  togglePicker() {
    this.renderOptions();
  }
  closePicker() {}
  fill() {
    const value = this.store.value(this.kind, this.selected[this.kind]);
    this.shadowRoot.querySelector("#segment").value = value === "-" ? "" : value;
    this.refresh();
  }
  clearCopyFeedback() {
    this.copyRequest = (this.copyRequest || 0) + 1;
    const status = this.shadowRoot?.querySelector("#copy-status");
    if (status) {
      status.textContent = "";
      status.hidden = true;
    }
  }
  async copyCurrentId() {
    const store = this.store, key = this.kind, id = this.selected[key];
    const value = store?.copyValue(key, id);
    if (!value) return;
    this.clearCopyFeedback();
    const request = this.copyRequest;
    const copied = await writeClipboard(value, this.shadowRoot.querySelector("#editor-dialog"));
    if (this.store !== store || this.kind !== key || this.selected[key] !== id ||
        this.copyRequest !== request || store.copyValue(key, id) !== value) return;
    const status = this.shadowRoot.querySelector("#copy-status");
    status.textContent = `${copied ? this.words.copiedId : this.words.copyFailed}${value}`;
    status.hidden = false;
  }
  refresh({ tree = true } = {}) {
    if (!this.store) return;
    const copySelection = `${this.kind}:${this.selected[this.kind] || ""}`;
    const copyText = this.store.copyValue(this.kind, this.selected[this.kind]);
    if (this.copyStore !== this.store || this.copySelection !== copySelection || this.copyText !== copyText) {
      this.clearCopyFeedback();
      this.copyStore = this.store;
      this.copySelection = copySelection;
      this.copyText = copyText;
    }
    this.scheduleCheck();
    this.scheduleOmitSuggestion();
    const q = (s) => this.shadowRoot.querySelector(s),
      w = this.words,
      id = this.selected[this.kind];
    this.renderObject(q("#object"), this.store.byId[this.kind].get(id));
    const current = this.store.byId[this.kind].get(id);
    q("#selected-link").replaceChildren();
    if (current) {
      const jump = this.conflictJump(current);
      if (jump) q("#selected-link").append(jump);
      q("#selected-link").append(this.cardLink(current));
    }
    if (tree) this.updateTreeRows();
    const issues =
      this.kind === "entities" && current ? this.objectConflicts(current) : [];
    const lines = [
      ...new Set(
        issues.flatMap((issue) => {
          if (!issue.related.length)
            return [`${issue.target}: ${w[issue.reason] || issue.reason}`];
          return issue.related.map((peer) => {
            const object = this.store.byId.entities.get(peer);
            const label = object
              ? `${object.area_name || w.noArea}/${object.device_name || w.noDevice}/${object.name}`
              : peer;
            return `${issue.target}: ${w.conflictWith}: ${label}`;
          });
        }),
      ),
    ];
    const expanded = this.expandedConflict === id;
    q("#conflict-detail").textContent = (
      expanded ? lines : lines.slice(0, 3)
    ).join("\n");
    q("#conflict-detail").hidden = !lines.length;
    q("#conflict-more").hidden = lines.length <= 3;
    q("#conflict-more").textContent =
      this.words === WORDS.ru
        ? expanded
          ? "Свернуть"
          : `Ещё ${lines.length - 3}`
        : expanded
          ? "Show less"
          : `More ${lines.length - 3}`;
    q("#conflict-more").setAttribute("aria-expanded", String(expanded));
    const count = Object.keys(this.conflicts || {}).length;
    const ru = this.words === WORDS.ru;
    q("#filter-all").textContent = ru ? "Все объекты" : "All objects";
    q("#filter-all").setAttribute("aria-pressed", String(!this.conflictOnly && (!this.objectFilter || this.objectFilter === "all")));
    q("#filter-all").disabled = this.busy;
    const labels = {missing: ["Без сегмента", "No segment"], pending: ["К переименованию", "To rename"], saved: ["Сохранённые", "Saved"], draft: ["Черновик", "Draft"]};
    const filterSets = this.store.filterSets();
    for (const [key, label] of Object.entries(labels)) {
      const button = q(`#filter-${key}`);
      button.textContent = `${label[ru ? 0 : 1]} (${filterSets[key].size})`;
      button.setAttribute("aria-pressed", String(!this.conflictOnly && this.objectFilter === key));
      button.disabled = this.busy;
    }
    q("#filter-saved").title = ru ? "Переименование по сохранённым настройкам ещё не применено" : "Renaming based on saved settings has not been applied yet";
    q("#filter-pending").title = ru ? "Итоговый ID отличается от текущего: сохранённые настройки и черновик" : "Resulting ID differs from the current ID: saved settings and draft";
    q("#filter-draft").title = ru ? "Объекты, изменённые в текущем сеансе" : "Objects changed in this session";
    const extracted = this.kind === "entities" ? this.store.currentIdSegment(id) : null;
    q("#from-current-id").hidden = this.kind !== "entities";
    q("#from-current-id").textContent = ru ? "Из текущего ID" : "From current ID";
    q("#from-current-id").disabled = this.busy || !extracted || !(extracted === "-" || SEGMENT.test(extracted));
    q("#from-current-id").title = extracted === "-"
      ? (ru ? "В текущем ID нет собственного сегмента" : "The current ID has no own segment")
      : extracted ? `${ru ? "Подставить" : "Insert"}: ${extracted}`
      : (ru ? "Текущий ID недоступен" : "Current ID is unavailable");
    q("#from-name").textContent = ru ? "Из названия" : "From name";
    q("#from-name").title = ru ? "Заполнить сегмент значением по умолчанию, используемым генератором" : "Fill the segment with the default value used by the generator";
    q("#from-name").disabled = this.busy || !id || !this.store.defaultSegment(this.kind, id);
    q("#conflict-filter").textContent =
      `${ru ? "Все конфликты" : "All conflicts"} (${count})`;
    q("#conflict-filter").setAttribute(
      "aria-pressed",
      String(Boolean(this.conflictOnly && !this.conflictScope)),
    );
    q("#conflict-filter").disabled =
      this.busy || this.checking || Boolean(this.checkError) || !count;
    q("#check-status").textContent =
      this.checkError || (this.checking ? w.conflictCheck : "");
    q("#filter-scope").hidden = !this.scopeChoice;
    if (this.scopeChoice) {
      const scope = this.scopeChoice;
      const scopedCount = this.store.objects.entities.filter(
        (entity) =>
          entity[scope.field] === scope.id &&
          this.conflicts?.[entity.id]?.length,
      ).length;
      q("#filter-scope").textContent = `${scope.label} (${scopedCount})`;
      q("#filter-scope").title = scope.label;
      q("#filter-scope").setAttribute(
        "aria-pressed",
        String(Boolean(this.conflictOnly && this.conflictScope)),
      );
      q("#filter-scope").disabled =
        this.busy || this.checking || Boolean(this.checkError) || !scopedCount;
    }
    q("#copy-id").hidden = !current;
    q("#copy-id").disabled = this.busy || !copyText;
    q("#copy-id").textContent = this.kind === "areas" ? w.copyAreaId : this.kind === "devices" ? w.copyDeviceId : w.copyId;
    q("#copy-id").title = copyText;
    q("#count").textContent = `${w.changed}: ${this.store.count}`;
    q("#validation").textContent = this.store.valid ? "" : w.invalid;
    q("#confirm").disabled =
      this.busy || !this.store.valid || (!this.store.count && !this.store.needsReview);
    q("#confirm").textContent = this.busy ? w.saving : w.confirm;
    q("#omit-suggestion").hidden = !this.omitSuggestion;
    q("#omit-reason").textContent = this.words === WORDS.ru ? "Основная сущность устройства." : "Primary device entity.";
    q("#omit-accept").textContent = this.words === WORDS.ru ? "Убрать собственный сегмент" : "Omit own segment";
    q("#omit-accept").disabled = this.busy;
    q("#omit-label").hidden = this.kind !== "entities";
    q("#omit-segment").checked = this.kind === "entities" && this.store.value(this.kind, id) === "-";
    q("#omit-segment").disabled = this.busy || !id;
    const target = this.kind === "entities" ? this.store.entityTarget(current) : copyText;
    const targetLabel = this.kind === "areas"
      ? (this.words === WORDS.ru ? "Сегмент ID" : "ID segment")
      : this.kind === "devices"
        ? (this.words === WORDS.ru ? "Префикс ID" : "ID prefix")
        : (this.words === WORDS.ru ? "Итоговый ID" : "Resulting ID");
    q("#target-id").hidden = !target;
    q("#target-id").textContent = target ? `${targetLabel}: ${target}` : "";
    q("#segment").disabled = this.busy || !id;
    q("#object").disabled = this.busy || !id;
    q("#clear").disabled = this.busy || !id || !this.store.value(this.kind, id);
    const namesakes = this.store.namesakeTargets(this.kind, id, true);
    const unsetNamesakes = this.store.namesakeTargets(this.kind, id, false);
    const value = this.store.value(this.kind, id);
    q("#bulk-copy").textContent =
      `${this.words === WORDS.ru ? "Применить сегмент к одноимённым объектам" : "Apply segment to objects with the same name"} (${namesakes.length})`;
    q("#bulk-copy").hidden = this.kind === "areas";
    q("#bulk-copy").disabled =
      this.busy || !namesakes.length || !value || !(SEGMENT.test(value) || (this.kind === "entities" && value === "-"));
    if (
      this.bulkPending &&
      (this.bulkPending.key !== this.kind ||
        this.bulkPending.id !== id ||
        this.bulkPending.value !== value)
    )
      this.bulkPending = null;
    const ruBulk = this.words === WORDS.ru;
    q("#bulk-choice").hidden = !this.bulkPending;
    q("#bulk-question").textContent = ruBulk
      ? "У некоторых одноимённых объектов уже задан другой сегмент ID. Какие значения заменить?"
      : "Some matching objects already have different ID segments. Which values should be replaced?";
    q("#bulk-empty").textContent = `${ruBulk ? "Только незаданные" : "Unset only"} (${unsetNamesakes.length})`;
    q("#bulk-all").textContent = `${ruBulk ? "Заменить у всех" : "Replace all"} (${namesakes.length})`;
    q("#bulk-cancel").textContent = w.cancel;
    q("#bulk-result").hidden = !this.bulkMessage ||
      this.bulkSource?.key !== this.kind || this.bulkSource?.id !== id;
    q("#bulk-message").textContent = this.bulkMessage || "";
    q("#bulk-undo").textContent = ruBulk ? "Отменить" : "Undo";
    q("#bulk-undo").hidden = !this.store.bulkUndo;
    for (const selector of [
      "#bulk-empty",
      "#bulk-all",
      "#bulk-cancel",
      "#bulk-undo",
    ])
      q(selector).disabled = this.busy;
    q("#bulk-empty").disabled = this.busy || !unsetNamesakes.length;
    q("#bulk-all").disabled = this.busy || !namesakes.length;
    q("#reset").disabled =
      this.busy || !id || !Object.hasOwn(this.store.drafts[this.kind], id);
    for (const selector of ["#cancel", "#close", "[data-kind]"])
      for (const node of this.shadowRoot.querySelectorAll(selector))
        node.disabled = this.busy;
  }
  applyBulk(key, id, replace) {
    if (!this.store || this.busy) return;
    const count = this.store.copyToNamesakes(key, id, replace);
    this.bulkPending = null;
    this.bulkSource = { key, id };
    this.bulkMessage = `${this.words === WORDS.ru ? "Изменено одноимённых объектов" : "Matching objects changed"}: ${count}`;
    this.fill();
  }
  ensureConflictIndex() {
    if (this.indexedConflicts === this.conflicts) return;
    this.indexedConflicts = this.conflicts;
    this.parentIssues = { areas: new Map(), devices: new Map() };
    this.parentIds = { areas: new Map(), devices: new Map() };
    for (const [id, issues] of Object.entries(this.conflicts || {})) {
      const entity = this.entityLookup?.get(id);
      if (!entity || !issues.length) continue;
      for (const [kind, parent] of [
        ["areas", entity.area_id],
        ["devices", entity.device_id],
      ]) {
        if (!parent) continue;
        if (!this.parentIssues[kind].has(parent)) {
          this.parentIssues[kind].set(parent, []);
          this.parentIds[kind].set(parent, []);
        }
        this.parentIssues[kind].get(parent).push(...issues);
        this.parentIds[kind].get(parent).push(id);
      }
    }
  }
  treeSignature(node) {
    this.ensureConflictIndex();
    return JSON.stringify([
      this.store.segments(node.kind, node.object.id),
      this.store.isNew(node.kind, node.object.id),
      node.kind === "entities"
        ? Boolean(this.conflicts?.[node.object.id]?.length)
        : this.parentIds[node.kind].get(node.object.id)?.length || 0,
      this.busy,
    ]);
  }
  updateTreeRows() {
    this.renderOptions();
    this.store.treeDirty.clear();
  }
  conflictJump(object) {
    if (this.kind === "entities") return null;
    const field = this.kind === "areas" ? "area_id" : "device_id";
    const kind = this.kind;
    this.ensureConflictIndex();
    const ids = this.parentIds[kind].get(object.id) || [];
    const label = `${this.words[kind]}: ${this.objectLabel(object)}`;
    if (!ids.length) return null;
    const button = document.createElement("button");
    button.className = "conflict-jump";
    const icon = document.createElement("ha-icon");
    icon.icon = "mdi:alert-circle";
    icon.className = "object-conflict";
    button.append(icon, document.createTextNode(String(ids.length)));
    button.title = `${this.words.conflicts}: ${ids.length}`;
    button.setAttribute("aria-label", button.title);
    button.disabled = this.busy;
    button.onclick = (event) => {
      event.stopPropagation();
      this.conflictScope = {
        field,
        id: object.id,
        label,
      };
      this.scopeChoice = this.conflictScope;
      this.objectFilter = "all";
      this.conflictOnly = true;
      this.kind = "entities";
      this.selected.entities = ids[0];
      this.selectKind();
      this.togglePicker(true);
    };
    return button;
  }
  objectConflicts(object) {
    if (!this.store) return [];
    if (this.kind === "entities") return this.conflicts?.[object.id] || [];
    if (this.kind === "areas" || this.kind === "devices") {
      this.ensureConflictIndex();
      return this.parentIssues[this.kind].get(object.id) || [];
    }
    return [];
  }
  scheduleOmitSuggestion() {
    const store = this.store;
    const id = this.selected.entities;
    const object = store?.byId.entities.get(id);
    if (this.kind !== "entities" || !object?.omit_candidate || !store.valid ||
        store.value("entities", id) || Object.hasOwn(store.drafts.entities, id)) {
      clearTimeout(this.omitTimer);
      this.omitKey = null;
      this.omitSuggestion = null;
      return;
    }
    const changes = store.changes();
    const key = JSON.stringify([store.revision, id, changes]);
    if (key === this.omitKey && this.omitStore === store) return;
    this.omitKey = key;
    this.omitStore = store;
    this.omitSuggestion = null;
    clearTimeout(this.omitTimer);
    this.omitTimer = setTimeout(async () => {
      let result = null;
      try {
        result = await this._hass.callWS({type: "entity_id_manager/editor/recommend_omit",
          revision: store.revision, entity_id: object.entity_id, changes});
      } catch { /* A suggestion is optional; a failed check must never offer it. */ }
      if (this.store !== store || this.omitKey !== key) return;
      this.omitSuggestion = result;
      this.refresh({tree: false});
    }, 250);
  }
  scheduleCheck() {
    if (!this.store?.valid) {
      clearTimeout(this.checkTimer);
      this.checkKey = null;
      this.conflicts = {};
      this.checking = false;
      this.checkError = "";
      return;
    }
    const store = this.store;
    const changes = store.changes();
    const key = JSON.stringify([store.revision, changes]);
    if (key === this.checkKey) return;
    this.checkKey = key;
    this.checking = true;
    this.checkError = "";
    this.conflicts = {};
    clearTimeout(this.checkTimer);
    this.checkTimer = setTimeout(async () => {
      try {
        const result = await this._hass.callWS({
          type: "entity_id_manager/editor/check",
          revision: store.revision,
          changes,
        });
        if (this.store !== store || this.checkKey !== key) return;
        this.conflicts = result;
      } catch (error) {
        if (this.store !== store || this.checkKey !== key) return;
        this.checkError =
          error.code === "stale_editor"
            ? this.words.stale
            : this.words.checkFailed;
      } finally {
        if (this.store === store && this.checkKey === key) {
          this.checking = false;
          this.refresh();
          if (
            this.conflictOnly ||
            this.shadowRoot.querySelector("#object-search").value.trim()
          )
            this.renderOptions();
        }
      }
    }, 250);
  }
  cancel() {
    if (this.busy) return;
    this.clearCopyFeedback();
    clearTimeout(this.checkTimer);
    clearTimeout(this.searchTimer);
    clearTimeout(this.omitTimer);
    clearTimeout(this.treeTimer);
    this.virtualTree?.destroy();
    this.virtualTree = null;
    this.treeModel?.destroy();
    this.treeModel = null;
    this.store = null;
    this.closePicker();
    this.shadowRoot?.querySelector("dialog")?.close();
  }
  async save() {
    if (this.busy || !this.store || (!this.store.count && !this.store.needsReview) || !this.store.valid) return;
    this.busy = true;
    this.refresh();
    const q = (s) => this.shadowRoot.querySelector(s),
      w = this.words;
    q("#error").textContent = "";
    try {
      await this._hass.callWS({
        type: "entity_id_manager/editor/save",
        revision: this.store.revision,
        changes: this.store.changes(),
        reviewed: this.store.reviewedObjects(),
      });
      this.busy = false;
      this.cancel();
      q("#status").textContent = w.saved;
    } catch (error) {
      q("#error").textContent =
        error.code === "stale_editor"
          ? w.stale
          : error.code === "missing_object"
            ? w.missing
            : `${w.failed} ${error.message || ""}`;
    } finally {
      this.busy = false;
      this.refresh();
    }
  }
}
if (globalThis.customElements && !customElements.get("entity-id-manager-panel"))
  customElements.define("entity-id-manager-panel", IDManagerPanel);
