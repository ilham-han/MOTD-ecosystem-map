const CANVAS_WIDTH = 3200;
const CANVAS_HEIGHT = 2200;
const NODE_WIDTH = 184;
const NODE_BASE_HEIGHT = 116;

const ROLE_KEYS = ["producer", "herbivore", "predator", "parasite", "decomposer", "apex"];
const { t } = I18N;

// Starter world. Names and notes are taken from the active language when the world is created.
const SEED_ORGANISMS = [
  { key: "fungalTower", role: "producer", x: 420, y: 420 },
  { key: "amberAphid", role: "herbivore", x: 980, y: 780 },
  { key: "glassAnt", role: "predator", x: 1540, y: 470 },
  { key: "sporeWasp", role: "parasite", x: 1980, y: 940 },
  { key: "boneMold", role: "decomposer", x: 1220, y: 1390 },
  { key: "hollowQueen", role: "apex", x: 2180, y: 350 },
];

const SEED_LINKS = [
  { source: "amberAphid", target: "fungalTower", type: "eats" },
  { source: "glassAnt", target: "amberAphid", type: "eats" },
  { source: "sporeWasp", target: "amberAphid", type: "infects" },
  { source: "boneMold", target: "glassAnt", type: "eats" },
  { source: "hollowQueen", target: "glassAnt", type: "hosts" },
];

// Data format of exported files. Files without a version may use percentage coordinates.
const DATA_VERSION = 3;
const PROJECT_FILE_FORMAT = "motd-ecosystem-project";
const DEFAULT_VIEW = { scale: 0.72, x: 60, y: 60 };
const ACTIVE_PROJECT_KEY = "motd-active-project";
const LAST_MAPS_KEY = "motd-last-maps";
const LEGACY_STATE_KEY = "motd-ecosystem-map";
const LEGACY_VIEW_KEY = "motd-ecosystem-view";
const LEGACY_MIGRATED_KEY = "motd-legacy-migrated";
const SAVE_DELAY_MS = 400;
const IMAGE_CLEANUP_AGE_MS = 24 * 60 * 60 * 1000;
const RECOMPRESS_OVER_CHARS = 300 * 1024;

// All projects, maps and images, keyed by id (see storage.js for the record shape).
const records = new Map();
const pendingWrites = new Set();
let activeProjectId = null;
let activeMapId = null;
let state = { organisms: [], links: [] };
let selectedId = null;
let labelsVisible = true;
let view = { ...DEFAULT_VIEW };
let undoStack = [];
let contentChanged = false;
let saveTimer = null;
let saveErrorShown = false;

const shell = document.querySelector(".app-shell");
const viewport = document.querySelector("#canvas-viewport");
const stage = document.querySelector("#map-stage");
const canvas = document.querySelector("#map-canvas");
const lines = document.querySelector("#map-lines");
const organismForm = document.querySelector("#organism-form");
const linkForm = document.querySelector("#link-form");
const linkSource = document.querySelector("#link-source");
const linkTarget = document.querySelector("#link-target");
const detailForm = document.querySelector("#detail-form");
const emptyDetail = document.querySelector("#empty-detail");
const checks = document.querySelector("#checks");
const projectList = document.querySelector("#project-list");
const projectNameInput = document.querySelector("#project-name");
const projectCrumb = document.querySelector("#project-crumb");
const mapTitle = document.querySelector("#map-title");
const mapTabs = document.querySelector("#map-tabs");
const mapNameInput = document.querySelector("#map-name");

// ---------- Records and saving ----------

function newRecord(kind, fields) {
  const time = Date.now();
  return { id: createId(), kind, createdAt: time, updatedAt: time, deleted: false, dirty: true, ...fields };
}

function storeRecord(record) {
  records.set(record.id, record);
  pendingWrites.add(record.id);
  scheduleFlush();
  return record;
}

// A content change: newer timestamp (strictly increasing, for last-write-wins sync) and queued for upload.
function markChanged(record) {
  record.updatedAt = Math.max(Date.now(), record.updatedAt + 1);
  record.dirty = true;
  delete record.pristine;
  pendingWrites.add(record.id);
  scheduleFlush();
}

function activeProject() {
  return records.get(activeProjectId) || null;
}

function activeMap() {
  return records.get(activeMapId) || null;
}

function liveProjects() {
  return [...records.values()].filter((record) => record.kind === "project" && !record.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
}

function mapsOf(projectId) {
  return [...records.values()]
    .filter((record) => record.kind === "map" && !record.deleted && record.projectId === projectId)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

function imageSrc(imageId) {
  const record = imageId ? records.get(imageId) : null;
  const src = record && !record.deleted && record.data ? record.data.src : "";
  return typeof src === "string" && src.startsWith("data:image/") ? src : "";
}

function addImage(src) {
  return storeRecord(newRecord("image", { data: { src } })).id;
}

// Copies the working map into its record and writes it shortly after.
// Content edits (anything that pushes an undo step) also bump "last edited" and queue a cloud upload.
function save() {
  const map = activeMap();
  if (!map) return;
  map.data = { organisms: state.organisms, links: state.links, view: { ...view } };
  pendingWrites.add(map.id);
  if (contentChanged) {
    contentChanged = false;
    markChanged(map);
    const project = activeProject();
    if (project) markChanged(project);
    renderProjects();
    renderMapTabs();
  }
  scheduleFlush();
}

function scheduleFlush() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!pendingWrites.size) return Promise.resolve();
  const list = [...pendingWrites].map((id) => records.get(id)).filter(Boolean);
  pendingWrites.clear();
  const writing = ProjectStore.putMany(list).catch(reportSaveError);
  if (list.some((record) => record.dirty && !record.pristine)) CloudSync.schedule();
  return writing;
}

function reportSaveError(error) {
  console.error("Could not save", error);
  if (saveErrorShown) return;
  saveErrorShown = true;
  window.alert(t("saveError"));
}

function pushUndo() {
  undoStack.push(JSON.stringify(state));
  if (undoStack.length > 80) undoStack.shift();
  contentChanged = true;
}

function undo() {
  const previous = undoStack.pop();
  if (!previous) return;
  contentChanged = true;
  state = normalizeMapData(JSON.parse(previous));
  selectedId = state.organisms.some((organism) => organism.id === selectedId) ? selectedId : state.organisms[0]?.id || null;
  render();
}

// ---------- Rendering ----------

function render() {
  renderNodes();
  renderLines();
  renderSelects();
  renderDetail();
  renderChecks();
  applyView();
  renderToggleLabels();
  renderProjects();
  renderMapTabs();
  document.querySelector("#map-summary").textContent = state.organisms.length
    ? t("mapSummary", { organisms: I18N.formatNumber(state.organisms.length), links: I18N.formatNumber(state.links.length) })
    : t("mapIntro");
  save();
}

function renderNodes() {
  canvas.innerHTML = "";
  state.organisms.forEach((organism) => {
    const node = document.createElement("article");
    const src = imageSrc(organism.imageId);
    node.className = `node ${organism.role}${organism.id === selectedId ? " selected" : ""}`;
    node.style.left = `${organism.x}px`;
    node.style.top = `${organism.y}px`;
    node.dataset.id = organism.id;
    node.innerHTML = `
      ${src ? `<img class="node-image" src="${escapeHtml(src)}" alt="">` : ""}
      <strong dir="auto">${escapeHtml(organism.name)}</strong>
      <small>${escapeHtml(t(`roles.${organism.role}`))}</small>
      <p dir="auto">${labelsVisible ? escapeHtml(organism.notes || t("noNotes")) : ""}</p>
    `;
    node.addEventListener("pointerdown", startNodeDrag);
    node.addEventListener("click", (event) => {
      event.stopPropagation();
      selectedId = organism.id;
      render();
    });
    canvas.appendChild(node);
  });
}

function renderLines() {
  lines.innerHTML = "";
  lines.setAttribute("viewBox", `0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`);
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  defs.innerHTML = `
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#f1b749"></path>
    </marker>
  `;
  lines.appendChild(defs);

  state.links.forEach((link) => {
    const source = state.organisms.find((item) => item.id === link.source);
    const target = state.organisms.find((item) => item.id === link.target);
    if (!source || !target) return;

    const x1 = source.x + NODE_WIDTH / 2;
    const y1 = source.y + nodeHeight(source) / 2;
    const x2 = target.x + NODE_WIDTH / 2;
    const y2 = target.y + nodeHeight(target) / 2;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.setAttribute("stroke", "#f1b749");
    line.setAttribute("stroke-width", "2");
    line.setAttribute("stroke-opacity", "0.78");
    line.setAttribute("marker-end", "url(#arrow)");
    lines.appendChild(line);

    if (labelsVisible) {
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", (x1 + x2) / 2);
      label.setAttribute("y", (y1 + y2) / 2 - 8);
      label.setAttribute("fill", "#fffaf0");
      label.setAttribute("font-size", "12");
      label.setAttribute("font-weight", "800");
      label.setAttribute("text-anchor", "middle");
      label.textContent = I18N.relationLabel(link.type);
      lines.appendChild(label);
    }
  });
}

function renderSelects() {
  const options = state.organisms.map((organism) => `<option value="${escapeHtml(organism.id)}">${escapeHtml(organism.name)}</option>`).join("");
  linkSource.innerHTML = options;
  linkTarget.innerHTML = options;
}

function renderDetail() {
  const organism = state.organisms.find((item) => item.id === selectedId);
  detailForm.classList.toggle("hidden", !organism);
  emptyDetail.classList.toggle("hidden", Boolean(organism));
  if (!organism) return;

  document.querySelector("#detail-name").value = organism.name;
  document.querySelector("#detail-role").value = organism.role;
  document.querySelector("#detail-notes").value = organism.notes;
  detailForm.querySelector(".image-preview")?.remove();
  const src = imageSrc(organism.imageId);
  if (src) {
    const preview = document.createElement("img");
    preview.className = "image-preview";
    preview.src = src;
    preview.alt = "";
    detailForm.prepend(preview);
  }
}

function renderChecks() {
  const roleCounts = state.organisms.reduce((acc, item) => {
    acc[item.role] = (acc[item.role] || 0) + 1;
    return acc;
  }, {});
  const linksOk = state.links.length >= Math.max(1, state.organisms.length - 2);
  const messages = [
    {
      good: Boolean(roleCounts.producer),
      text: roleCounts.producer ? t("checkEnergyOk") : t("checkEnergyMissing"),
    },
    {
      good: linksOk,
      text: linksOk ? t("checkLinksOk") : t("checkLinksMissing"),
    },
    {
      good: Boolean(roleCounts.decomposer),
      text: roleCounts.decomposer ? t("checkDecompOk") : t("checkDecompMissing"),
    },
    {
      good: Boolean(roleCounts.predator || roleCounts.apex),
      text: roleCounts.predator || roleCounts.apex ? t("checkPredOk") : t("checkPredMissing"),
    },
  ];
  checks.innerHTML = messages
    .map((message) => `<li class="${message.good ? "good" : ""}">${escapeHtml(message.text)}</li>`)
    .join("");
}

function renderProjects() {
  const project = activeProject();
  projectList.innerHTML = liveProjects()
    .map((item) => {
      const active = item.id === activeProjectId;
      const maps = mapsOf(item.id);
      const organisms = maps.reduce((sum, map) => sum + (map.data?.organisms?.length || 0), 0);
      const meta = `${I18N.plural("mapCount", maps.length)} · ${I18N.plural("organismCount", organisms)} · ${I18N.formatDate(item.updatedAt)}`;
      return `<li>
        <button type="button" class="project-item${active ? " active" : ""}" data-project-id="${escapeHtml(item.id)}" aria-current="${active}">
          <span class="project-item-name" dir="auto">${escapeHtml(displayName(item.name, "untitledProject"))}</span>
          <span class="project-item-meta">${escapeHtml(meta)}</span>
        </button>
      </li>`;
    })
    .join("");
  if (!project) return;
  if (document.activeElement !== projectNameInput) projectNameInput.value = project.name;
  projectCrumb.textContent = displayName(project.name, "untitledProject");
}

function renderMapTabs() {
  const project = activeProject();
  const map = activeMap();
  if (!project) {
    mapTabs.innerHTML = "";
    return;
  }
  const tabs = mapsOf(project.id)
    .map((item) => {
      const active = item.id === activeMapId;
      return `<button type="button" class="map-tab${active ? " active" : ""}" data-map-id="${escapeHtml(item.id)}" aria-current="${active}" dir="auto">${escapeHtml(displayName(item.name, "mainMapName"))}</button>`;
    })
    .join("");
  mapTabs.innerHTML = `${tabs}<button type="button" class="map-tab map-tab-new" id="new-map">+ ${escapeHtml(t("newMap"))}</button>`;
  if (!map) return;
  if (document.activeElement !== mapNameInput) mapNameInput.value = map.name;
  mapTitle.textContent = displayName(map.name, "mainMapName");
  document.title = `${displayName(map.name, "mainMapName")} · ${displayName(project.name, "untitledProject")} · MOTD Ecosystem Map`;
}

function displayName(name, fallbackKey) {
  return String(name || "").trim() || t(fallbackKey);
}

// ---------- Canvas interaction ----------

function startNodeDrag(event) {
  event.stopPropagation();
  const id = event.currentTarget.dataset.id;
  const node = event.currentTarget;
  const organism = state.organisms.find((item) => item.id === id);
  const start = screenToWorld(event.clientX, event.clientY);
  const origin = { x: organism.x, y: organism.y };
  let moved = false;

  selectedId = id;
  renderDetail();
  document.querySelectorAll(".node").forEach((item) => item.classList.toggle("selected", item.dataset.id === id));
  node.setPointerCapture(event.pointerId);

  const move = (moveEvent) => {
    const current = screenToWorld(moveEvent.clientX, moveEvent.clientY);
    const dx = current.x - start.x;
    const dy = current.y - start.y;
    if (!moved && Math.hypot(dx, dy) > 3) {
      pushUndo();
      moved = true;
    }
    organism.x = clamp(origin.x + dx, 0, CANVAS_WIDTH - NODE_WIDTH);
    organism.y = clamp(origin.y + dy, 0, CANVAS_HEIGHT - NODE_BASE_HEIGHT);
    node.style.left = `${organism.x}px`;
    node.style.top = `${organism.y}px`;
    renderLines();
    save();
  };

  const stop = () => {
    node.removeEventListener("pointermove", move);
    node.removeEventListener("pointerup", stop);
  };

  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", stop);
}

function startPan(event) {
  if (event.target.closest(".node") || event.target.closest("button") || event.target.closest(".legend")) return;
  const start = { x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
  viewport.setPointerCapture(event.pointerId);

  const move = (moveEvent) => {
    view.x = start.viewX + moveEvent.clientX - start.x;
    view.y = start.viewY + moveEvent.clientY - start.y;
    applyView();
    save();
  };

  const stop = () => {
    viewport.removeEventListener("pointermove", move);
    viewport.removeEventListener("pointerup", stop);
  };

  viewport.addEventListener("pointermove", move);
  viewport.addEventListener("pointerup", stop);
}

function applyView() {
  stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  document.querySelector("#zoom-level").textContent = I18N.formatNumber(Math.round(view.scale * 100) / 100, { style: "percent" });
}

function zoomAt(nextScale, clientX = viewport.getBoundingClientRect().left + viewport.clientWidth / 2, clientY = viewport.getBoundingClientRect().top + viewport.clientHeight / 2) {
  const rect = viewport.getBoundingClientRect();
  const before = screenToWorld(clientX, clientY);
  view.scale = clamp(nextScale, 0.25, 1.8);
  view.x = clientX - rect.left - before.x * view.scale;
  view.y = clientY - rect.top - before.y * view.scale;
  applyView();
  save();
}

function screenToWorld(clientX, clientY) {
  const rect = viewport.getBoundingClientRect();
  return {
    x: (clientX - rect.left - view.x) / view.scale,
    y: (clientY - rect.top - view.y) / view.scale,
  };
}

// ---------- Organisms and relationships ----------

organismForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeMap()) return;
  const imageId = await readImageInput(document.querySelector("#organism-image"));
  if (imageId === null) return;
  pushUndo();
  const center = screenToWorld(viewport.getBoundingClientRect().left + viewport.clientWidth / 2, viewport.getBoundingClientRect().top + viewport.clientHeight / 2);
  const organism = {
    id: createId(),
    name: document.querySelector("#organism-name").value.trim(),
    role: document.querySelector("#organism-role").value,
    notes: document.querySelector("#organism-notes").value.trim(),
    x: clamp(center.x - NODE_WIDTH / 2 + Math.random() * 80 - 40, 0, CANVAS_WIDTH - NODE_WIDTH),
    y: clamp(center.y - NODE_BASE_HEIGHT / 2 + Math.random() * 80 - 40, 0, CANVAS_HEIGHT - NODE_BASE_HEIGHT),
    imageId,
  };
  state.organisms.push(organism);
  selectedId = organism.id;
  organismForm.reset();
  render();
});

linkForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!linkSource.value || !linkTarget.value || linkSource.value === linkTarget.value) return;
  pushUndo();
  state.links.push({
    id: createId(),
    source: linkSource.value,
    target: linkTarget.value,
    type: document.querySelector("#link-type").value,
  });
  render();
});

detailForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const organism = state.organisms.find((item) => item.id === selectedId);
  if (!organism) return;
  const imageId = await readImageInput(document.querySelector("#detail-image"));
  if (imageId === null) return;
  pushUndo();
  organism.name = document.querySelector("#detail-name").value.trim();
  organism.role = document.querySelector("#detail-role").value;
  organism.notes = document.querySelector("#detail-notes").value.trim();
  if (imageId) organism.imageId = imageId;
  document.querySelector("#detail-image").value = "";
  render();
});

document.querySelector("#delete-organism").addEventListener("click", () => {
  pushUndo();
  state.organisms = state.organisms.filter((item) => item.id !== selectedId);
  state.links = state.links.filter((link) => link.source !== selectedId && link.target !== selectedId);
  selectedId = state.organisms[0]?.id || null;
  render();
});

document.querySelector("#remove-image").addEventListener("click", () => {
  const organism = state.organisms.find((item) => item.id === selectedId);
  if (!organism || !organism.imageId) return;
  pushUndo();
  organism.imageId = "";
  document.querySelector("#detail-image").value = "";
  render();
});

document.querySelector("#clear-world").addEventListener("click", () => {
  pushUndo();
  state = { organisms: [], links: [] };
  selectedId = null;
  render();
});

document.querySelector("#arrange-map").addEventListener("click", () => {
  pushUndo();
  const byRole = { producer: 320, herbivore: 760, decomposer: 1180, parasite: 1600, predator: 2050, apex: 2540 };
  state.organisms.forEach((organism, index) => {
    organism.x = byRole[organism.role] || 1200;
    organism.y = 260 + (index % 8) * 210;
  });
  render();
});

// ---------- View controls ----------

document.querySelector("#toggle-labels").addEventListener("click", () => {
  labelsVisible = !labelsVisible;
  render();
});

document.querySelector("#toggle-sidebar").addEventListener("click", () => {
  shell.classList.toggle("sidebar-hidden");
  renderToggleLabels();
});

document.querySelector("#toggle-inspector").addEventListener("click", () => {
  shell.classList.toggle("inspector-hidden");
  renderToggleLabels();
});

document.querySelector("#focus-canvas").addEventListener("click", () => {
  const focused = shell.classList.contains("sidebar-hidden") && shell.classList.contains("inspector-hidden");
  shell.classList.toggle("sidebar-hidden", !focused);
  shell.classList.toggle("inspector-hidden", !focused);
  renderToggleLabels();
});

function renderToggleLabels() {
  const labelsButton = document.querySelector("#toggle-labels");
  labelsButton.textContent = labelsVisible ? t("labelsOn") : t("labelsOff");
  labelsButton.setAttribute("aria-pressed", String(labelsVisible));
  document.querySelector("#toggle-sidebar").textContent = shell.classList.contains("sidebar-hidden") ? t("showLeft") : t("hideLeft");
  document.querySelector("#toggle-inspector").textContent = shell.classList.contains("inspector-hidden") ? t("showRight") : t("hideRight");
}

const languageSelect = document.querySelector("#language-select");
languageSelect.innerHTML = I18N.LANGUAGES.map(
  (language) => `<option value="${language.code}" lang="${language.code}">${escapeHtml(language.name)}</option>`,
).join("");
languageSelect.value = I18N.getLanguage();
languageSelect.addEventListener("change", () => I18N.setLanguage(languageSelect.value));
I18N.onChange(() => {
  languageSelect.value = I18N.getLanguage();
  render();
  renderSync(CloudSync.getState());
});

document.querySelector("#zoom-in").addEventListener("click", () => zoomAt(view.scale * 1.15));
document.querySelector("#zoom-out").addEventListener("click", () => zoomAt(view.scale / 1.15));
document.querySelector("#zoom-reset").addEventListener("click", () => {
  view = { ...DEFAULT_VIEW };
  applyView();
  save();
});

// ---------- Projects ----------

projectList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-project-id]");
  if (!button || button.dataset.projectId === activeProjectId) return;
  openProject(button.dataset.projectId);
});

projectNameInput.addEventListener("input", () => {
  const project = activeProject();
  if (!project) return;
  project.name = projectNameInput.value;
  markChanged(project);
  renderProjects();
});

projectNameInput.addEventListener("change", () => {
  const project = activeProject();
  if (!project) return;
  project.name = projectNameInput.value.trim() || t("untitledProject");
  projectNameInput.value = project.name;
  markChanged(project);
  renderProjects();
  renderMapTabs();
});

document.querySelector("#new-project").addEventListener("click", () => {
  createProject(t("untitledProject"), [{ name: t("newMapName", { count: 1 }) }]);
  projectNameInput.focus();
  projectNameInput.select();
});

document.querySelector("#seed-world").addEventListener("click", () => {
  createProject(t("seedProjectName"), [{ name: t("seedMapName"), data: buildSeed() }]);
});

document.querySelector("#duplicate-project").addEventListener("click", () => {
  const project = activeProject();
  if (!project) return;
  save();
  const maps = mapsOf(project.id).map((map) => ({ name: map.name, data: cloneMapData(map.data) }));
  createProject(t("copyName", { name: project.name }), maps);
});

document.querySelector("#delete-project").addEventListener("click", () => {
  const project = activeProject();
  if (!project) return;
  const maps = mapsOf(project.id);
  if (!window.confirm(t("confirmDeleteProject", { name: project.name, maps: I18N.plural("mapCount", maps.length) }))) return;
  flushSave();
  maps.forEach(deleteRecord);
  deleteRecord(project);
  activeProjectId = null;
  activeMapId = null;
  ensureAnyProject();
  openProject(liveProjects()[0].id);
});

document.querySelector("#export-world").addEventListener("click", () => {
  const project = activeProject();
  if (!project) return;
  save();
  const file = {
    format: PROJECT_FILE_FORMAT,
    version: DATA_VERSION,
    name: project.name,
    exportedAt: new Date().toISOString(),
    maps: mapsOf(project.id).map(exportMap),
  };
  download(`${slugify(project.name) || "motd-project"}.json`, file);
});

document.querySelector("#import-project").addEventListener("change", async (event) => {
  const parsed = await readImportFile(event.target);
  if (!parsed) return;
  const maps = [];
  for (const map of parsed.maps) maps.push({ name: map.name, data: await internalizeImages(map.data, map.legacy) });
  createProject(parsed.name, maps);
});

function createProject(name, maps) {
  flushSave();
  const project = storeRecord(newRecord("project", { name, data: {} }));
  maps.forEach((map, index) => {
    storeRecord(
      newRecord("map", {
        projectId: project.id,
        name: map.name,
        createdAt: project.createdAt + index,
        data: normalizeMapData(map.data || {}),
      }),
    );
  });
  openProject(project.id);
  return project;
}

function deleteRecord(record) {
  record.deleted = true;
  record.data = null;
  markChanged(record);
}

// Every device always has at least one project; an automatic one is not uploaded until edited.
function ensureAnyProject() {
  if (liveProjects().length) return;
  const project = storeRecord(newRecord("project", { name: t("untitledProject"), data: {}, pristine: true }));
  storeRecord(newRecord("map", { projectId: project.id, name: t("newMapName", { count: 1 }), data: normalizeMapData({}), pristine: true }));
}

function openProject(projectId, mapId) {
  if (saveTimer) flushSave();
  const project = liveProjects().find((item) => item.id === projectId) || liveProjects()[0];
  if (!project) return;
  activeProjectId = project.id;
  safeSet(ACTIVE_PROJECT_KEY, project.id);
  let maps = mapsOf(project.id);
  if (!maps.length) {
    // A project whose maps have not arrived yet (or were all deleted elsewhere).
    storeRecord(newRecord("map", { projectId: project.id, name: t("newMapName", { count: 1 }), data: normalizeMapData({}), pristine: true }));
    maps = mapsOf(project.id);
  }
  const lastMaps = readJsonKey(LAST_MAPS_KEY);
  const target = maps.find((map) => map.id === mapId) || maps.find((map) => map.id === lastMaps[project.id]) || maps[0];
  openMap(target.id);
}

// ---------- Maps ----------

mapTabs.addEventListener("click", (event) => {
  if (event.target.closest("#new-map")) {
    addMap();
    return;
  }
  const tab = event.target.closest("[data-map-id]");
  if (tab && tab.dataset.mapId !== activeMapId) openMap(tab.dataset.mapId);
});

mapNameInput.addEventListener("input", () => {
  const map = activeMap();
  if (!map) return;
  map.name = mapNameInput.value;
  markChanged(map);
  renderMapTabs();
});

mapNameInput.addEventListener("change", () => {
  const map = activeMap();
  if (!map) return;
  map.name = mapNameInput.value.trim() || t("mainMapName");
  mapNameInput.value = map.name;
  markChanged(map);
  renderMapTabs();
});

document.querySelector("#duplicate-map").addEventListener("click", () => {
  const map = activeMap();
  if (!map) return;
  save();
  addMap(t("copyName", { name: map.name }), cloneMapData(map.data), false);
});

document.querySelector("#delete-map").addEventListener("click", () => {
  const map = activeMap();
  const project = activeProject();
  if (!map || !project || !window.confirm(t("confirmDeleteMap", { name: map.name }))) return;
  flushSave();
  deleteRecord(map);
  markChanged(project);
  activeMapId = null;
  openProject(project.id);
});

document.querySelector("#import-map").addEventListener("change", async (event) => {
  const parsed = await readImportFile(event.target);
  if (!parsed || !activeProject()) return;
  for (const map of parsed.maps) {
    const data = await internalizeImages(map.data, map.legacy);
    addMap(map.name, data, false);
  }
});

function addMap(name, data = {}, focusName = true) {
  const project = activeProject();
  if (!project) return null;
  flushSave();
  const count = mapsOf(project.id).length + 1;
  const map = storeRecord(newRecord("map", { projectId: project.id, name: name || t("newMapName", { count }), data: normalizeMapData(data) }));
  markChanged(project);
  openMap(map.id);
  if (focusName) {
    mapNameInput.focus();
    mapNameInput.select();
  }
  return map;
}

function openMap(mapId) {
  if (saveTimer) flushSave();
  const map = records.get(mapId);
  if (!map || map.deleted) return;
  activeMapId = map.id;
  activeProjectId = map.projectId;
  const lastMaps = readJsonKey(LAST_MAPS_KEY);
  lastMaps[map.projectId] = map.id;
  safeSet(LAST_MAPS_KEY, JSON.stringify(lastMaps));
  map.data = normalizeMapData(map.data);
  state = { organisms: map.data.organisms, links: map.data.links };
  view = isValidView(map.data.view) ? { ...map.data.view } : { ...DEFAULT_VIEW };
  selectedId = state.organisms[0]?.id || null;
  // Undo history belongs to one map; never undo into another map or project.
  undoStack = [];
  contentChanged = false;
  render();
}

function cloneMapData(data) {
  // Images are shared by id; copies of a map point at the same stored image.
  return JSON.parse(JSON.stringify(normalizeMapData(data)));
}

function exportMap(map) {
  const data = normalizeMapData(map.data);
  return {
    name: map.name,
    organisms: data.organisms.map(({ imageId, ...organism }) => ({ ...organism, image: imageSrc(imageId) })),
    links: data.links,
    view: data.view,
  };
}

// ---------- Import / export helpers ----------

async function readImportFile(input) {
  const file = input.files[0];
  input.value = "";
  if (!file) return null;
  let json = null;
  try {
    json = JSON.parse(await file.text());
  } catch (error) {
    json = null;
  }
  const parsed = json ? parseImport(json, file.name.replace(/\.json$/i, "")) : null;
  if (!parsed) window.alert(t("importError"));
  return parsed;
}

// Accepts a project file (several maps) or a single map file from any earlier version.
function parseImport(json, fallbackName) {
  const isMap = (item) => item && Array.isArray(item.organisms) && Array.isArray(item.links);
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  const legacy = !json.version;
  if (Array.isArray(json.maps)) {
    const maps = json.maps.filter(isMap).map((map, index) => ({
      name: text(map.name) || t("newMapName", { count: index + 1 }),
      data: map,
      legacy,
    }));
    if (!maps.length) return null;
    return { name: text(json.name) || fallbackName || t("untitledProject"), maps };
  }
  if (isMap(json)) {
    return {
      name: text(json.name) || fallbackName || t("untitledProject"),
      maps: [{ name: text(json.name) || fallbackName || t("mainMapName"), data: json, legacy }],
    };
  }
  return null;
}

// Moves inline image data URLs (older saves and exported files) into compressed image records.
async function internalizeImages(data, legacy = false) {
  const source = data || {};
  const organisms = Array.isArray(source.organisms) ? source.organisms : [];
  const converted = [];
  for (const organism of organisms) {
    const copy = { ...organism };
    if (typeof copy.image === "string" && /^data:image\//.test(copy.image)) {
      let src = copy.image;
      if (src.length > RECOMPRESS_OVER_CHARS) {
        try {
          src = await ImageTools.compress(src);
        } catch (error) {
          src = copy.image;
        }
      }
      copy.imageId = addImage(src);
    }
    delete copy.image;
    converted.push(copy);
  }
  return normalizeMapData({ ...source, organisms: converted }, { legacy });
}

function download(fileName, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// ---------- Cloud sync ----------

const syncButton = document.querySelector("#sync-button");
const syncDialog = document.querySelector("#sync-dialog");
const syncEmailForm = document.querySelector("#sync-email-form");
const syncCodeForm = document.querySelector("#sync-code-form");
const syncMessage = document.querySelector("#sync-message");
let pendingEmail = "";

const syncHooks = {
  getPending: () => [...records.values()].filter((record) => record.dirty && !record.pristine),
  markPushed: async (pushed) => {
    pushed.forEach(({ id, updatedAt }) => {
      const record = records.get(id);
      if (record && record.updatedAt === updatedAt) {
        record.dirty = false;
        pendingWrites.add(id);
      }
    });
    await flushSave();
  },
  markAllDirty: () => {
    records.forEach((record) => {
      if (!record.pristine) {
        record.dirty = true;
        pendingWrites.add(record.id);
      }
    });
    flushSave();
  },
  applyRemote,
};

// Keeps whichever copy of each record is newer (last write wins) and refreshes the screen.
async function applyRemote(remoteRecords) {
  if (saveTimer) await flushSave();
  const changed = [];
  let activeMapReplaced = false;
  remoteRecords.forEach((remote) => {
    const local = records.get(remote.id);
    if (local && local.updatedAt >= remote.updatedAt) return;
    const record = { ...remote, dirty: false };
    if (record.kind === "map" && !record.deleted) record.data = normalizeMapData(record.data);
    records.set(record.id, record);
    changed.push(record);
    if (record.id === activeMapId) activeMapReplaced = true;
  });
  const removed = removeReplacedPristine();
  if (changed.length) await ProjectStore.putMany(changed).catch(reportSaveError);
  if (removed.length) await ProjectStore.removeMany(removed).catch(reportSaveError);
  if (!changed.length && !removed.length) return;

  const project = activeProject();
  const map = activeMap();
  if (!project || project.deleted) {
    ensureAnyProject();
    openProject(readActiveProjectId());
  } else if (!map || map.deleted) {
    openProject(project.id);
  } else if (activeMapReplaced) {
    openMap(map.id);
  } else {
    render();
  }
}

// Auto-created starter content is dropped once real projects or maps arrive from the cloud.
function removeReplacedPristine() {
  const hasRealProject = liveProjects().some((project) => !project.pristine);
  const removed = [];
  records.forEach((record) => {
    if (!record.pristine) return;
    let replaced = false;
    if (record.kind === "project") {
      replaced = hasRealProject;
    } else if (record.kind === "map") {
      const project = records.get(record.projectId);
      if (!project || project.deleted) replaced = true;
      else if (project.pristine) replaced = hasRealProject;
      else replaced = mapsOf(project.id).some((map) => !map.pristine);
    }
    if (replaced) removed.push(record.id);
  });
  removed.forEach((id) => records.delete(id));
  return removed;
}

function renderSync(sync) {
  const labels = {
    off: t("syncOff"),
    signedOut: t("syncSignedOut"),
    syncing: t("syncSyncing"),
    synced: t("syncSynced", { time: sync.lastSyncedAt ? I18N.formatTime(sync.lastSyncedAt) : "" }),
    pending: t("syncPending"),
    offline: t("syncOffline"),
    error: t("syncError"),
  };
  const status = sync.configured ? sync.status : "off";
  syncButton.dataset.status = status;
  document.querySelector("#sync-label").textContent = labels[status] || labels.off;

  document.querySelector("#sync-not-configured").hidden = sync.configured;
  const signedIn = sync.configured && sync.signedIn;
  syncEmailForm.hidden = !sync.configured || signedIn || Boolean(pendingEmail);
  syncCodeForm.hidden = !sync.configured || signedIn || !pendingEmail;
  document.querySelector("#sync-account").hidden = !signedIn;
  document.querySelector("#sync-code-sent").textContent = t("codeSent", { email: pendingEmail });
  document.querySelector("#sync-signed-in").textContent = t("signedInAs", { email: sync.email });
  document.querySelector("#sync-last").textContent = sync.lastSyncedAt
    ? t("lastSynced", { time: I18N.formatDate(sync.lastSyncedAt) })
    : t("notSyncedYet");
  document.querySelector("#sync-error-detail").textContent =
    sync.status === "error" && sync.error ? t("syncErrorDetail", { message: sync.error }) : "";
}

syncButton.addEventListener("click", () => {
  syncMessage.textContent = "";
  renderSync(CloudSync.getState());
  if (typeof syncDialog.showModal === "function") syncDialog.showModal();
  else syncDialog.setAttribute("open", "");
});

document.querySelector("#sync-close").addEventListener("click", () => {
  if (typeof syncDialog.close === "function") syncDialog.close();
  else syncDialog.removeAttribute("open");
});

syncEmailForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = document.querySelector("#sync-email").value.trim();
  syncMessage.textContent = "";
  setBusy(syncEmailForm, true);
  try {
    await CloudSync.sendLoginEmail(email);
    pendingEmail = email;
    renderSync(CloudSync.getState());
    document.querySelector("#sync-code").focus();
  } catch (error) {
    syncMessage.textContent = t("authError", { message: error.message || String(error) });
  } finally {
    setBusy(syncEmailForm, false);
  }
});

syncCodeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  syncMessage.textContent = "";
  setBusy(syncCodeForm, true);
  try {
    await CloudSync.verifyCode(pendingEmail, document.querySelector("#sync-code").value);
    pendingEmail = "";
    syncCodeForm.reset();
    renderSync(CloudSync.getState());
  } catch (error) {
    syncMessage.textContent = t("authError", { message: error.message || String(error) });
  } finally {
    setBusy(syncCodeForm, false);
  }
});

document.querySelector("#sync-change-email").addEventListener("click", () => {
  pendingEmail = "";
  syncMessage.textContent = "";
  renderSync(CloudSync.getState());
});

document.querySelector("#sync-now").addEventListener("click", () => CloudSync.syncNow());
document.querySelector("#sync-sign-out").addEventListener("click", () => CloudSync.signOut());
CloudSync.onChange(renderSync);

function setBusy(form, busy) {
  form.querySelectorAll("button, input").forEach((element) => {
    element.disabled = busy;
  });
}

// ---------- Keyboard and window ----------

viewport.addEventListener("pointerdown", startPan);
viewport.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const factor = event.deltaY > 0 ? 0.9 : 1.1;
    zoomAt(view.scale * factor, event.clientX, event.clientY);
  },
  { passive: false },
);

document.addEventListener("keydown", (event) => {
  // Leave Ctrl+Z to text fields so typing can be undone there.
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.target.closest("input, textarea")) {
    event.preventDefault();
    undo();
  }
});

window.addEventListener("resize", applyView);
// Write pending changes before the tab is hidden or closed.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && saveTimer) flushSave();
});
window.addEventListener("pagehide", () => {
  if (saveTimer) flushSave();
});

// ---------- Utilities ----------

// Resolves to a new image record id, "" when no file was chosen, or null when the file is unreadable.
async function readImageInput(input) {
  const file = input.files?.[0];
  if (!file) return "";
  try {
    return addImage(await ImageTools.compress(file));
  } catch (error) {
    console.error("Image could not be read", error);
    window.alert(t("imageError"));
    return null;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return entities[character];
  });
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function createId() {
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    // Not critical.
  }
}

function readJsonKey(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch (error) {
    return {};
  }
}

function readActiveProjectId() {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch (error) {
    return null;
  }
}

function isValidView(value) {
  return Boolean(value) && [value.scale, value.x, value.y].every((number) => Number.isFinite(Number(number))) && Number(value.scale) > 0;
}

function slugify(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function buildSeed() {
  const ids = {};
  const organisms = SEED_ORGANISMS.map((item) => {
    ids[item.key] = createId();
    return {
      id: ids[item.key],
      name: t(`seed.${item.key}.name`),
      role: item.role,
      notes: t(`seed.${item.key}.notes`),
      x: item.x,
      y: item.y,
      imageId: "",
    };
  });
  const links = SEED_LINKS.map((link) => ({ id: createId(), source: ids[link.source], target: ids[link.target], type: link.type }));
  return { organisms, links };
}

function nodeHeight(organism) {
  return imageSrc(organism.imageId) ? 230 : NODE_BASE_HEIGHT;
}

function normalizeMapData(data, { legacy = false } = {}) {
  const source = data || {};
  const organisms = (Array.isArray(source.organisms) ? source.organisms : []).map((organism, index) => {
    // Only very old saves stored positions as percentages. Current data uses canvas pixels,
    // so a node placed near the top-left corner must not be rescaled.
    const percentLike = legacy && organism.x <= 100 && organism.y <= 100;
    return {
      id: organism.id || createId(),
      name: organism.name || t("unnamed"),
      role: ROLE_KEYS.includes(organism.role) ? organism.role : "producer",
      notes: organism.notes || "",
      imageId: typeof organism.imageId === "string" ? organism.imageId : "",
      x: percentLike ? (organism.x / 100) * CANVAS_WIDTH : clamp(Number(organism.x) || 220 + index * 80, 0, CANVAS_WIDTH - NODE_WIDTH),
      y: percentLike ? (organism.y / 100) * CANVAS_HEIGHT : clamp(Number(organism.y) || 220 + index * 80, 0, CANVAS_HEIGHT - NODE_BASE_HEIGHT),
    };
  });
  const links = (Array.isArray(source.links) ? source.links : [])
    .filter((link) => organisms.some((item) => item.id === link.source) && organisms.some((item) => item.id === link.target))
    .map((link) => ({
      id: link.id || createId(),
      source: link.source,
      target: link.target,
      type: link.type || "eats",
    }));
  return { organisms, links, view: isValidView(source.view) ? { ...source.view } : { ...DEFAULT_VIEW } };
}

// ---------- Start-up ----------

// First run with this version: bring in projects or the single map saved by earlier versions,
// or start with the Ant World example. Old localStorage keys are left in place as a backup.
async function migrateOrSeed() {
  let legacyProjects = [];
  try {
    legacyProjects = await ProjectStore.getLegacyProjects();
  } catch (error) {
    legacyProjects = [];
  }
  legacyProjects = legacyProjects.filter((item) => item && Array.isArray(item.organisms));
  if (legacyProjects.length) {
    for (const old of legacyProjects) {
      const project = storeRecord(newRecord("project", { name: old.name || t("untitledProject"), data: {} }));
      project.createdAt = Number(old.createdAt) || project.createdAt;
      project.updatedAt = Number(old.updatedAt) || project.updatedAt;
      const data = await internalizeImages(old, old.version !== 2);
      storeRecord(newRecord("map", { projectId: project.id, name: t("mainMapName"), createdAt: project.createdAt, data }));
    }
    await flushSave();
    await ProjectStore.clearLegacyProjects().catch(() => {});
    safeSet(LEGACY_MIGRATED_KEY, "1");
    return;
  }

  let legacyState = null;
  let legacyView = null;
  try {
    if (!localStorage.getItem(LEGACY_MIGRATED_KEY)) {
      legacyState = JSON.parse(localStorage.getItem(LEGACY_STATE_KEY));
      legacyView = JSON.parse(localStorage.getItem(LEGACY_VIEW_KEY));
    }
  } catch (error) {
    legacyState = null;
  }
  if (legacyState && Array.isArray(legacyState.organisms)) {
    const data = await internalizeImages({ ...legacyState, view: legacyView }, true);
    const project = storeRecord(newRecord("project", { name: t("firstWorldName"), data: {} }));
    storeRecord(newRecord("map", { projectId: project.id, name: t("mainMapName"), data }));
  } else {
    const project = storeRecord(newRecord("project", { name: t("seedProjectName"), data: {}, pristine: true }));
    storeRecord(newRecord("map", { projectId: project.id, name: t("seedMapName"), data: normalizeMapData(buildSeed()), pristine: true }));
  }
  safeSet(LEGACY_MIGRATED_KEY, "1");
}

// Images no longer used by any map are removed a day later (never sooner, so that an undo or a
// map still arriving from another device can find them).
function cleanUpUnusedImages() {
  const used = new Set();
  records.forEach((record) => {
    if (record.kind !== "map" || record.deleted) return;
    normalizeMapData(record.data).organisms.forEach((organism) => organism.imageId && used.add(organism.imageId));
  });
  const cutoff = Date.now() - IMAGE_CLEANUP_AGE_MS;
  records.forEach((record) => {
    if (record.kind === "image" && !record.deleted && !used.has(record.id) && record.createdAt < cutoff) deleteRecord(record);
  });
}

async function init() {
  I18N.applyDocument();
  renderSync(CloudSync.getState());
  render();
  let stored = [];
  try {
    stored = await ProjectStore.getAll();
  } catch (error) {
    console.error("Could not load projects", error);
  }
  stored.forEach((record) => {
    if (record && record.id && record.kind) records.set(record.id, record);
  });
  if (!stored.length) await migrateOrSeed();
  ensureAnyProject();
  cleanUpUnusedImages();
  await flushSave();
  openProject(readActiveProjectId());
  CloudSync.init(syncHooks);
}

init();
