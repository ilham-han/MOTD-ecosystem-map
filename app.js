const CANVAS_WIDTH = 3200;
const CANVAS_HEIGHT = 2200;
const NODE_WIDTH = 184;
const NODE_BASE_HEIGHT = 116;

const ROLE_KEYS = ["producer", "herbivore", "predator", "parasite", "decomposer", "apex"];
const { t } = I18N;

// Line colour for each relationship type (stored values are English, see i18n.js).
const RELATION_COLORS = {
  eats: "#ef5350",
  infects: "#ff9800",
  pollinates: "#ffd54f",
  hosts: "#ba68c8",
  "competes with": "#4fc3f7",
  protects: "#81c784",
};
const DEFAULT_RELATION_COLOR = "#f1b749";
// Line pattern for each relationship type, so lines stay apart without colour (colour-blind
// readers, labels switched off, black-and-white prints). Values are SVG stroke-dasharray.
const RELATION_DASHES = {
  eats: "",
  infects: "12 7",
  pollinates: "1 8",
  hosts: "18 6 2 6",
  "competes with": "18 6 2 6 2 6",
  protects: "8 4 8 14",
};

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
const TRASH_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const SECTIONS_KEY = "motd-sections"; // no longer used; removed on load
const PANELS_KEY = "motd-panels";
const VIEWS_KEY = "motd-views";
const DEFAULT_VIEWS = { labels: true, legend: true, checks: false };

// All projects, maps and images, keyed by id (see storage.js for the record shape).
const records = new Map();
const pendingWrites = new Set();
let activeProjectId = null;
let activeMapId = null;
let state = { organisms: [], links: [], trash: [] };
let selectedId = null;
// What the View menu shows on the canvas.
let views = { ...DEFAULT_VIEWS };
// The organism window opens when an organism is clicked and closes with its × (or Esc).
let popupOpen = false;
// A drag ends with a click event; that click should not open the organism window.
let suppressNodeClick = false;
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
const organismPopup = document.querySelector("#organism-popup");
const checksPanel = document.querySelector("#checks-panel");
const checks = document.querySelector("#checks");
const projectList = document.querySelector("#project-list");
const projectCrumb = document.querySelector("#project-crumb");
const mapTitle = document.querySelector("#map-title");
const mapTabs = document.querySelector("#map-tabs");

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
  return [...records.values()]
    .filter((record) => record.kind === "project" && !record.deleted && !record.trashedAt)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

function mapsOf(projectId) {
  return [...records.values()]
    .filter((record) => record.kind === "map" && !record.deleted && !record.trashedAt && record.projectId === projectId)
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
  // A tab that handed over to another tab no longer writes.
  if (!map || !TabGuard.isActive()) return;
  map.data = { organisms: state.organisms, links: state.links, trash: state.trash || [], view: { ...view }, habitat: map.data && map.data.habitat };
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
  updateUndoButton();
}

// The on-screen undo button, for phones and tablets (no Ctrl+Z there).
const undoButton = document.querySelector("#undo");
function updateUndoButton() {
  undoButton.disabled = !undoStack.length;
}
undoButton.addEventListener("click", () => undo());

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
  updateUndoButton();
  renderNodes();
  renderLines();
  renderSelects();
  renderDetail();
  renderChecks();
  applyView();
  renderProjects();
  renderMapTabs();
  renderTrashButton();
  renderRelationLegend();
  renderWorld();
  document.querySelector("#map-summary").textContent = state.organisms.length
    ? t("mapSummary", { organisms: I18N.formatNumber(state.organisms.length), links: I18N.formatNumber(state.links.length) })
    : t("mapIntro");
  save();
  if (typeof Atlas !== "undefined") Atlas.refresh();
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
      ${src ? `<img class="node-image" src="${escapeHtml(src)}" alt="" draggable="false">` : ""}
      <strong dir="auto">${escapeHtml(organism.name)}</strong>
      <small>${escapeHtml(t(`roles.${organism.role}`))}</small>
      <p dir="auto">${views.labels ? escapeHtml(organism.notes || t("noNotes")) : ""}</p>
    `;
    node.addEventListener("pointerdown", startNodeDrag);
    node.addEventListener("click", (event) => {
      event.stopPropagation();
      // The click that ends a move: the move already selected and saved the organism.
      if (suppressNodeClick) {
        suppressNodeClick = false;
        return;
      }
      selectedId = organism.id;
      popupOpen = true;
      render();
    });
    canvas.appendChild(node);
  });
}

function relationColor(type) {
  return RELATION_COLORS[type] || DEFAULT_RELATION_COLOR;
}

function renderLines() {
  lines.innerHTML = "";
  lines.setAttribute("viewBox", `0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`);
  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  // One arrow head per colour, so each arrow matches its line.
  const colors = [...new Set([...Object.values(RELATION_COLORS), DEFAULT_RELATION_COLOR])];
  defs.innerHTML = colors
    .map(
      (color, index) => `
    <marker id="arrow-${index}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="${color}"></path>
    </marker>`,
    )
    .join("");
  lines.appendChild(defs);

  state.links.forEach((link) => {
    const source = state.organisms.find((item) => item.id === link.source);
    const target = state.organisms.find((item) => item.id === link.target);
    if (!source || !target) return;

    const color = relationColor(link.type);
    const x1 = source.x + NODE_WIDTH / 2;
    const y1 = source.y + nodeHeight(source) / 2;
    const x2 = target.x + NODE_WIDTH / 2;
    const y2 = target.y + nodeHeight(target) / 2;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.setAttribute("stroke", color);
    line.setAttribute("stroke-width", "3");
    line.setAttribute("stroke-opacity", "0.9");
    line.setAttribute("marker-end", `url(#arrow-${colors.indexOf(color)})`);
    const dash = RELATION_DASHES[link.type];
    if (dash) {
      line.setAttribute("stroke-dasharray", dash);
      line.setAttribute("stroke-linecap", "round");
    }
    line.dataset.type = link.type;
    line.dataset.source = link.source;
    line.dataset.target = link.target;
    lines.appendChild(line);

    if (views.labels) {
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", (x1 + x2) / 2);
      label.setAttribute("y", (y1 + y2) / 2 - 8);
      label.setAttribute("fill", color);
      label.setAttribute("stroke", "#111711");
      label.setAttribute("stroke-width", "4");
      label.setAttribute("paint-order", "stroke");
      label.setAttribute("font-size", "13");
      label.setAttribute("font-weight", "800");
      label.setAttribute("text-anchor", "middle");
      label.textContent = I18N.relationLabel(link.type);
      label.dataset.source = link.source;
      label.dataset.target = link.target;
      lines.appendChild(label);
    }
  });
}

function renderRelationLegend() {
  const legend = document.querySelector("#legend-relations");
  // Each sample is drawn like the line on the map: same colour and same dash pattern.
  legend.innerHTML = Object.entries(RELATION_COLORS)
    .map(([type, color]) => {
      const dash = RELATION_DASHES[type] ? ` stroke-dasharray="${RELATION_DASHES[type]}" stroke-linecap="round"` : "";
      const sample = `<svg class="legend-line" viewBox="0 0 46 6" aria-hidden="true"><line x1="2" y1="3" x2="44" y2="3" stroke="${color}" stroke-width="3"${dash}></line></svg>`;
      return `<span data-type="${escapeHtml(type)}">${sample}${escapeHtml(I18N.relationLabel(type))}</span>`;
    })
    .join("");
}

function renderSelects() {
  const options = state.organisms.map((organism) => `<option value="${escapeHtml(organism.id)}">${escapeHtml(organism.name)}</option>`).join("");
  linkSource.innerHTML = options;
  linkTarget.innerHTML = options;
}

function renderDetail() {
  const organism = popupOpen ? state.organisms.find((item) => item.id === selectedId) : null;
  if (!organism) popupOpen = false;
  organismPopup.hidden = !organism;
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
  checks.innerHTML = [
    ...messages.map((message) => `<li class="${message.good ? "good" : ""}">${escapeHtml(message.text)}</li>`),
    ...visibleWorldHints().map(
      (hint) =>
        `<li class="world-hint"><span class="hint-tag">${escapeHtml(t(hint.scope === "world" ? "worldPanel" : "ecosystemTag"))}</span> ${escapeHtml(hint.text)}</li>`,
    ),
  ].join("");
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
  const atlasOpen = typeof Atlas !== "undefined" && Atlas.isOpen();
  const atlasTab = `<button type="button" class="map-tab atlas-tab${atlasOpen ? " active" : ""}" data-atlas-tab aria-current="${atlasOpen}"><span aria-hidden="true">🌍</span> ${escapeHtml(t("atlasWorld"))}</button>`;
  mapTabs.innerHTML = `${atlasTab}${tabs}<button type="button" class="map-tab map-tab-new" id="new-map">+ ${escapeHtml(t("newMap"))}</button>`;
  if (atlasOpen) mapTabs.querySelectorAll("[data-map-id]").forEach((tab) => {
    tab.classList.remove("active");
    tab.setAttribute("aria-current", "false");
  });
  if (!map || atlasOpen) return;
  mapTitle.textContent = displayName(map.name, "mainMapName");
  document.title = `${displayName(map.name, "mainMapName")} · ${displayName(project.name, "untitledProject")} · MOTD Ecosystem Map`;
}

function displayName(name, fallbackKey) {
  return String(name || "").trim() || t(fallbackKey);
}

// ---------- Canvas interaction ----------

// One gesture at a time: moving an organism or panning the map, never both. A press on an
// organism only ever moves that organism; a press on the empty map only ever pans. Each gesture
// starts after the pointer has moved a few pixels (so a click stays a click), follows the pointer
// once per screen frame, and ends cleanly however the pointer is released.
const DRAG_THRESHOLD_PX = 4;
const SNAP_PX = 8; // alignment snap distance, in screen pixels
const EDGE_PX = 56; // while moving an organism near the canvas edge, the map scrolls along
const EDGE_SPEED_PX = 16; // per frame, at the very edge
let gesture = null;
const guideX = document.createElement("div");
const guideY = document.createElement("div");
guideX.className = "align-guide align-guide-x";
guideY.className = "align-guide align-guide-y";
guideX.hidden = true;
guideY.hidden = true;
stage.append(guideX, guideY);

// Lines the moving organism up with the others: centres (all cards are equally wide) and top,
// middle or bottom edges within a few screen pixels snap together and show a guide. Holding Alt
// moves freely.
function snapPosition(organism, x, y, free) {
  guideX.hidden = true;
  guideY.hidden = true;
  if (free) return { x, y };
  const limit = SNAP_PX / view.scale;
  const height = nodeHeight(organism);
  let bestX = null;
  let bestY = null;
  state.organisms.forEach((other) => {
    if (other === organism) return;
    const diffX = other.x - x;
    if (Math.abs(diffX) <= limit && (!bestX || Math.abs(diffX) < Math.abs(bestX.diff))) bestX = { diff: diffX, at: other.x + NODE_WIDTH / 2 };
    const otherHeight = nodeHeight(other);
    [
      [other.y, 0],
      [other.y + otherHeight / 2, height / 2],
      [other.y + otherHeight, height],
    ].forEach(([at, offset]) => {
      const diffY = at - (y + offset);
      if (Math.abs(diffY) <= limit && (!bestY || Math.abs(diffY) < Math.abs(bestY.diff))) bestY = { diff: diffY, at };
    });
  });
  if (bestX) {
    x += bestX.diff;
    guideX.style.left = `${bestX.at}px`;
    guideX.hidden = false;
  }
  if (bestY) {
    y += bestY.diff;
    guideY.style.top = `${bestY.at}px`;
    guideY.hidden = false;
  }
  return { x, y };
}

// Moves only the lines (and their labels) that touch one organism, instead of redrawing them all.
function updateLinesFor(id) {
  const selector = `[data-source="${CSS.escape(id)}"], [data-target="${CSS.escape(id)}"]`;
  lines.querySelectorAll(selector).forEach((element) => {
    const source = state.organisms.find((item) => item.id === element.dataset.source);
    const target = state.organisms.find((item) => item.id === element.dataset.target);
    if (!source || !target) return;
    const x1 = source.x + NODE_WIDTH / 2;
    const y1 = source.y + nodeHeight(source) / 2;
    const x2 = target.x + NODE_WIDTH / 2;
    const y2 = target.y + nodeHeight(target) / 2;
    if (element.tagName === "line") {
      element.setAttribute("x1", x1);
      element.setAttribute("y1", y1);
      element.setAttribute("x2", x2);
      element.setAttribute("y2", y2);
    } else {
      element.setAttribute("x", (x1 + x2) / 2);
      element.setAttribute("y", (y1 + y2) / 2 - 8);
    }
  });
}

function startNodeDrag(event) {
  // The map never pans from a press on an organism.
  event.stopPropagation();
  if (event.button !== 0 || gesture) return;
  const node = event.currentTarget;
  const organism = state.organisms.find((item) => item.id === node.dataset.id);
  if (!organism) return;
  // No text selection or native drag from this press (they showed ghost copies of the card).
  event.preventDefault();
  const pointerId = event.pointerId;
  const start = { x: event.clientX, y: event.clientY };
  const grab = screenToWorld(event.clientX, event.clientY);
  // The point where the card was grabbed stays under the pointer.
  const offset = { x: grab.x - organism.x, y: grab.y - organism.y };
  let pointer = { x: event.clientX, y: event.clientY, free: event.altKey };
  let moved = false;
  let done = false;
  let frame = 0;
  let edgeFrame = 0;
  gesture = "node";
  suppressNodeClick = false;
  selectedId = organism.id;
  renderDetail();
  document.querySelectorAll(".node").forEach((item) => item.classList.toggle("selected", item.dataset.id === organism.id));
  node.setPointerCapture(pointerId);

  const place = () => {
    frame = 0;
    const world = screenToWorld(pointer.x, pointer.y);
    const x = clamp(world.x - offset.x, 0, CANVAS_WIDTH - NODE_WIDTH);
    const y = clamp(world.y - offset.y, 0, CANVAS_HEIGHT - nodeHeight(organism));
    const snapped = snapPosition(organism, x, y, pointer.free);
    organism.x = Math.round(clamp(snapped.x, 0, CANVAS_WIDTH - NODE_WIDTH));
    organism.y = Math.round(clamp(snapped.y, 0, CANVAS_HEIGHT - nodeHeight(organism)));
    node.style.left = `${organism.x}px`;
    node.style.top = `${organism.y}px`;
    updateLinesFor(organism.id);
  };

  // Near the canvas edge the map scrolls along, so an organism can go anywhere in one move.
  const edgePan = () => {
    edgeFrame = 0;
    const rect = viewport.getBoundingClientRect();
    const push = (position, low, high) => {
      if (position < low + EDGE_PX) return Math.min(1, (low + EDGE_PX - position) / EDGE_PX);
      if (position > high - EDGE_PX) return -Math.min(1, (position - high + EDGE_PX) / EDGE_PX);
      return 0;
    };
    const dx = push(pointer.x, rect.left, rect.right);
    const dy = push(pointer.y, rect.top, rect.bottom);
    if (!dx && !dy) return;
    view.x += dx * EDGE_SPEED_PX;
    view.y += dy * EDGE_SPEED_PX;
    applyView();
    place();
    edgeFrame = requestAnimationFrame(edgePan);
  };

  const move = (moveEvent) => {
    if (moveEvent.pointerId !== pointerId) return;
    pointer = { x: moveEvent.clientX, y: moveEvent.clientY, free: moveEvent.altKey };
    if (!moved) {
      if (Math.hypot(moveEvent.clientX - start.x, moveEvent.clientY - start.y) < DRAG_THRESHOLD_PX) return;
      moved = true;
      pushUndo();
      node.classList.add("dragging");
      viewport.classList.add("is-dragging");
    }
    if (!frame) frame = requestAnimationFrame(place);
    if (!edgeFrame) edgeFrame = requestAnimationFrame(edgePan);
  };

  const finish = (endEvent) => {
    if (done || (endEvent && endEvent.pointerId !== pointerId)) return;
    done = true;
    gesture = null;
    cancelAnimationFrame(frame);
    cancelAnimationFrame(edgeFrame);
    node.removeEventListener("pointermove", move);
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => node.removeEventListener(type, finish));
    guideX.hidden = true;
    guideY.hidden = true;
    node.classList.remove("dragging");
    viewport.classList.remove("is-dragging");
    if (!moved) return;
    place();
    guideX.hidden = true;
    guideY.hidden = true;
    suppressNodeClick = true;
    renderLines();
    save();
  };

  node.addEventListener("pointermove", move);
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => node.addEventListener(type, finish));
}

function startPan(event) {
  if (event.target.closest(".node, button, .legend, .float-panel, .zoom-controls")) return;
  // Left button, or the middle button (the usual "hand" button in drawing apps).
  if ((event.button !== 0 && event.button !== 1) || gesture) return;
  if (event.button === 1) event.preventDefault();
  const pointerId = event.pointerId;
  const start = { x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
  let pointer = { x: event.clientX, y: event.clientY };
  let moved = false;
  let done = false;
  let frame = 0;
  gesture = "pan";
  viewport.setPointerCapture(pointerId);

  const place = () => {
    frame = 0;
    view.x = start.viewX + pointer.x - start.x;
    view.y = start.viewY + pointer.y - start.y;
    applyView();
  };

  const move = (moveEvent) => {
    if (moveEvent.pointerId !== pointerId) return;
    pointer = { x: moveEvent.clientX, y: moveEvent.clientY };
    if (!moved) {
      if (Math.hypot(pointer.x - start.x, pointer.y - start.y) < DRAG_THRESHOLD_PX) return;
      moved = true;
      viewport.classList.add("is-panning");
    }
    if (!frame) frame = requestAnimationFrame(place);
  };

  const finish = (endEvent) => {
    if (done || (endEvent && endEvent.pointerId !== pointerId)) return;
    done = true;
    gesture = null;
    cancelAnimationFrame(frame);
    viewport.removeEventListener("pointermove", move);
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => viewport.removeEventListener(type, finish));
    viewport.classList.remove("is-panning");
    if (!moved) return;
    place();
    save();
  };

  viewport.addEventListener("pointermove", move);
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => viewport.addEventListener(type, finish));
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
  const role = document.querySelector("#organism-role").value;
  const spot = freeSpot(role, Boolean(imageId));
  const organism = {
    id: createId(),
    name: document.querySelector("#organism-name").value.trim(),
    role,
    notes: document.querySelector("#organism-notes").value.trim(),
    x: spot.x,
    y: spot.y,
    imageId,
  };
  state.organisms.push(organism);
  selectedId = organism.id;
  organismForm.reset();
  render();
  if (!anyOrganismOnScreen([organism])) centerOn(organism);
});

// New organisms go into the column of their role: the food chain from producers to apex threats,
// then parasites and decomposers at the end (they feed on many levels of the chain). In the first
// free place from the top, so they never land on top of another one. When the column is full they
// go to the middle of the screen.
const ROLE_COLUMNS = { producer: 320, herbivore: 760, predator: 1180, apex: 1600, parasite: 2050, decomposer: 2540 };
const ROW_START = 200;
const ROW_STEP = 250;

function freeSpot(role, withImage) {
  const x = ROLE_COLUMNS[role] ?? 1200;
  const height = withImage ? 230 : NODE_BASE_HEIGHT;
  const gap = 24;
  const overlaps = (y) =>
    state.organisms.some(
      (item) =>
        item.x < x + NODE_WIDTH + gap && item.x + NODE_WIDTH + gap > x && item.y < y + height + gap && item.y + nodeHeight(item) + gap > y,
    );
  for (let y = ROW_START; y + height <= CANVAS_HEIGHT; y += ROW_STEP) {
    if (!overlaps(y)) return { x, y };
  }
  const center = screenToWorld(viewport.getBoundingClientRect().left + viewport.clientWidth / 2, viewport.getBoundingClientRect().top + viewport.clientHeight / 2);
  return {
    x: clamp(center.x - NODE_WIDTH / 2, 0, CANVAS_WIDTH - NODE_WIDTH),
    y: clamp(center.y - height / 2, 0, CANVAS_HEIGHT - height),
  };
}

// Tidy map: one column per role, in the same order as new organisms are placed (empty roles take
// no space). Inside a column, organisms are ordered by the average height of the organisms they
// are linked to, a few rounds back and forth (the "barycenter" method for layered drawings).
// Lines are straight, so a line between columns that are not next to each other can run behind
// the cards in between. A short search then shifts columns up or down and swaps neighbours in a
// column whenever that hides fewer lines behind cards and crosses fewer lines.
// A very full column continues in a second column next to it.
const TIDY_COLUMN_GAP = 440;
const TIDY_SUBCOLUMN_GAP = 210;
const TIDY_ROW_GAP = 34;
const TIDY_TOP = 160;
const TIDY_SHIFTS = [0, -70, 70, -140, 140, -210, 210, -280, 280];
const TIDY_TIME_MS = 400;

function tidyLayout(organisms, links) {
  const byId = new Map(organisms.map((item) => [item.id, item]));
  const lines = links.filter((link) => link.source !== link.target && byId.has(link.source) && byId.has(link.target));
  const neighbours = new Map(organisms.map((item) => [item.id, []]));
  lines.forEach((link) => {
    neighbours.get(link.source).push(link.target);
    neighbours.get(link.target).push(link.source);
  });
  const columns = Object.keys(ROLE_COLUMNS)
    .map((role) => organisms.filter((item) => item.role === role).sort((a, b) => a.y - b.y || a.x - b.x))
    .filter((column) => column.length);
  const rank = new Map();
  const updateRank = () =>
    columns.forEach((column) => column.forEach((item, index) => rank.set(item.id, column.length > 1 ? index / (column.length - 1) : 0.5)));
  updateRank();
  const reorder = (column) => {
    const score = new Map(
      column.map((item) => {
        const others = neighbours.get(item.id).filter((id) => byId.get(id).role !== item.role);
        return [item.id, others.length ? others.reduce((sum, id) => sum + rank.get(id), 0) / others.length : rank.get(item.id)];
      }),
    );
    column.sort((a, b) => score.get(a.id) - score.get(b.id));
    updateRank();
  };
  for (let round = 0; round < 4; round += 1) {
    columns.forEach(reorder);
    [...columns].reverse().forEach(reorder);
  }

  const maxHeight = CANVAS_HEIGHT - TIDY_TOP - 40;
  const partHeight = (part) => part.reduce((sum, item) => sum + nodeHeight(item) + TIDY_ROW_GAP, -TIDY_ROW_GAP);
  const shifts = columns.map(() => 0);
  const build = () => {
    // Heights: a column that would not fit continues in a sub-column beside it.
    const placed = columns.map((column) => {
      const parts = [[]];
      let used = 0;
      column.forEach((item) => {
        const height = nodeHeight(item) + TIDY_ROW_GAP;
        if (used + height > maxHeight && parts.at(-1).length) {
          parts.push([]);
          used = 0;
        }
        parts.at(-1).push(item);
        used += height;
      });
      return parts;
    });
    const tallest = Math.max(...placed.flat().map(partHeight));
    const positions = new Map();
    let x = 160;
    placed.forEach((parts, columnIndex) => {
      parts.forEach((part, partIndex) => {
        let y = TIDY_TOP + (tallest - partHeight(part)) / 2 + shifts[columnIndex];
        part.forEach((item) => {
          positions.set(item.id, {
            x: clamp(x + partIndex * TIDY_SUBCOLUMN_GAP, 0, CANVAS_WIDTH - NODE_WIDTH),
            y: clamp(y, 0, CANVAS_HEIGHT - nodeHeight(item)),
          });
          y += nodeHeight(item) + TIDY_ROW_GAP;
        });
      });
      x += TIDY_COLUMN_GAP + (parts.length - 1) * TIDY_SUBCOLUMN_GAP;
    });
    return positions;
  };
  const cost = (positions) => {
    const rects = organisms.map((item) => ({ id: item.id, ...positions.get(item.id), h: nodeHeight(item) }));
    const centre = (id) => {
      const p = positions.get(id);
      return [p.x + NODE_WIDTH / 2, p.y + nodeHeight(byId.get(id)) / 2];
    };
    const segments = lines.map((link) => [centre(link.source), centre(link.target), link.source, link.target]);
    let hidden = 0;
    segments.forEach(([a, b, source, target]) => {
      rects.forEach((r) => {
        if (r.id !== source && r.id !== target && segmentHitsBox(a, b, r.x - 8, r.y - 8, r.x + NODE_WIDTH + 8, r.y + r.h + 8)) hidden += 1;
      });
    });
    let crossings = 0;
    for (let i = 0; i < segments.length; i += 1) {
      for (let j = i + 1; j < segments.length; j += 1) {
        const [a, b, s1, t1] = segments[i];
        const [c, d, s2, t2] = segments[j];
        if (s1 === s2 || s1 === t2 || t1 === s2 || t1 === t2) continue;
        if (segmentsCross(a, b, c, d)) crossings += 1;
      }
    }
    return hidden * 1000 + crossings * 10 + shifts.reduce((sum, shift) => sum + Math.abs(shift), 0) / 70;
  };

  let best = cost(build());
  const deadline = performance.now() + TIDY_TIME_MS;
  for (let round = 0; round < 6 && best >= 1 && performance.now() < deadline; round += 1) {
    const start = best;
    columns.forEach((column, columnIndex) => {
      for (let i = 0; i + 1 < column.length && performance.now() < deadline; i += 1) {
        [column[i], column[i + 1]] = [column[i + 1], column[i]];
        const score = cost(build());
        if (score < best) best = score;
        else [column[i], column[i + 1]] = [column[i + 1], column[i]];
      }
      let bestShift = shifts[columnIndex];
      TIDY_SHIFTS.forEach((shift) => {
        if (performance.now() >= deadline) return;
        shifts[columnIndex] = shift;
        const score = cost(build());
        if (score < best) {
          best = score;
          bestShift = shift;
        }
      });
      shifts[columnIndex] = bestShift;
    });
    if (best >= start) break;
  }
  return build();
}

function segmentsCross(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

// Liang-Barsky clipping: does the segment a-b pass through the box?
function segmentHitsBox(a, b, left, top, right, bottom) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  const checks = [
    [-dx, a[0] - left],
    [dx, right - a[0]],
    [-dy, a[1] - top],
    [dy, bottom - a[1]],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
}

document.querySelector("#tidy-map").addEventListener("click", () => {
  if (!state.organisms.length) return;
  pushUndo();
  const positions = tidyLayout(state.organisms, state.links);
  state.organisms.forEach((organism) => Object.assign(organism, positions.get(organism.id)));
  render();
  fitToContent();
});

// Pans (without zooming) so the organism is in the middle of the canvas.
function centerOn(organism) {
  view.x = viewport.clientWidth / 2 - (organism.x + NODE_WIDTH / 2) * view.scale;
  view.y = viewport.clientHeight / 2 - (organism.y + nodeHeight(organism) / 2) * view.scale;
  applyView();
  save();
}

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
  if (!state.organisms.some((item) => item.id === selectedId)) return;
  pushUndo();
  trashOrganisms([selectedId]);
  selectedId = null;
  popupOpen = false;
  render();
});

// Deleted organisms go to the trash of their map (map data "trash"), each with the relationships
// it had, so a restore puts the lines back too. They sync and undo together with the map.
function trashOrganisms(ids) {
  const now = Date.now();
  ids.forEach((id) => {
    const organism = state.organisms.find((item) => item.id === id);
    if (!organism) return;
    const links = state.links.filter((link) => link.source === id || link.target === id);
    state.trash.push({ organism, links, trashedAt: now });
    state.links = state.links.filter((link) => !links.includes(link));
    state.organisms = state.organisms.filter((item) => item.id !== id);
  });
}

// Puts a trashed organism back into map data. A relationship whose other organism is still in the
// trash moves to that organism's entry, so it returns when that one is restored.
function putBackOrganism(data, entry) {
  data.trash = data.trash.filter((item) => item !== entry);
  const organism = { ...entry.organism };
  data.organisms.push(organism);
  entry.links.forEach((link) => {
    const otherId = link.source === organism.id ? link.target : link.source;
    if (data.organisms.some((item) => item.id === otherId)) {
      if (!data.links.some((item) => item.id === link.id)) data.links.push(link);
      return;
    }
    const holder = data.trash.find((item) => item.organism.id === otherId);
    if (holder && !holder.links.some((item) => item.id === link.id)) holder.links.push(link);
  });
  return organism;
}

document.querySelector("#remove-image").addEventListener("click", () => {
  const organism = state.organisms.find((item) => item.id === selectedId);
  if (!organism || !organism.imageId) return;
  pushUndo();
  organism.imageId = "";
  document.querySelector("#detail-image").value = "";
  render();
});

document.querySelector("#clear-world").addEventListener("click", () => {
  if (!state.organisms.length) return;
  pushUndo();
  trashOrganisms(state.organisms.map((organism) => organism.id));
  selectedId = null;
  popupOpen = false;
  render();
});

// ---------- View controls ----------

// View menu (like View in a word processor): labels, legend and worldbuilding checks can each be
// shown or hidden. The choice is remembered in this browser.
const viewsMenu = document.querySelector("#views-menu");

function restoreViews() {
  const saved = readJsonKey(VIEWS_KEY);
  views = { ...DEFAULT_VIEWS };
  Object.keys(DEFAULT_VIEWS).forEach((key) => {
    if (typeof saved[key] === "boolean") views[key] = saved[key];
  });
  applyViews();
}

function setView(key, value) {
  views[key] = value;
  safeSet(VIEWS_KEY, JSON.stringify(views));
  applyViews();
  render();
}

function applyViews() {
  viewsMenu.querySelectorAll("input[data-view]").forEach((input) => {
    input.checked = Boolean(views[input.dataset.view]);
  });
  document.querySelector(".legend").hidden = !views.legend;
  checksPanel.hidden = !views.checks;
}

viewsMenu.addEventListener("change", (event) => {
  const input = event.target.closest("input[data-view]");
  if (input) setView(input.dataset.view, input.checked);
});

// The menu closes when clicking anywhere else.
document.addEventListener("click", (event) => {
  if (viewsMenu.open && !viewsMenu.contains(event.target)) viewsMenu.open = false;
});

document.querySelector("#close-checks").addEventListener("click", () => setView("checks", false));

document.querySelector("#close-organism").addEventListener("click", () => {
  popupOpen = false;
  renderDetail();
});

// The menu is hidden with the button inside it and shown again with the button on the canvas edge.
// The choice is remembered.
function setPanelHidden(side, hidden) {
  shell.classList.toggle("sidebar-hidden", hidden);
  const panels = readJsonKey(PANELS_KEY);
  panels[side] = hidden;
  safeSet(PANELS_KEY, JSON.stringify(panels));
  applyView();
}

document.querySelector("#hide-left").addEventListener("click", () => setPanelHidden("left", true));
document.querySelector("#show-left").addEventListener("click", () => setPanelHidden("left", false));

function restorePanels() {
  const panels = readJsonKey(PANELS_KEY);
  shell.classList.toggle("sidebar-hidden", panels.left === true);
}

// Every menu section can be folded open or closed; the choice is remembered per section.
// Every menu section starts closed on each visit; open the one you need. (Older versions
// remembered which were folded; that setting is no longer used.)
function setUpSections() {
  try {
    localStorage.removeItem(SECTIONS_KEY);
  } catch {
    // Storage blocked: nothing to clean up.
  }
  document.querySelectorAll("details[data-section]").forEach((section) => {
    section.open = false;
  });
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
  renderWorld(true);
  renderSync(CloudSync.getState());
});

document.querySelector("#zoom-in").addEventListener("click", () => zoomAt(view.scale * 1.15));
document.querySelector("#zoom-out").addEventListener("click", () => zoomAt(view.scale / 1.15));
document.querySelector("#zoom-reset").addEventListener("click", () => {
  view = { ...DEFAULT_VIEW };
  applyView();
  save();
});
document.querySelector("#zoom-fit").addEventListener("click", fitToContent);

// Zooms and pans so every organism of the map is on screen.
// Parts of the canvas covered by its own controls: open windows (organism, checks) on the left or
// right, legend and zoom buttons at the top or bottom. "Fit all" uses only what stays visible.
function coveredSides() {
  const box = viewport.getBoundingClientRect();
  const sides = { left: 0, right: 0, top: 0, bottom: 0 };
  const onCanvas = (element) => !element.hidden && getComputedStyle(element).position === "absolute" && element.getBoundingClientRect().width > 0;
  [organismPopup, checksPanel].filter(onCanvas).forEach((panel) => {
    const rect = panel.getBoundingClientRect();
    if (rect.left + rect.width / 2 < box.left + box.width / 2) sides.left = Math.max(sides.left, rect.right - box.left);
    else sides.right = Math.max(sides.right, box.right - rect.left);
  });
  [document.querySelector(".legend"), document.querySelector(".zoom-controls")].filter(onCanvas).forEach((bar) => {
    const rect = bar.getBoundingClientRect();
    if (rect.top + rect.height / 2 > box.top + box.height / 2) sides.bottom = Math.max(sides.bottom, box.bottom - rect.top);
    else sides.top = Math.max(sides.top, rect.bottom - box.top);
  });
  // Never leave less than half of the canvas in either direction.
  const across = box.width / 4;
  const down = box.height / 4;
  return {
    left: Math.min(sides.left, across),
    right: Math.min(sides.right, across),
    top: Math.min(sides.top, down),
    bottom: Math.min(sides.bottom, down),
  };
}

function fitToContent() {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  if (!width || !height) return;
  if (!state.organisms.length) {
    view = { ...DEFAULT_VIEW };
  } else {
    const covered = coveredSides();
    const freeWidth = width - covered.left - covered.right;
    const freeHeight = height - covered.top - covered.bottom;
    const minX = Math.min(...state.organisms.map((item) => item.x));
    const minY = Math.min(...state.organisms.map((item) => item.y));
    const maxX = Math.max(...state.organisms.map((item) => item.x + NODE_WIDTH));
    const maxY = Math.max(...state.organisms.map((item) => item.y + nodeHeight(item)));
    const padding = 40;
    const scale = clamp(Math.min((freeWidth - padding * 2) / (maxX - minX), (freeHeight - padding * 2) / (maxY - minY)), 0.25, 1.2);
    view = {
      scale,
      x: covered.left + (freeWidth - (maxX - minX) * scale) / 2 - minX * scale,
      y: covered.top + (freeHeight - (maxY - minY) * scale) / 2 - minY * scale,
    };
  }
  applyView();
  save();
}

function anyOrganismOnScreen(organisms = state.organisms) {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;
  if (!width || !height) return true;
  const left = -view.x / view.scale;
  const top = -view.y / view.scale;
  const right = (width - view.x) / view.scale;
  const bottom = (height - view.y) / view.scale;
  return organisms.some((item) => item.x + NODE_WIDTH > left && item.x < right && item.y + nodeHeight(item) > top && item.y < bottom);
}

// ---------- Projects ----------

projectList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-project-id]");
  if (!button || button.dataset.projectId === activeProjectId) return;
  openProject(button.dataset.projectId);
});

// One small dialog asks for a name: renaming a project or map, and naming a new map. Nothing
// changes until its button is pressed, so lists and tabs do not change while typing.
const renameDialog = document.querySelector("#rename-dialog");
const renameInput = document.querySelector("#rename-input");
let nameDone = null;

function askName({ title, label, value, button }, done) {
  document.querySelector("#rename-title").textContent = title;
  document.querySelector("#rename-label").textContent = label;
  document.querySelector("#rename-submit").textContent = button;
  renameInput.value = value;
  nameDone = done;
  openDialog(renameDialog);
  renameInput.select();
}

document.querySelector("#rename-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = renameInput.value.trim();
  const done = nameDone;
  nameDone = null;
  closeDialog(renameDialog);
  if (name && done) done(name);
});

document.querySelector("#rename-project").addEventListener("click", () => {
  const project = activeProject();
  if (!project) return;
  askName({ title: t("renameProjectTitle"), label: t("projectName"), value: project.name, button: t("save") }, (name) => {
    if (name === project.name) return;
    project.name = name;
    markChanged(project);
    render();
  });
});

function renameMap(map) {
  askName({ title: t("renameMap"), label: t("mapName"), value: map.name, button: t("save") }, (name) => {
    if (name === map.name) return;
    map.name = name;
    markChanged(map);
    const project = records.get(map.projectId);
    if (project) markChanged(project);
    render();
  });
}

document.querySelector("#rename-map").addEventListener("click", () => {
  const map = activeMap();
  if (map) renameMap(map);
});

document.querySelector("#rename-cancel").addEventListener("click", () => {
  nameDone = null;
  closeDialog(renameDialog);
});

// New project: nothing is created until Create. It starts empty or from a template.
const projectDialog = document.querySelector("#project-dialog");
const projectStartList = document.querySelector("#project-start-list");
const newProjectNameInput = document.querySelector("#new-project-name");
let projectNameTouched = false;

function templateOption(name, value, title, description, meta, checked) {
  return `<label class="template-option">
    <input type="radio" name="${name}" value="${escapeHtml(value)}"${checked ? " checked" : ""} />
    <span class="template-text">
      <span class="template-name" dir="auto">${escapeHtml(title)}</span>
      <span class="template-description" dir="auto">${escapeHtml(description)}</span>
      ${meta ? `<span class="template-meta">${escapeHtml(meta)}</span>` : ""}
    </span>
  </label>`;
}

function templateMeta(template) {
  return `${I18N.plural("mapCount", template.mapCount)} · ${I18N.plural("organismCount", template.organismCount)}`;
}

document.querySelector("#new-project").addEventListener("click", () => {
  const templates = Templates.list(I18N.getLanguage());
  projectStartList.innerHTML =
    templateOption("start", "", t("startEmpty"), t("startEmptyDescription"), "", true) +
    templates.map((template) => templateOption("start", template.id, template.name, template.description, templateMeta(template), false)).join("");
  projectNameTouched = false;
  suggestProjectName();
  openDialog(projectDialog);
  newProjectNameInput.select();
});

newProjectNameInput.addEventListener("input", () => {
  projectNameTouched = true;
});

projectStartList.addEventListener("change", () => {
  if (!projectNameTouched) suggestProjectName();
});

// Suggests the template's name (or "Untitled project"), numbered when that name is already used.
function suggestProjectName() {
  const templateId = projectStartList.querySelector("input:checked")?.value;
  const template = Templates.list(I18N.getLanguage()).find((item) => item.id === templateId);
  newProjectNameInput.value = uniqueProjectName(template ? template.name : t("untitledProject"));
}

document.querySelector("#project-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const templateId = projectStartList.querySelector("input:checked")?.value || "";
  const name = newProjectNameInput.value.trim();
  closeDialog(projectDialog);
  if (templateId) {
    const template = Templates.build(templateId, I18N.getLanguage(), createId);
    createProject(name || template.name, template.maps, template.world);
  } else {
    createProject(name || t("untitledProject"), [{ name: t("newMapName", { count: 1 }) }]);
  }
});

document.querySelector("#project-cancel").addEventListener("click", () => closeDialog(projectDialog));

// Template: adds the template's maps to the open project as new map tabs.
const templateDialog = document.querySelector("#template-dialog");
const templateList = document.querySelector("#template-list");

document.querySelector("#open-templates").addEventListener("click", () => {
  const project = activeProject();
  if (!project) return;
  const templates = Templates.list(I18N.getLanguage());
  templateList.innerHTML = templates
    .map((template, index) => templateOption("template", template.id, template.name, template.description, templateMeta(template), index === 0))
    .join("");
  document.querySelector("#template-intro").textContent = t("templateIntro", { project: displayName(project.name, "untitledProject") });
  openDialog(templateDialog);
});

function uniqueProjectName(base) {
  return uniqueName(base, liveProjects());
}

// base, or base with the first free number ("Nest 2") when an item already has that name.
function uniqueName(base, items) {
  const names = new Set(items.map((item) => (item.name || "").trim().toLowerCase()));
  if (!names.has(base.trim().toLowerCase())) return base;
  let number = 2;
  while (names.has(`${base} ${number}`.toLowerCase())) number += 1;
  return `${base} ${number}`;
}

document.querySelector("#template-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const selected = templateList.querySelector("input:checked");
  const project = activeProject();
  if (!selected || !project) return;
  const template = Templates.build(selected.value, I18N.getLanguage(), createId);
  closeDialog(templateDialog);
  const added = template.maps.map((map) => addMap(uniqueName(map.name, mapsOf(project.id)), map.data));
  if (added[0]) openMap(added[0].id);
});

document.querySelector("#template-cancel").addEventListener("click", () => closeDialog(templateDialog));

document.querySelector("#duplicate-project").addEventListener("click", () => {
  const project = activeProject();
  if (!project) return;
  save();
  const sourceMaps = mapsOf(project.id);
  const maps = sourceMaps.map((map) => ({ name: map.name, data: cloneMapData(map.data) }));
  const atlas = Atlas.copyAtlas(project, sourceMaps);
  const copy = createProject(t("copyName", { name: project.name }), maps, JSON.parse(JSON.stringify(worldSheet(project))));
  attachAtlas(copy, atlas);
});

// Puts a world map from a file or a copy on a new project, with its pins on the new maps.
async function attachAtlas(project, atlas) {
  if (!project || !atlas) return;
  project.data.atlas = await Atlas.importAtlas(atlas, mapsOf(project.id).map((map) => map.id));
  markChanged(project);
  render();
}

document.querySelector("#delete-project").addEventListener("click", () => {
  const project = activeProject();
  if (!project) return;
  flushSave();
  trashRecord(project);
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
    world: worldSheet(project),
    atlas: Atlas.exportAtlas(project, mapsOf(project.id)),
    maps: mapsOf(project.id).map(exportMap),
  };
  download(`${slugify(project.name) || "motd-project"}.json`, file);
});

document.querySelector("#import-project").addEventListener("change", async (event) => {
  const parsed = await readImportFile(event.target);
  if (!parsed) return;
  const maps = [];
  for (const map of parsed.maps) maps.push({ name: map.name, data: await internalizeImages(map.data, map.legacy) });
  const project = createProject(parsed.name, maps, parsed.world);
  await attachAtlas(project, parsed.atlas);
});

function createProject(name, maps, world) {
  flushSave();
  const project = storeRecord(newRecord("project", { name, data: { world: normalizeSheet(world) } }));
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

// Removes a record for good. The tombstone (no data) tells other devices to remove it too.
function deleteRecord(record) {
  record.deleted = true;
  record.data = null;
  delete record.trashedAt;
  markChanged(record);
}

// Deleting a project or map moves it to the trash; it can be restored for TRASH_KEEP_MS.
function trashRecord(record) {
  record.trashedAt = Date.now();
  markChanged(record);
}

function trashedItems() {
  return [...records.values()]
    .filter((record) => (record.kind === "project" || record.kind === "map") && !record.deleted && record.trashedAt)
    .sort((a, b) => b.trashedAt - a.trashedAt);
}

function restoreFromTrash(record) {
  delete record.trashedAt;
  markChanged(record);
  // A map can only come back inside a project that is not in the trash.
  const project = record.kind === "map" ? records.get(record.projectId) : record;
  if (project && project !== record && project.trashedAt) {
    delete project.trashedAt;
    markChanged(project);
  }
  if (record.kind === "map") openMap(record.id);
  else openProject(record.id);
}

function deleteForever(record) {
  if (record.kind === "project") {
    [...records.values()]
      .filter((item) => item.kind === "map" && !item.deleted && item.projectId === record.id)
      .forEach(deleteRecord);
  }
  deleteRecord(record);
}

// Trashed organisms of every map that is not itself in the trash (those come back with their map).
function trashedOrganisms() {
  const list = [];
  liveProjects().forEach((project) =>
    mapsOf(project.id).forEach((map) => {
      const trash = map.id === activeMapId ? state.trash : map.data?.trash;
      (Array.isArray(trash) ? trash : []).forEach((entry) => list.push({ project, map, entry }));
    }),
  );
  return list;
}

// Everything the trash dialog lists, newest first.
function trashEntries() {
  const recordEntries = trashedItems().map((record) => ({ kind: record.kind, trashedAt: record.trashedAt, record }));
  const organismEntries = trashedOrganisms().map((item) => ({ kind: "organism", trashedAt: item.entry.trashedAt, ...item }));
  return [...recordEntries, ...organismEntries].sort((a, b) => b.trashedAt - a.trashedAt);
}

// Removes trashed organisms for good from one map: those for which drop(entry) is true.
// The open map's undo history is cleared, so an undo cannot bring them back.
function dropTrashedOrganisms(map, drop) {
  if (map.id === activeMapId) {
    const before = state.trash.length;
    state.trash = state.trash.filter((entry) => !drop(entry));
    if (state.trash.length === before) return;
    undoStack = [];
    updateUndoButton();
    contentChanged = true;
    save();
    return;
  }
  const data = normalizeMapData(map.data);
  const kept = data.trash.filter((entry) => !drop(entry));
  if (kept.length === data.trash.length) return;
  map.data = { ...data, trash: kept };
  markChanged(map);
}

function restoreOrganism(mapId, organismId) {
  const map = records.get(mapId);
  if (!map || map.deleted || map.trashedAt) return;
  if (map.id !== activeMapId) openMap(map.id);
  const entry = state.trash.find((item) => item.organism.id === organismId);
  if (!entry) return;
  pushUndo();
  const organism = putBackOrganism(state, entry);
  selectedId = organism.id;
  popupOpen = true;
  render();
  if (!anyOrganismOnScreen([organism])) fitToContent();
}

function purgeOldTrash() {
  const cutoff = Date.now() - TRASH_KEEP_MS;
  trashedItems()
    .filter((record) => record.trashedAt < cutoff)
    .forEach(deleteForever);
  records.forEach((record) => {
    if (record.kind === "map" && !record.deleted) dropTrashedOrganisms(record, (entry) => entry.trashedAt < cutoff);
  });
}

function renderTrashButton() {
  const count = trashEntries().length;
  document.querySelector("#trash-label").textContent = count ? t("trashCount", { count: I18N.formatNumber(count) }) : t("trash");
}

const trashDialog = document.querySelector("#trash-dialog");
const trashList = document.querySelector("#trash-list");

function renderTrash() {
  const items = trashEntries();
  trashList.innerHTML = items
    .map((item) => {
      const date = I18N.formatDate(item.trashedAt);
      let name;
      let meta;
      let ids;
      if (item.kind === "organism") {
        name = displayName(item.entry.organism.name, "unnamed");
        meta = t("trashedOrganism", {
          role: t(`roles.${item.entry.organism.role}`),
          map: displayName(item.map.name, "mainMapName"),
          project: displayName(item.project.name, "untitledProject"),
          date,
        });
        ids = `data-kind="organism" data-map="${escapeHtml(item.map.id)}" data-id="${escapeHtml(item.entry.organism.id)}"`;
      } else {
        const { record } = item;
        name = displayName(record.name, record.kind === "project" ? "untitledProject" : "mainMapName");
        meta =
          record.kind === "project"
            ? t("trashedProject", { maps: I18N.plural("mapCount", mapsOf(record.id).length), date })
            : t("trashedMap", { project: displayName(records.get(record.projectId)?.name, "untitledProject"), date });
        ids = `data-kind="${record.kind}" data-id="${escapeHtml(record.id)}"`;
      }
      return `<li class="trash-item">
        <span class="trash-text">
          <span class="trash-name" dir="auto">${escapeHtml(name)}</span>
          <span class="trash-meta">${escapeHtml(meta)}</span>
        </span>
        <span class="trash-actions">
          <button type="button" data-action="restore" ${ids}>${escapeHtml(t("restore"))}</button>
          <button type="button" class="danger" data-action="forever" ${ids}>${escapeHtml(t("deleteForever"))}</button>
        </span>
      </li>`;
    })
    .join("");
  document.querySelector("#trash-empty").hidden = items.length > 0;
  document.querySelector("#empty-trash").disabled = items.length === 0;
}

document.querySelector("#open-trash").addEventListener("click", () => {
  renderTrash();
  openDialog(trashDialog);
});

trashList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const restore = button.dataset.action === "restore";
  if (button.dataset.kind === "organism") {
    const map = records.get(button.dataset.map);
    const id = button.dataset.id;
    if (!map) return;
    if (restore) {
      restoreOrganism(map.id, id);
    } else {
      const entry = trashedOrganisms().find((item) => item.map === map && item.entry.organism.id === id);
      if (!entry || !window.confirm(t("confirmDeleteForever", { name: entry.entry.organism.name }))) return;
      dropTrashedOrganisms(map, (item) => item.organism.id === id);
    }
  } else {
    const record = records.get(button.dataset.id);
    if (!record) return;
    if (restore) {
      restoreFromTrash(record);
    } else {
      if (!window.confirm(t("confirmDeleteForever", { name: record.name }))) return;
      deleteForever(record);
    }
  }
  renderTrash();
  render();
});

document.querySelector("#empty-trash").addEventListener("click", () => {
  if (!trashEntries().length || !window.confirm(t("confirmEmptyTrash"))) return;
  trashedItems().forEach(deleteForever);
  records.forEach((record) => {
    if (record.kind === "map" && !record.deleted) dropTrashedOrganisms(record, () => true);
  });
  renderTrash();
  render();
});

document.querySelector("#trash-close").addEventListener("click", () => closeDialog(trashDialog));

// Shown when the app was opened in another tab. It cannot be dismissed: this tab has stopped
// saving and syncing. "Use in this tab" reloads it, which makes it the active tab again.
const tabDialog = document.querySelector("#tab-dialog");
tabDialog.addEventListener("cancel", (event) => event.preventDefault());
document.querySelector("#use-here").addEventListener("click", () => window.location.reload());

function openDialog(dialog) {
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closeDialog(dialog) {
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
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

// ---------- World and ecosystem ----------

// Two "sheets" describe where the organisms live:
//   - the World section: the whole world of the open project (project.data.world), the same for
//     all its maps: atmosphere, gravity, day length, climate...
//   - the Ecosystem map section: the open map's own ecosystem (map.data.habitat): habitat type,
//     location, energy source, light, water...
// Each sheet is { description, properties: [{ key, label?, value }], ignoredHints: [id] }. A key is
// one of the suggestions below or "custom-<id>" with its own label. Where both sheets have the same
// key (temperature, light...), the ecosystem's value counts for that map.
const WORLD_PRESETS = [
  "oxygen", "carbonDioxide", "pressure", "gravity", "temperature", "dayLength", "yearLength",
  "axialTilt", "light", "waterCover", "salinity", "humidity", "terrain", "climate", "soil",
];
const ECOSYSTEM_PRESETS = [
  "habitatType", "location", "energySource", "light", "temperature", "humidity", "water",
  "dissolvedOxygen", "salinity", "terrain", "soil", "depthAltitude", "size", "climate",
];
// Earth values shown for comparison (sources in README) and examples for the ecosystem fields.
const EARTH_KEYS = new Set([
  "oxygen", "carbonDioxide", "pressure", "gravity", "temperature", "dayLength", "yearLength",
  "axialTilt", "light", "waterCover", "salinity", "dissolvedOxygen",
]);
const EXAMPLE_KEYS = new Set(["habitatType", "location", "energySource", "water", "depthAltitude", "size"]);
const PRESET_KEYS = new Set([...WORLD_PRESETS, ...ECOSYSTEM_PRESETS]);
const OTHER_PROPERTY = "__other";
const MAX_IGNORED_HINTS = 50;

const isPreset = (key) => PRESET_KEYS.has(key);

function normalizeSheet(sheet) {
  const source = sheet && typeof sheet === "object" ? sheet : {};
  const seen = new Set();
  const properties = [];
  (Array.isArray(source.properties) ? source.properties : []).forEach((property) => {
    if (!property || typeof property.key !== "string" || !property.key || seen.has(property.key)) return;
    const label = typeof property.label === "string" ? property.label.trim() : "";
    if (!isPreset(property.key) && !label) return;
    seen.add(property.key);
    const item = { key: property.key, value: typeof property.value === "string" ? property.value : "" };
    if (label && !isPreset(property.key)) item.label = label;
    properties.push(item);
  });
  const ignoredHints = (Array.isArray(source.ignoredHints) ? source.ignoredHints : [])
    .filter((id) => typeof id === "string" && id)
    .slice(-MAX_IGNORED_HINTS);
  return { description: typeof source.description === "string" ? source.description : "", properties, ignoredHints };
}

function propertyName(property) {
  return isPreset(property.key) ? t(`prop_${property.key}`) : property.label;
}

function earthHint(key) {
  return EARTH_KEYS.has(key) ? t("earthValue", { value: t(`earth_${key}`) }) : "";
}

function worldSheet(project = activeProject()) {
  if (!project) return normalizeSheet(null);
  if (!project.data || typeof project.data !== "object") project.data = {};
  project.data.world = normalizeSheet(project.data.world);
  return project.data.world;
}

function habitatSheet(map = activeMap()) {
  if (!map || !map.data) return normalizeSheet(null);
  map.data.habitat = normalizeSheet(map.data.habitat);
  return map.data.habitat;
}

// One editor per sheet, built from the same markup ([data-sheet] in index.html).
function sheetEditor(scope) {
  const root = document.querySelector(`[data-sheet="${scope}"]`);
  const intro = root.querySelector("[data-sheet-intro]");
  const description = root.querySelector("[data-sheet-description]");
  const list = root.querySelector("[data-sheet-properties]");
  const add = root.querySelector("[data-sheet-add]");
  const hintList = root.querySelector("[data-sheet-hints]");
  const showIgnored = root.querySelector("[data-sheet-show-ignored]");
  const presets = scope === "world" ? WORLD_PRESETS : ECOSYSTEM_PRESETS;
  const sheet = () => (scope === "world" ? worldSheet() : habitatSheet());
  let signature = "";

  // Grey text in an empty field: Earth for the world; for the ecosystem the world's value, an
  // example, or Earth.
  function placeholder(key) {
    if (scope === "ecosystem") {
      const shared = worldSheet().properties.find((property) => property.key === key && property.value.trim());
      if (shared) return t("worldValue", { value: shared.value.trim() });
      if (EXAMPLE_KEYS.has(key)) return t(`ex_${key}`);
    }
    return earthHint(key);
  }

  function currentSignature() {
    const project = activeProject();
    const map = activeMap();
    return JSON.stringify([I18N.getLanguage(), project && project.id, project && project.name, map && map.id, map && map.name, worldSheet(project), habitatSheet(map)]);
  }

  function render(force = false) {
    const project = activeProject();
    const map = activeMap();
    if (!project || !map) return;
    const next = currentSignature();
    if (!force && next === signature) return;
    // Never rebuild the fields under the cursor; a change from another device shows on leaving them.
    if (!force && root.contains(document.activeElement)) return;
    signature = next;
    const data = sheet();
    intro.textContent = scope === "world" ? t("worldIntro", { project: project.name }) : t("ecosystemIntro", { map: map.name });
    description.value = data.description;
    list.innerHTML = data.properties
      .map((property) => {
        const name = propertyName(property);
        const remove = escapeHtml(t("removeProperty", { name }));
        return `<li class="sheet-property" data-key="${escapeHtml(property.key)}">
          <label>
            <span class="sheet-property-name">${escapeHtml(name)}</span>
            <input type="text" value="${escapeHtml(property.value)}" placeholder="${escapeHtml(placeholder(property.key))}" />
          </label>
          <button class="icon-button" type="button" data-action="remove" aria-label="${remove}" title="${remove}">×</button>
        </li>`;
      })
      .join("");
    const used = new Set(data.properties.map((property) => property.key));
    add.innerHTML = [
      `<option value="">${escapeHtml(t("addProperty"))}</option>`,
      ...presets.filter((key) => !used.has(key)).map((key) => `<option value="${key}">${escapeHtml(t(`prop_${key}`))}</option>`),
      `<option value="${OTHER_PROPERTY}">${escapeHtml(t("otherProperty"))}</option>`,
    ].join("");
    renderHints();
  }

  // The hints whose value comes from this sheet, without the ones ignored here.
  function renderHints() {
    const data = sheet();
    const mine = activeProject() && activeMap() ? worldHints().filter((hint) => hint.scope === scope) : [];
    const shown = mine.filter((hint) => !data.ignoredHints.includes(hint.id));
    const ignored = mine.length - shown.length;
    const ignoreLabel = escapeHtml(t("ignoreHint"));
    hintList.innerHTML = shown
      .map((hint) => `<li data-hint="${escapeHtml(hint.id)}"><span>${escapeHtml(hint.text)}</span><button type="button" class="hint-ignore" title="${ignoreLabel}">${ignoreLabel}</button></li>`)
      .join("");
    hintList.hidden = !shown.length;
    showIgnored.hidden = !ignored;
    showIgnored.textContent = t("showIgnored", { count: ignored });
  }

  // A typed change: saved and synced like any other edit, without rebuilding the fields.
  function changed() {
    const project = activeProject();
    if (!project) return;
    if (scope === "ecosystem" && activeMap()) markChanged(activeMap());
    markChanged(project);
    signature = currentSignature();
    renderChecks();
  }

  function addProperty(property) {
    sheet().properties.push(property);
    changed();
    render(true);
    const input = list.querySelector(`.sheet-property[data-key="${CSS.escape(property.key)}"] input`);
    if (input) input.focus();
  }

  description.addEventListener("input", () => {
    sheet().description = description.value;
    changed();
  });

  list.addEventListener("input", (event) => {
    const item = event.target.closest(".sheet-property");
    if (!item || event.target.tagName !== "INPUT") return;
    const property = sheet().properties.find((entry) => entry.key === item.dataset.key);
    if (property) property.value = event.target.value;
    changed();
  });

  list.addEventListener("click", (event) => {
    const item = event.target.closest("button[data-action=remove]") && event.target.closest(".sheet-property");
    if (!item) return;
    const data = sheet();
    data.properties = data.properties.filter((entry) => entry.key !== item.dataset.key);
    changed();
    render(true);
  });

  hintList.addEventListener("click", (event) => {
    const item = event.target.closest(".hint-ignore") && event.target.closest("li[data-hint]");
    if (!item) return;
    const data = sheet();
    data.ignoredHints = [...data.ignoredHints.filter((id) => id !== item.dataset.hint), item.dataset.hint].slice(-MAX_IGNORED_HINTS);
    changed();
    renderHints();
  });

  showIgnored.addEventListener("click", () => {
    const current = new Set(worldHints().map((hint) => hint.id));
    const data = sheet();
    data.ignoredHints = data.ignoredHints.filter((id) => !current.has(id));
    changed();
    renderHints();
  });

  add.addEventListener("change", () => {
    const key = add.value;
    add.value = "";
    if (!key) return;
    if (key !== OTHER_PROPERTY) {
      addProperty({ key, value: "" });
      return;
    }
    askName({ title: t("newPropertyTitle"), label: t("propertyName"), value: "", button: t("add") }, (label) =>
      addProperty({ key: `custom-${createId()}`, label, value: "" }),
    );
  });

  // Leaving the fields shows any change that arrived from another device meanwhile.
  root.addEventListener("focusout", () =>
    setTimeout(() => {
      if (!root.contains(document.activeElement)) render(true);
    }, 0),
  );

  return { render, renderHints };
}

const worldEditor = sheetEditor("world");
const ecosystemEditor = sheetEditor("ecosystem");

function renderWorld(force = false) {
  worldEditor.render(force);
  ecosystemEditor.render(force);
}

// ---------- World hints ----------

// Plain-language hints when the open map's conditions are far from what life on Earth copes with,
// or do not fit its organisms. Each hint shows in the section its value came from (World or
// Ecosystem map), can be ignored there, and is listed in Worldbuilding checks. An ignored hint
// comes back when its value changes. Thresholds and their sources: README, "World hints".
const PLANET_WIDE = ["gravity", "dayLength", "yearLength", "axialTilt"];
// "No light at all": a value that starts with none / tidak ada, is only "dark" / "gelap", or says
// so outright. A passing "dark" ("dark red dwarf", "dark winters", "hutan gelap") is not enough.
const LIGHTLESS = new RegExp(
  [
    "^\\s*(none|nothing|no\\b|tidak ada|nihil)",
    "^\\s*(dark|darkness|gelap)\\s*[.!]?\\s*$",
    "\\b(no light|lightless|pitch[- ]black|(total|complete|permanent|eternal) darkness|always dark|never any light)\\b",
    "tanpa cahaya|tidak ada cahaya|gelap (total|gulita|abadi)|selalu gelap",
  ].join("|"),
  "i",
);
// Light is checked by what it does for photosynthesis, the usual base of a food web. Light from a
// star (any sun) feeds producers. Other light does not: moonlight is too dim, bioluminescence
// adds no new energy, the glow of hot rock or of crystals is too faint. Sources: README, "Hints".
const STAR_LIGHT = /\b(suns?|sunlight|sunshine|sunny|daylight|stars?|starlight|(red|brown|white|yellow|orange|blue) (dwarf|giant))\b|matahari|siang hari|bintang/i;
const LIGHT_KINDS = [
  ["bio", /biolumin|firefl|glow[- ]?worm|glowing (fungi|fungus|mushrooms?|moss|algae|plankton)|jamur bercahaya|kunang/i],
  ["moon", /\bmoon(s|light|lit)?\b|cahaya bulan|sinar bulan|bulan purnama/i],
  ["heat", /lava|magma|volcan|vulkan|\bfires?\b|\bflames?\b|incandesc|\bapi\b|pijar|hydrothermal|geothermal|\bvents?\b|ventilasi|panas bumi/i],
  ["glow", /glow|crystal|kristal|aurora|phosphor|fosfor|radioactiv|radioaktif|pendar|lumines/i],
];

// "none", "bio", "moon", "heat" or "glow" when the light cannot feed producers; null when it can,
// or when the text does not say.
function lightKind(text) {
  if (!text || STAR_LIGHT.test(text)) return null;
  const found = LIGHT_KINDS.find(([, pattern]) => pattern.test(text));
  if (found) return found[0];
  return LIGHTLESS.test(text) ? "none" : null;
}

// Energy that does not come from light: chemosynthesis, or food from outside the ecosystem
// (marine snow, carrion, guano, leaf litter...), as in the deep sea and in caves.
const OTHER_ENERGY = new RegExp(
  [
    "chemo|kemo|\\bvents?\\b|ventilasi|hydrothermal|hidrotermal|mineral|geotherm|sulf|belerang|methan|metana|radio|hydrogen|hidrogen",
    "marine snow|salju laut|detrit|sinking|tenggelam|carrion|bangkai|whale fall|leaf litter|serasah|daun gugur",
    "guano|\\bdung\\b|kotoran|organic dust|debu organik|allochthon|alokton|plant debris|washed in|runoff",
    "terbawa (air|arus|banjir)|from above|dari atas|from outside|dari luar",
  ].join("|"),
  "i",
);

// ---------- Biome checks (an ecosystem map pinned on the world map) ----------

// Words in a habitat type that name a biome (English and Indonesian). A word for the coast names
// no biome: a beach or estuary sits between land and sea. Mangroves are a biome of their own.
const MANGROVE_WORDS = /\bmangroves?\b|bakau/i;
const COAST_WORDS = /\b(coast(al)?|shore|beach|estuar(y|ies)|lagoons?|tidal|intertidal|littoral)\b|pantai|pesisir|muara|laguna|pasang surut/i;
const BIOME_WORDS = [
  [MANGROVE_WORDS, ["mangrove"]],
  [/polar desert|gurun kutub/i, ["ice", "tundra"]],
  [/semi[- ]?(arid|desert)|scrub(land)?|shrubland|chaparral|semi[- ]?kering|semak kering/i, ["semiArid"]],
  [/\b(deserts?|dunes?)\b|gurun|padang pasir|bukit pasir/i, ["desert"], "plain"],
  [/\b(ocean|open sea|deep sea|sea ?floor|abyss(al)?|coral reefs?|reefs?|pelagic|marine)\b|samudr?e?a|laut dalam|laut lepas|dasar laut|terumbu/i, ["ocean"]],
  [/\b(lakes?|ponds?|rivers?|streams?|springs?)\b|danau|kolam|telaga|sungai|mata air/i, ["lake"]],
  [/\b(marsh(es)?|swamps?|bogs?|fens?|wetlands?|peat)\b|rawa|gambut|lahan basah/i, ["wetland"]],
  [/\b(glaciers?|ice ?(sheet|cap|field)s?|polar ice)\b|gletser|lapisan es|tudung es|es abadi/i, ["ice"]],
  [/\b(snow ?fields?|perennial snow|permanent snow|eternal snow|nival|n[ée]v[ée]|snow ?line|snowy peaks?|snow[- ]capped)\b|salju abadi|padang salju|puncak bersalju|garis salju|nival/i, ["snow"]],
  [/\btundra\b/i, ["tundra"]],
  [/\b(taiga|boreal)\b/i, ["taiga"]],
  [/\b(savannas?|savannahs?)\b|sabana|savana/i, ["savanna"]],
  [/\b(grasslands?|prairies?|steppes?|meadows?|pampas)\b|padang rumput|stepa|prairi/i, ["grassland"]],
  [/\b(mountains?|alpine|montane|highlands?)\b|pegunungan|gunung|dataran tinggi|alpin/i, ["mountain"]],
];
// Forests, most specific first: only the first that matches counts.
const FOREST_WORDS = [
  [/(tropical|tropis)\W+(rain ?forest|hutan hujan)|(rain ?forest|hutan hujan)\W+(tropical|tropis)|\bjungle\b|rimba/i, ["tropicalRainforest"]],
  [/(temperate|beriklim sedang|iklim sedang)\W+(rain ?forest)|hutan hujan (beriklim|iklim) sedang/i, ["temperateRainforest"]],
  [/\brain ?forest\b|hutan hujan/i, ["tropicalRainforest", "temperateRainforest"]],
  [/\b(deciduous|temperate)\W+(forest|woodland)|hutan (gugur|meranggas|beriklim sedang|iklim sedang)/i, ["temperateForest"]],
  [/\b(forest|woodland|woods)\b|hutan/i, ["temperateForest", "temperateRainforest", "tropicalRainforest", "taiga"]],
];
const LAND_BIOMES = ["ice", "snow", "tundra", "taiga", "temperateForest", "temperateRainforest", "tropicalRainforest", "wetland", "grassland", "savanna", "semiArid", "desert", "mountain", "mangrove"];
// Biomes that blend into each other at their borders, or share plants and climate.
const BIOME_NEIGHBOURS = {
  ice: ["tundra", "mountain", "snow"],
  // Permanent snow lies on mountains above the snow line, next to glaciers and alpine tundra.
  snow: ["ice", "mountain", "tundra"],
  tundra: ["ice", "taiga", "mountain", "snow"],
  taiga: ["tundra", "temperateForest", "mountain", "wetland"],
  temperateForest: ["temperateRainforest", "taiga", "mountain"],
  temperateRainforest: ["temperateForest", "mountain"],
  tropicalRainforest: ["mountain", "mangrove"],
  grassland: ["savanna", "semiArid", "mountain"],
  savanna: ["grassland", "semiArid"],
  semiArid: ["desert", "grassland", "savanna"],
  desert: ["semiArid"],
  mountain: ["ice", "snow", "tundra", "taiga", "temperateForest", "temperateRainforest", "tropicalRainforest", "grassland"],
  wetland: [],
  // A mangrove strip is narrow: the sea, a swamp or the forest behind it is next to it.
  mangrove: ["ocean", "wetland", "tropicalRainforest", "savanna"],
  ocean: ["mangrove"],
};

// The biomes a habitat type names: from the project's own biome names, every language's biome
// names, and the words above.
function biomesNamed(text, ownNames = {}) {
  const value = String(text || "").trim();
  if (!value || (COAST_WORDS.test(value) && !MANGROVE_WORDS.test(value))) return [];
  const lower = value.toLowerCase();
  const found = new Set();
  Object.entries(ownNames).forEach(([key, name]) => {
    if (name && lower.includes(name.toLowerCase())) found.add(key);
  });
  Atlas.BIOMES.forEach(({ key }) => {
    Object.values(I18N.translations).forEach((dictionary) => {
      const name = dictionary[`biome_${key}`];
      if (typeof name === "string" && lower === name.toLowerCase()) found.add(key);
    });
  });
  // "Semi-desert" and "polar desert" are not deserts.
  const plain = value.replace(/semi[- ]?deserts?|polar deserts?|gurun kutub|semi[- ]?gurun/gi, " ");
  BIOME_WORDS.forEach(([pattern, keys, on]) => {
    if (pattern.test(on === "plain" ? plain : value)) keys.forEach((key) => found.add(key));
  });
  // "Mangrove forest" names mangroves, not forests in general.
  const forest = MANGROVE_WORDS.test(value) ? null : FOREST_WORDS.find(([pattern]) => pattern.test(value));
  if (forest) forest[1].forEach((key) => found.add(key));
  return [...found];
}

// Does a biome named in the habitat type fit one on the map?
function biomeFits(named, onMap) {
  if (named === onMap) return true;
  // A lake, river or wetland can be anywhere on land; small ones are not painted.
  if ((named === "lake" || named === "wetland") && onMap !== "ocean") return true;
  // Mountains can be too small to paint on the map.
  if (named === "mountain" && LAND_BIOMES.includes(onMap)) return true;
  return (BIOME_NEIGHBOURS[named] || []).includes(onMap);
}

// Usual mean temperature of a biome (°C), after the Whittaker diagram and Köppen classes (README);
// a hint only beyond 5 °C outside it.
const BIOME_TEMPERATURES = {
  ice: { max: 0, range: "ice" },
  snow: { max: 0, range: "snow" },
  tundra: { max: 3, range: "tundra" },
  taiga: { max: 3, range: "taiga" },
  temperateForest: { min: 5, max: 20, range: "temperate" },
  temperateRainforest: { min: 5, max: 20, range: "temperate" },
  tropicalRainforest: { min: 20, max: 30, range: "tropicalRainforest" },
  savanna: { min: 18, range: "savanna" },
  mangrove: { min: 20, range: "mangrove" },
};
const TEMPERATURE_MARGIN = 5;

const DRY_WORDS = /\b(arid|dry|drought|parched)\b|kering|gersang|kemarau panjang/i;
const SEASONAL_DRY = /dry seasons?|musim (kering|kemarau)/gi;
const RAIN_WORDS = /heavy rain|\brainy\b|torrential|monsoon|downpours?|frequent rain|hujan (lebat|deras)|sering hujan|banyak hujan|curah hujan tinggi|monsun/i;
const COLD_WORDS = /\b(frozen|freezing|icy|snowy|snow|permafrost|glacial)\b|beku|bersalju|salju|es abadi/i;
const HOT_WORDS = /\b(tropical|scorching|sweltering|torrid)\b|tropis|terik|panas menyengat/i;
const CLIMATE_CHECKS = [
  ["dry", (text) => DRY_WORDS.test(text.replace(SEASONAL_DRY, "")), ["tropicalRainforest", "temperateRainforest", "wetland"]],
  ["wet", (text) => RAIN_WORDS.test(text), ["desert"]],
  ["cold", (text) => COLD_WORDS.test(text), ["tropicalRainforest", "savanna", "mangrove"]],
  ["hot", (text) => HOT_WORDS.test(text), ["ice", "snow", "tundra"]],
];

// Hints for an ecosystem pinned on the world map, from the ecosystem's own values only (the
// world's values describe the whole planet, not this place). A hint needs every biome near the
// pin to disagree.
function biomeHints(habitat, place) {
  // Biome hints can be turned off for a region (or the world) that follows other rules than Earth's.
  if (!place || place.hintsOff) return [];
  const own = {};
  habitat.properties.forEach((property) => {
    if (property.value.trim()) own[property.key] = property.value.trim();
  });
  const hints = [];
  const push = (type, key, extra = {}) =>
    hints.push({ id: `${type}:${place.key}:${own[key]}`, text: t(type, { value: own[key], biome: place.name, place: place.place, ...extra }), scope: "ecosystem" });

  const named = biomesNamed(own.habitatType, place.names);
  if (named.length && !named.some((key) => place.nearby.some((onMap) => biomeFits(key, onMap)))) push("hintBiomeHabitat", "habitatType");

  // For temperature and climate, the sea beside a coast does not change the land's climate.
  const around = place.key === "ocean" ? place.nearby : place.nearby.filter((key) => key !== "ocean");
  const temperatures = temperaturesC(own.temperature);
  if (temperatures.length) {
    const mean = temperatures.reduce((sum, value) => sum + value, 0) / temperatures.length;
    const outside = (key) => {
      const range = BIOME_TEMPERATURES[key];
      if (!range) return false;
      return (range.min !== undefined && mean < range.min - TEMPERATURE_MARGIN) || (range.max !== undefined && mean > range.max + TEMPERATURE_MARGIN);
    };
    if (BIOME_TEMPERATURES[place.key] && around.every(outside)) {
      push("hintBiomeTemperature", "temperature", { range: t(`biomeRange_${BIOME_TEMPERATURES[place.key].range}`) });
    }
  }

  ["climate", "humidity"].forEach((key) => {
    if (!own[key]) return;
    const check = CLIMATE_CHECKS.find(([, test, biomes]) => biomes.includes(place.key) && around.every((onMap) => biomes.includes(onMap)) && test(own[key]));
    if (check) push("hintBiomeClimate", key, { reason: t(`biomeReason_${check[0] === "cold" && place.key === "mangrove" ? "frost" : check[0]}`) });
  });
  return hints;
}

// Numbers in a typed value, in order. "0,8" is 0.8; with thousands, "40,000" and "40.000" are 40000
// (but "0.006" stays 0.006).
// A dash between numbers ("10-30 °C") is a range, not a minus sign.
function numbersIn(text, { thousands = false } = {}) {
  const pattern = thousands ? /(^|[^\d.,])([-−]?)([1-9]\d{0,2}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)/g : /(^|[^\d.,])([-−]?)(\d+(?:[.,]\d+)?)/g;
  const values = [];
  for (const match of String(text || "").matchAll(pattern)) {
    const digits = thousands && /^[1-9]\d{0,2}([.,]\d{3})+$/.test(match[3]) ? match[3].replace(/[.,]/g, "") : match[3].replace(",", ".");
    values.push((match[2] ? -1 : 1) * Number(digits));
  }
  return values.filter((value) => Number.isFinite(value));
}

function oxygenPercent(text) {
  const [value] = numbersIn(text);
  if (value === undefined) return null;
  return /ppm/i.test(text) ? value / 10000 : value;
}

function carbonDioxidePpm(text) {
  const [value] = numbersIn(text, { thousands: true });
  if (value === undefined) return null;
  return /%/.test(text) ? value * 10000 : value;
}

function temperaturesC(text) {
  const values = numbersIn(text);
  if (/°\s*F\b|\bfahrenheit/i.test(text)) return values.map((value) => ((value - 32) * 5) / 9);
  if (/(^|[\d\s])K\b|kelvin/i.test(text) && !/°/.test(text)) return values.map((value) => value - 273.15);
  return values;
}

function gravityG(text) {
  const [value] = numbersIn(text);
  if (value === undefined) return null;
  return /m\s*\/\s*s/i.test(text) ? value / 9.80665 : value;
}

function pressureAtm(text) {
  const [value] = numbersIn(text, { thousands: true });
  if (value === undefined) return null;
  const unit = String(text).toLowerCase();
  if (/kpa/.test(unit)) return value / 101.325;
  if (/hpa|mbar|\bmb\b/.test(unit)) return value / 1013.25;
  if (/\bbar\b/.test(unit)) return value * 0.986923;
  if (/psi/.test(unit)) return value / 14.696;
  if (/mm\s*hg|torr/.test(unit)) return value / 760;
  if (/\bpa\b/.test(unit)) return value / 101325;
  return value;
}

function hoursOf(text) {
  const [value] = numbersIn(text);
  if (value === undefined) return null;
  if (/\b(days?|hari)\b/i.test(text)) return value * 24;
  if (/\bmin/i.test(text)) return value / 60;
  return value;
}

// Tilt as 0–90°: 177° (Venus, spinning backwards) counts as 3°.
function degreesOf(text) {
  const [value] = numbersIn(text);
  if (value === undefined) return null;
  const tilt = Math.abs(value) % 180;
  return tilt > 90 ? 180 - tilt : tilt;
}

// The open map's conditions: the ecosystem's values, else the world's, and where each came from.
function mapConditions() {
  const values = {};
  const from = {};
  worldSheet().properties.forEach((property) => {
    if (!property.value.trim()) return;
    values[property.key] = property.value.trim();
    from[property.key] = "world";
  });
  habitatSheet().properties.forEach((property) => {
    if (!property.value.trim()) return;
    values[property.key] = property.value.trim();
    from[property.key] = "ecosystem";
  });
  return { values, from };
}

// [{ id, text, scope }]; id includes the value, so an ignored hint returns when the value changes.
function worldHints() {
  const world = worldSheet();
  const habitat = habitatSheet();
  const filled = (sheet) => sheet.description.trim() || sheet.properties.some((property) => property.value.trim());
  if (!filled(world) && !filled(habitat)) return [{ id: "worldEmpty", text: t("hintWorldEmpty"), scope: "world" }];
  const { values, from } = mapConditions();
  const hints = [];
  const hint = (type, key, extra = {}) =>
    hints.push({ id: `${type}:${values[key] || ""}`, text: t(type, { value: values[key], ...extra }), scope: extra.scope || from[key] || "world" });

  const oxygen = oxygenPercent(values.oxygen);
  if (oxygen !== null && oxygen < 16) hint("hintOxygenLow", "oxygen");
  if (oxygen !== null && oxygen > 25) hint("hintOxygenHigh", "oxygen");

  const carbonDioxide = carbonDioxidePpm(values.carbonDioxide);
  if (carbonDioxide !== null && carbonDioxide >= 40000) hint("hintCarbonDioxide", "carbonDioxide");

  const pressure = pressureAtm(values.pressure);
  if (pressure !== null && pressure < 0.062) hint("hintPressureLow", "pressure");

  const gravity = gravityG(values.gravity);
  if (gravity !== null && gravity > 1.5) hint("hintGravityHigh", "gravity");
  if (gravity !== null && gravity > 0 && gravity <= 0.4) hint("hintGravityLow", "gravity");

  const day = hoursOf(values.dayLength);
  if (day !== null && day > 72) hint("hintDayLong", "dayLength");

  const tilt = degreesOf(values.axialTilt);
  if (tilt !== null && tilt < 5) hint("hintTiltLow", "axialTilt");
  if (tilt !== null && tilt > 54) hint("hintTiltHigh", "axialTilt");

  const temperatures = temperaturesC(values.temperature);
  if (temperatures.length) {
    const average = temperatures.reduce((sum, value) => sum + value, 0) / temperatures.length;
    if (average > 50) hint("hintHot", "temperature");
    if (Math.max(...temperatures) < 0) hint("hintFrozen", "temperature");
  }

  const [dissolved] = /%/.test(values.dissolvedOxygen || "") ? [] : numbersIn(values.dissolvedOxygen);
  const animals = state.organisms.filter((organism) => !["producer", "decomposer"].includes(organism.role));
  if (dissolved !== undefined && dissolved < 2 && animals.length) hint("hintHypoxic", "dissolvedOxygen");

  const kind = lightKind(values.light);
  if (kind && !OTHER_ENERGY.test(values.energySource || "")) {
    const producers = state.organisms.filter((organism) => organism.role === "producer" && !OTHER_ENERGY.test(`${organism.name} ${organism.notes}`));
    const names = producers.map((organism) => organism.name).join(", ");
    if (producers.length) hint("hintLight", "light", { names, reason: t(`lightReason_${kind}`) });
  }

  if (typeof Atlas !== "undefined" && activeMap()) hints.push(...biomeHints(habitat, Atlas.biomeFor(activeMap().id)));

  PLANET_WIDE.forEach((key) => {
    const own = habitat.properties.find((property) => property.key === key);
    const shared = world.properties.find((property) => property.key === key);
    if (own && shared && own.value.trim() && shared.value.trim() && own.value.trim() !== shared.value.trim()) {
      hints.push({ id: `hintPlanetWide:${key}:${own.value.trim()}`, text: t("hintPlanetWide", { name: propertyName(own) }), scope: "ecosystem" });
    }
  });
  return hints;
}

// Hints not ignored, for Worldbuilding checks.
function visibleWorldHints() {
  if (!activeProject() || !activeMap()) return [];
  const ignored = { world: worldSheet().ignoredHints, ecosystem: habitatSheet().ignoredHints };
  return worldHints().filter((hint) => !ignored[hint.scope].includes(hint.id));
}

// ---------- Maps ----------

mapTabs.addEventListener("click", (event) => {
  if (event.target.closest("#new-map")) {
    const project = activeProject();
    if (!project) return;
    const suggested = uniqueName(t("newMapName", { count: mapsOf(project.id).length + 1 }), mapsOf(project.id));
    askName({ title: t("newMap"), label: t("mapName"), value: suggested, button: t("create") }, (name) => addMap(name));
    return;
  }
  if (event.target.closest("[data-atlas-tab]")) {
    Atlas.open();
    return;
  }
  const tab = event.target.closest("[data-map-id]");
  if (!tab) return;
  if (Atlas.isOpen()) {
    Atlas.close();
    openMap(tab.dataset.mapId);
  } else if (tab.dataset.mapId !== activeMapId) openMap(tab.dataset.mapId);
});

// Double-click a tab to rename that map.
mapTabs.addEventListener("dblclick", (event) => {
  const tab = event.target.closest("[data-map-id]");
  const map = tab && records.get(tab.dataset.mapId);
  if (map) renameMap(map);
});

document.querySelector("#duplicate-map").addEventListener("click", () => {
  const map = activeMap();
  if (!map) return;
  save();
  addMap(t("copyName", { name: map.name }), cloneMapData(map.data));
});

document.querySelector("#delete-map").addEventListener("click", () => {
  const map = activeMap();
  const project = activeProject();
  if (!map || !project) return;
  flushSave();
  trashRecord(map);
  markChanged(project);
  activeMapId = null;
  openProject(project.id);
});

document.querySelector("#import-map").addEventListener("change", async (event) => {
  const parsed = await readImportFile(event.target);
  if (!parsed || !activeProject()) return;
  for (const map of parsed.maps) {
    const data = await internalizeImages(map.data, map.legacy);
    addMap(map.name, data);
  }
});

function addMap(name, data = {}) {
  const project = activeProject();
  if (!project) return null;
  flushSave();
  const count = mapsOf(project.id).length + 1;
  const map = storeRecord(newRecord("map", { projectId: project.id, name: name || t("newMapName", { count }), data: normalizeMapData(data) }));
  markChanged(project);
  openMap(map.id);
  return map;
}

function openMap(mapId) {
  if (saveTimer) flushSave();
  const map = records.get(mapId);
  if (!map || map.deleted || map.trashedAt) return;
  activeMapId = map.id;
  activeProjectId = map.projectId;
  const lastMaps = readJsonKey(LAST_MAPS_KEY);
  lastMaps[map.projectId] = map.id;
  safeSet(LAST_MAPS_KEY, JSON.stringify(lastMaps));
  map.data = normalizeMapData(map.data);
  state = { organisms: map.data.organisms, links: map.data.links, trash: map.data.trash };
  view = isValidView(map.data.view) ? { ...map.data.view } : { ...DEFAULT_VIEW };
  selectedId = null;
  popupOpen = false;
  // Undo history belongs to one map; never undo into another map or project.
  undoStack = [];
  contentChanged = false;
  render();
  // A map saved while panned far away would look empty: bring its organisms into view.
  if (state.organisms.length && !anyOrganismOnScreen()) fitToContent();
}

function cloneMapData(data) {
  // Images are shared by id; copies of a map point at the same stored image.
  // A copy starts with an empty trash: the originals stay in the original map's trash.
  return { ...JSON.parse(JSON.stringify(normalizeMapData(data))), trash: [] };
}

function exportMap(map) {
  const data = normalizeMapData(map.data);
  return {
    name: map.name,
    organisms: data.organisms.map(({ imageId, ...organism }) => ({ ...organism, image: imageSrc(imageId) })),
    links: data.links,
    view: data.view,
    habitat: data.habitat,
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
    return { name: text(json.name) || fallbackName || t("untitledProject"), maps, world: json.world, atlas: json.atlas };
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
const syncLoginForm = document.querySelector("#sync-login-form");
const syncMessage = document.querySelector("#sync-message");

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
  if (!project || project.deleted || project.trashedAt) {
    ensureAnyProject();
    openProject(readActiveProjectId());
  } else if (!map || map.deleted || map.trashedAt) {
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
  syncLoginForm.hidden = !sync.configured || signedIn;
  document.querySelector("#sync-account").hidden = !signedIn;
  document.querySelector("#sync-signed-in").textContent = t("signedInAs", { email: sync.email });
  document.querySelector("#sync-last").textContent = sync.lastSyncedAt
    ? t("lastSynced", { time: I18N.formatDate(sync.lastSyncedAt) })
    : t("notSyncedYet");
  const note = document.querySelector("#sync-signed-out-note");
  const signedOut = sync.signedOutNote && sync.signedOutNote.at;
  note.hidden = !signedOut || signedIn;
  note.textContent = signedOut
    ? t("syncSignedOutUnexpected", { time: I18N.formatDate(sync.signedOutNote.at), reason: signOutReason(sync.signedOutNote.code) })
    : "";
  document.querySelector("#sync-error-detail").textContent =
    sync.status === "error" && sync.error ? t("syncErrorDetail", { message: sync.error }) : "";
}

// Plain-language reason for an automatic sign-out, from the server's error code.
function signOutReason(code) {
  if (code === "refresh_token_already_used") return t("reasonTokenReused");
  if (code === "refresh_token_not_found" || code === "session_not_found") return t("reasonSessionGone");
  if (code === "session_expired") return t("reasonSessionExpired");
  return code ? t("reasonOther", { code }) : t("reasonUnknown");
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

syncLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  syncMessage.textContent = "";
  setBusy(syncLoginForm, true);
  try {
    await CloudSync.signIn(document.querySelector("#sync-email").value.trim(), document.querySelector("#sync-password").value);
    syncLoginForm.reset();
    renderSync(CloudSync.getState());
  } catch (error) {
    syncMessage.textContent = t("authError", { message: error.message || String(error) });
  } finally {
    setBusy(syncLoginForm, false);
  }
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
// The browser's own drag and drop (of a selection or an image) never runs on the board: moving
// and panning are done above, and a native drag showed ghost copies and a "not allowed" cursor.
viewport.addEventListener("dragstart", (event) => {
  const element = event.target.nodeType === Node.ELEMENT_NODE ? event.target : event.target.parentElement;
  if (!element || !element.closest(".float-panel")) event.preventDefault();
});
// Older browsers without overflow: clip can still scroll the canvas box (for example to show a
// focused field); the map is moved with the view instead, so undo any such scroll.
viewport.addEventListener("scroll", () => {
  if (viewport.scrollLeft || viewport.scrollTop) viewport.scrollTo(0, 0);
});
viewport.addEventListener(
  "wheel",
  (event) => {
    // Scrolling inside a window on the canvas scrolls that window, not the map.
    if (event.target.closest(".float-panel, .legend")) return;
    event.preventDefault();
    const factor = event.deltaY > 0 ? 0.9 : 1.1;
    zoomAt(view.scale * factor, event.clientX, event.clientY);
  },
  { passive: false },
);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
    if (viewsMenu.open) viewsMenu.open = false;
    else if (popupOpen) {
      popupOpen = false;
      renderDetail();
    }
  }
  // Leave Ctrl+Z to text fields so typing can be undone there.
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.target.closest("input, textarea")) {
    event.preventDefault();
    undo();
  }
});

window.addEventListener("resize", applyView);

// Keep the legend clear of the zoom bar, whose width depends on the language. When the canvas is
// too narrow for both side by side, the legend moves up above the zoom bar.
const LEGEND_MIN_WIDTH = 360;
const zoomBar = document.querySelector(".zoom-controls");
function placeLegend() {
  const wrap = zoomBar.parentElement;
  const reserve = zoomBar.offsetWidth + 60;
  wrap.style.setProperty("--zoom-reserve", `${reserve}px`);
  wrap.style.setProperty("--zoom-height", `${zoomBar.offsetHeight}px`);
  wrap.classList.toggle("legend-raised", wrap.clientWidth - reserve < LEGEND_MIN_WIDTH);
}
if ("ResizeObserver" in window) {
  const observer = new ResizeObserver(placeLegend);
  observer.observe(zoomBar);
  observer.observe(zoomBar.parentElement);
}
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

function nodeHeight(organism) {
  return imageSrc(organism.imageId) ? 230 : NODE_BASE_HEIGHT;
}

function normalizeOrganism(organism, index = 0, legacy = false) {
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
}

function normalizeLink(link) {
  return { id: link.id || createId(), source: link.source, target: link.target, type: link.type || "eats" };
}

function normalizeMapData(data, { legacy = false } = {}) {
  const source = data || {};
  const organisms = (Array.isArray(source.organisms) ? source.organisms : []).map((organism, index) => normalizeOrganism(organism, index, legacy));
  const links = (Array.isArray(source.links) ? source.links : [])
    .filter((link) => organisms.some((item) => item.id === link.source) && organisms.some((item) => item.id === link.target))
    .map(normalizeLink);
  // Trashed organisms of this map. An organism that is also on the map (for example after an
  // undo) is not in the trash.
  const onMap = new Set(organisms.map((organism) => organism.id));
  const trash = (Array.isArray(source.trash) ? source.trash : [])
    .filter((entry) => entry && entry.organism && entry.organism.id && !onMap.has(entry.organism.id) && Number(entry.trashedAt) > 0)
    .map((entry) => ({
      organism: normalizeOrganism(entry.organism),
      links: (Array.isArray(entry.links) ? entry.links : []).filter((link) => link && link.source && link.target).map(normalizeLink),
      trashedAt: Number(entry.trashedAt),
    }));
  return {
    organisms,
    links,
    trash,
    view: isValidView(source.view) ? { ...source.view } : { ...DEFAULT_VIEW },
    habitat: normalizeSheet(source.habitat),
  };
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
    const template = Templates.build(Templates.DEFAULT_ID, I18N.getLanguage(), createId);
    const project = storeRecord(newRecord("project", { name: template.name, data: { world: normalizeSheet(template.world) }, pristine: true }));
    template.maps.forEach((map, index) => {
      storeRecord(
        newRecord("map", { projectId: project.id, name: map.name, createdAt: project.createdAt + index, data: normalizeMapData(map.data), pristine: true }),
      );
    });
  }
  safeSet(LEGACY_MIGRATED_KEY, "1");
}

// Images no longer used by any map are removed a day later (never sooner, so that an undo or a
// map still arriving from another device can find them).
function cleanUpUnusedImages() {
  const used = new Set();
  records.forEach((record) => {
    if (record.kind !== "map" || record.deleted) return;
    const data = normalizeMapData(record.data);
    // Organisms in the trash keep their image until they are deleted for good.
    [...data.organisms, ...data.trash.map((entry) => entry.organism)].forEach((organism) => organism.imageId && used.add(organism.imageId));
  });
  // The world map's pictures and uploaded map icons belong to the project.
  records.forEach((record) => {
    if (record.kind === "project" && !record.deleted) Atlas.usedImages(record.data).forEach((id) => used.add(id));
  });
  const cutoff = Date.now() - IMAGE_CLEANUP_AGE_MS;
  records.forEach((record) => {
    if (record.kind === "image" && !record.deleted && !used.has(record.id) && record.createdAt < cutoff) deleteRecord(record);
  });
}

async function init() {
  I18N.applyDocument();
  restorePanels();
  restoreViews();
  setUpSections();
  renderSync(CloudSync.getState());
  render();
  // Older tabs of this app save and step back before this one reads the data.
  await TabGuard.claim({
    release: async () => {
      await flushSave();
      await CloudSync.pause();
    },
    yielded: () => {
      const dialog = document.querySelector("#tab-dialog");
      document.querySelectorAll("dialog[open]").forEach((open) => open !== dialog && closeDialog(open));
      openDialog(dialog);
    },
  });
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
  purgeOldTrash();
  ensureAnyProject();
  cleanUpUnusedImages();
  await flushSave();
  openProject(readActiveProjectId());
  CloudSync.init(syncHooks);
}

init();
