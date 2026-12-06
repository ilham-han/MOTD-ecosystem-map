const CANVAS_WIDTH = 3200;
const CANVAS_HEIGHT = 2200;
const NODE_WIDTH = 184;
const NODE_BASE_HEIGHT = 116;

const ROLE_KEYS = ["producer", "herbivore", "predator", "parasite", "decomposer", "apex"];
const { t } = I18N;

// Starter world. Names and notes are taken from the active language when the world is loaded.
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

let state = normalizeState(JSON.parse(localStorage.getItem("motd-ecosystem-map")) || buildSeed());
let selectedId = state.organisms[0]?.id || null;
let labelsVisible = true;
let view = JSON.parse(localStorage.getItem("motd-ecosystem-view")) || { scale: 0.72, x: 60, y: 60 };
let undoStack = [];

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

function save() {
  localStorage.setItem("motd-ecosystem-map", JSON.stringify(state));
  localStorage.setItem("motd-ecosystem-view", JSON.stringify(view));
}

function pushUndo() {
  undoStack.push(JSON.stringify(state));
  if (undoStack.length > 80) undoStack.shift();
}

function undo() {
  const previous = undoStack.pop();
  if (!previous) return;
  state = normalizeState(JSON.parse(previous));
  selectedId = state.organisms.some((organism) => organism.id === selectedId) ? selectedId : state.organisms[0]?.id || null;
  render();
}

function render() {
  renderNodes();
  renderLines();
  renderSelects();
  renderDetail();
  renderChecks();
  applyView();
  renderToggleLabels();
  document.querySelector("#map-summary").textContent = state.organisms.length
    ? t("mapSummary", { organisms: I18N.formatNumber(state.organisms.length), links: I18N.formatNumber(state.links.length) })
    : t("mapIntro");
  save();
}

function renderNodes() {
  canvas.innerHTML = "";
  state.organisms.forEach((organism) => {
    const node = document.createElement("article");
    node.className = `node ${organism.role}${organism.id === selectedId ? " selected" : ""}`;
    node.style.left = `${organism.x}px`;
    node.style.top = `${organism.y}px`;
    node.dataset.id = organism.id;
    node.innerHTML = `
      ${organism.image ? `<img class="node-image" src="${organism.image}" alt="">` : ""}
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
  const options = state.organisms.map((organism) => `<option value="${organism.id}">${escapeHtml(organism.name)}</option>`).join("");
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
  if (organism.image) {
    const preview = document.createElement("img");
    preview.className = "image-preview";
    preview.src = organism.image;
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

organismForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  pushUndo();
  const image = await readImageInput(document.querySelector("#organism-image"));
  const center = screenToWorld(viewport.getBoundingClientRect().left + viewport.clientWidth / 2, viewport.getBoundingClientRect().top + viewport.clientHeight / 2);
  const organism = {
    id: createId(),
    name: document.querySelector("#organism-name").value.trim(),
    role: document.querySelector("#organism-role").value,
    notes: document.querySelector("#organism-notes").value.trim(),
    x: clamp(center.x - NODE_WIDTH / 2 + Math.random() * 80 - 40, 0, CANVAS_WIDTH - NODE_WIDTH),
    y: clamp(center.y - NODE_BASE_HEIGHT / 2 + Math.random() * 80 - 40, 0, CANVAS_HEIGHT - NODE_BASE_HEIGHT),
    image,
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
  pushUndo();
  const image = await readImageInput(document.querySelector("#detail-image"));
  organism.name = document.querySelector("#detail-name").value.trim();
  organism.role = document.querySelector("#detail-role").value;
  organism.notes = document.querySelector("#detail-notes").value.trim();
  if (image) organism.image = image;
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
  if (!organism || !organism.image) return;
  pushUndo();
  organism.image = "";
  document.querySelector("#detail-image").value = "";
  render();
});

document.querySelector("#seed-world").addEventListener("click", () => {
  pushUndo();
  state = buildSeed();
  selectedId = state.organisms[0].id;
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
});

document.querySelector("#zoom-in").addEventListener("click", () => zoomAt(view.scale * 1.15));
document.querySelector("#zoom-out").addEventListener("click", () => zoomAt(view.scale / 1.15));
document.querySelector("#zoom-reset").addEventListener("click", () => {
  view = { scale: 0.72, x: 60, y: 60 };
  applyView();
  save();
});

document.querySelector("#export-world").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "motd-ecosystem-map.json";
  link.click();
  URL.revokeObjectURL(link.href);
});

document.querySelector("#import-world").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  let imported;
  try {
    imported = JSON.parse(await file.text());
  } catch (error) {
    imported = null;
  }
  if (!imported || !Array.isArray(imported.organisms) || !Array.isArray(imported.links)) {
    window.alert(t("importError"));
    return;
  }
  pushUndo();
  state = normalizeState(imported);
  selectedId = state.organisms[0]?.id || null;
  render();
});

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
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    undo();
  }
});

window.addEventListener("resize", applyView);

async function readImageInput(input) {
  const file = input.files?.[0];
  if (!file) return "";
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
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
      image: "",
    };
  });
  const links = SEED_LINKS.map((link) => ({ id: createId(), source: ids[link.source], target: ids[link.target], type: link.type }));
  return { organisms, links };
}

function nodeHeight(organism) {
  return organism.image ? 230 : NODE_BASE_HEIGHT;
}

function normalizeState(nextState) {
  const normalized = {
    organisms: Array.isArray(nextState.organisms) ? nextState.organisms : [],
    links: Array.isArray(nextState.links) ? nextState.links : [],
  };
  normalized.organisms = normalized.organisms.map((organism, index) => {
    const percentLike = organism.x <= 100 && organism.y <= 100;
    return {
      id: organism.id || createId(),
      name: organism.name || t("unnamed"),
      role: ROLE_KEYS.includes(organism.role) ? organism.role : "producer",
      notes: organism.notes || "",
      image: organism.image || "",
      x: percentLike ? (organism.x / 100) * CANVAS_WIDTH : clamp(Number(organism.x) || 220 + index * 80, 0, CANVAS_WIDTH - NODE_WIDTH),
      y: percentLike ? (organism.y / 100) * CANVAS_HEIGHT : clamp(Number(organism.y) || 220 + index * 80, 0, CANVAS_HEIGHT - NODE_BASE_HEIGHT),
    };
  });
  normalized.links = normalized.links
    .filter((link) => normalized.organisms.some((item) => item.id === link.source) && normalized.organisms.some((item) => item.id === link.target))
    .map((link) => ({
      id: link.id || createId(),
      source: link.source,
      target: link.target,
      type: link.type || "eats",
    }));
  return normalized;
}

I18N.applyDocument();
render();
