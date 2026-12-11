/*
 * MOTD Ecosystem Map — world map and region maps (the "atlas")
 *
 * A project can have one world map and any number of region maps cut from it or from other
 * regions. Each is a sheet: a grid of biome cells painted by hand, made by a generator (Pangea,
 * Continents, Archipelago, Island) or read from the colours of an uploaded image, with text labels
 * and pins that open ecosystem maps.
 *   World map  ->  region  ->  smaller region …  ->  ecosystem map
 * Placing a pin fills in the ecosystem's habitat type from the biome under it; biomeFor() gives
 * the app the biome of a pinned ecosystem for its hints.
 *
 * Stored in the project record (project.data.atlas), so it syncs like the World section:
 *   { world: sheet, regions: [sheet], biomeNames: { biomeKey: name } }
 *   sheet = { id, name, w, h, cells, labels: [{ id, x, y, text, size }], pins: [{ id, x, y, mapId }],
 *             rivers: [{ id, points: [[x, y]…], width }], imageId, paintOpacity, parentId?, bounds?, hints?,
 *             symbols: [{ id, x, y, kind, size, rotate, flip }], style?, decor? }
 *   (x, y in cells; a region is cut from its parent sheet, the world or another region, and bounds
 *   is its part of the parent, in the parent's cells.)
 * cells is run-length text: "code*count.code*count…", code = index in BIOMES.
 * A river runs from its source (first point) to its mouth (last point) and widens on the way;
 * width is in cells at the mouth.
 * style (regions only): "parchment" (default), "clean" or "watercolor" draw the region as an
 * illustrated map; "flat" as plain colours like the world. decor: false hides its compass rose and frame.
 * biomeNames holds the project's own names for biomes ("Fungal marsh" for Wetland).
 * hints: "off" turns biome hints off on a sheet and in the regions inside it, for places that
 * follow other rules than Earth's; "on" turns them back on in a region inside one that has them
 * off. Without it a region follows its parent. (Files from before may have hintsOff: true.)
 */
const Atlas = (() => {
  // Index = stored code: never reorder, only append.
  const BIOMES = [
    { key: "ocean", color: [104, 140, 152] },
    { key: "lake", color: [120, 176, 205] },
    { key: "ice", color: [218, 236, 244] },
    { key: "tundra", color: [176, 188, 168] },
    { key: "taiga", color: [62, 112, 82] },
    { key: "temperateForest", color: [76, 150, 72] },
    { key: "temperateRainforest", color: [58, 128, 64] },
    { key: "tropicalRainforest", color: [126, 200, 62] },
    { key: "wetland", color: [26, 132, 56] },
    { key: "grassland", color: [204, 216, 150] },
    { key: "savanna", color: [214, 196, 106] },
    { key: "semiArid", color: [232, 172, 54] },
    { key: "desert", color: [238, 216, 160] },
    { key: "mountain", color: [140, 128, 114] },
    { key: "mangrove", color: [40, 150, 130] },
    { key: "snow", color: [251, 251, 252] }, // permanent snowfields: the nival zone above the snow line
  ];
  const CODE = Object.fromEntries(BIOMES.map((biome, index) => [biome.key, index]));
  const OCEAN = CODE.ocean;
  const LAKE = CODE.lake;
  const MOUNTAIN = CODE.mountain;
  const SNOW = CODE.snow;
  const isWater = (code) => code === OCEAN || code === LAKE;
  const DEEP = [92, 124, 138];
  const SHALLOW = [134, 172, 178];
  const PX = 6; // canvas pixels per cell
  const WORLD_W = 256;
  const WORLD_H = 144;
  const REGION_MAX_W = 240;
  const REGION_MAX_H = 160;
  const MAX_UNDO = 30;
  const MAP_IMAGE_SIDE = 2048;
  const TEMPLATES = ["pangea", "continents", "archipelago", "island", "ocean"];
  const MAX_RIVERS = 200;
  const MAX_RIVER_POINTS = 800;
  const RIVER_COLOR = "rgb(84, 140, 178)";

  const viewEl = document.querySelector("#atlas-view");
  const viewport = document.querySelector("#atlas-viewport");
  const stage = document.querySelector("#atlas-stage");
  const canvasEl = document.querySelector("#atlas-canvas");
  const imageEl = document.querySelector("#atlas-image");
  const overlay = document.querySelector("#atlas-overlay");
  const toolbar = document.querySelector("#atlas-toolbar");
  const legendEl = document.querySelector("#atlas-legend");
  const helpEl = document.querySelector("#atlas-help");
  const pinDialog = document.querySelector("#atlas-pin-dialog");
  const ctx = canvasEl.getContext("2d");

  let open = false;
  let sheetId = "world";
  let tool = "move";
  let brushCode = CODE.grassland;
  let brushSize = 3;
  let keepWater = false; // painting, natural shapes and mountain ranges leave seas and lakes alone
  let snowyPeaks = false;
  let riverMode = "auto"; // auto: click a source, the river finds the sea; draw: drag it by hand
  let riverWidth = 3; // 1–5
  let symbolKind = "volcano";
  let symbolSize = 5; // cells
  let symbolRotate = 0; // degrees
  let symbolFlip = false; // mirrored left to right
  let selectedSymbol = null; // id of the symbol the panel edits (Symbol tool)
  let template = "continents";
  let gesture = null;
  let pendingPin = null;
  let lastLabelClick = { id: "", at: 0 };
  const views = new Map(); // sheet id -> { scale, x, y }, not saved
  const undoStacks = new Map(); // sheet id -> [snapshot]
  const redoStacks = new Map(); // sheet id -> [snapshot], emptied by a new edit
  const decoded = new Map(); // sheet id -> { source, cells }
  let drawn = ""; // what the canvas shows: sheet id + cells text + language
  // The map takes the room: the left menu is hidden while the atlas is open (unless shown again),
  // and the tools sit in a panel on the right that can be hidden too. Remembered on this device.
  const LAYOUT_KEY = "motd-atlas-layout";
  const shell = document.querySelector(".app-shell");
  let layout = { menu: false, panel: true, legend: true };
  let focus = false; // full-screen editor: only the map and its tools
  try {
    layout = { ...layout, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") };
  } catch (error) {
    // keep the defaults
  }
  let shellHadHiddenMenu = false;

  // ---------- Data ----------

  function encode(cells) {
    const runs = [];
    let code = cells[0];
    let count = 0;
    for (let index = 0; index < cells.length; index += 1) {
      if (cells[index] === code) {
        count += 1;
      } else {
        runs.push(`${code}*${count}`);
        code = cells[index];
        count = 1;
      }
    }
    runs.push(`${code}*${count}`);
    return runs.join(".");
  }

  function decode(text, size) {
    const cells = new Uint8Array(size);
    let at = 0;
    String(text || "")
      .split(".")
      .forEach((run) => {
        const [code, count] = run.split("*").map(Number);
        if (!Number.isInteger(code) || !Number.isInteger(count) || code < 0 || code >= BIOMES.length) return;
        cells.fill(code, at, Math.min(size, at + count));
        at += count;
      });
    return cells;
  }

  function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  }

  function normalizeSheet(sheet, fallback) {
    const source = sheet && typeof sheet === "object" ? sheet : {};
    const w = Math.round(clampNumber(source.w, 8, 400, fallback.w));
    const h = Math.round(clampNumber(source.h, 6, 300, fallback.h));
    const text = (value) => (typeof value === "string" ? value : "");
    const result = {
      id: text(source.id) || fallback.id,
      name: text(source.name),
      w,
      h,
      cells: text(source.cells) || `${OCEAN}*${w * h}`,
      labels: (Array.isArray(source.labels) ? source.labels : [])
        .filter((label) => label && text(label.text).trim())
        .map((label) => ({
          id: text(label.id) || createId(),
          x: clampNumber(label.x, 0, w, w / 2),
          y: clampNumber(label.y, 0, h, h / 2),
          text: text(label.text).trim().slice(0, 80),
          size: clampNumber(label.size, 2, 30, 6),
        })),
      pins: (Array.isArray(source.pins) ? source.pins : [])
        .filter((pin) => pin && (text(pin.mapId) || Number.isInteger(pin.mapIndex)))
        .map((pin) => ({
          id: text(pin.id) || createId(),
          x: clampNumber(pin.x, 0, w, w / 2),
          y: clampNumber(pin.y, 0, h, h / 2),
          ...(Number.isInteger(pin.mapIndex) ? { mapIndex: pin.mapIndex } : { mapId: text(pin.mapId) }),
        })),
      rivers: normalizeRivers(source.rivers, w, h),
      symbols: (Array.isArray(source.symbols) ? source.symbols : [])
        .filter((symbol) => symbol && (SYMBOL_KINDS.includes(symbol.kind) || /^custom:[\w-]{1,64}$/.test(symbol.kind)))
        .slice(0, 2000)
        .map((symbol) => ({
          id: text(symbol.id) || createId(),
          x: round2(clampNumber(symbol.x, 0, w, w / 2)),
          y: round2(clampNumber(symbol.y, 0, h, h / 2)),
          kind: symbol.kind,
          size: round2(clampNumber(symbol.size, 1, 30, 5)),
          rotate: ((Math.round(clampNumber(symbol.rotate, -720, 720, 0)) % 360) + 360) % 360,
          flip: symbol.flip === true,
        })),
      imageId: text(source.imageId),
      paintOpacity: clampNumber(source.paintOpacity, 0, 1, 1),
    };
    if (typeof source.image === "string") result.image = source.image; // exported files only
    if (source.bounds && typeof source.bounds === "object") {
      result.bounds = {
        x: clampNumber(source.bounds.x, 0, 400, 0),
        y: clampNumber(source.bounds.y, 0, 300, 0),
        w: clampNumber(source.bounds.w, 1, 400, 1),
        h: clampNumber(source.bounds.h, 1, 300, 1),
      };
    }
    if (typeof source.parentId === "string" && source.parentId) result.parentId = source.parentId;
    if (STYLES.includes(source.style)) result.style = source.style;
    if (source.decor === false) result.decor = false;
    if (source.hints === "off" || source.hints === "on") result.hints = source.hints;
    else if (source.hintsOff === true) result.hints = "off";
    return result;
  }

  const round2 = (value) => Math.round(value * 100) / 100;

  function normalizeRivers(rivers, w, h) {
    return (Array.isArray(rivers) ? rivers : [])
      .filter((river) => river && Array.isArray(river.points))
      .map((river) => ({
        id: typeof river.id === "string" && river.id ? river.id : createId(),
        points: river.points
          .filter((point) => Array.isArray(point) && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])))
          .slice(0, MAX_RIVER_POINTS)
          .map(([x, y]) => [round2(clampNumber(x, 0, w, 0)), round2(clampNumber(y, 0, h, 0))]),
        width: round2(clampNumber(river.width, 0.1, 4, 0.6)),
      }))
      .filter((river) => river.points.length >= 2)
      .slice(0, MAX_RIVERS);
  }

  function normalizeAtlas(atlas) {
    const source = atlas && typeof atlas === "object" ? atlas : {};
    const world = normalizeSheet(source.world, { id: "world", w: WORLD_W, h: WORLD_H });
    world.id = "world";
    delete world.bounds;
    const seen = new Set(["world"]);
    const regions = (Array.isArray(source.regions) ? source.regions : [])
      .map((region) => normalizeSheet(region, { id: createId(), w: 120, h: 80 }))
      .filter((region) => !seen.has(region.id) && seen.add(region.id));
    // A region's parent is the world or another region; a missing parent or a loop means the world.
    const byId = new Map(regions.map((region) => [region.id, region]));
    regions.forEach((region) => {
      if (!byId.has(region.parentId)) region.parentId = "world";
      const visited = new Set([region.id]);
      let parent = region.parentId;
      while (parent !== "world") {
        if (visited.has(parent)) {
          region.parentId = "world";
          break;
        }
        visited.add(parent);
        parent = byId.get(parent).parentId || "world";
      }
    });
    const biomeNames = {};
    const names = source.biomeNames && typeof source.biomeNames === "object" ? source.biomeNames : {};
    BIOMES.forEach((biome) => {
      const name = typeof names[biome.key] === "string" ? names[biome.key].trim().slice(0, 40) : "";
      if (name) biomeNames[biome.key] = name;
    });
    const customSymbols = (Array.isArray(source.customSymbols) ? source.customSymbols : [])
      .filter((icon) => icon && typeof icon.id === "string" && /^[\w-]{1,64}$/.test(icon.id))
      .slice(0, MAX_CUSTOM_SYMBOLS)
      .map((icon) => ({
        id: icon.id,
        name: (typeof icon.name === "string" ? icon.name.trim() : "").slice(0, 40) || "Icon",
        imageId: typeof icon.imageId === "string" ? icon.imageId : "",
        ...(typeof icon.image === "string" && /^data:image\//.test(icon.image) ? { image: icon.image } : {}),
      }));
    return { world, regions, biomeNames, customSymbols };
  }

  // The biome's name in this project: its own name, else the translated one.
  function biomeName(key, atlas = atlasOf()) {
    return (atlas.biomeNames && atlas.biomeNames[key]) || t(`biome_${key}`);
  }

  function sheetById(id, atlas = atlasOf()) {
    return id === "world" ? atlas.world : atlas.regions.find((region) => region.id === id) || null;
  }

  function childrenOf(id, atlas = atlasOf()) {
    return atlas.regions.filter((region) => (region.parentId || "world") === id);
  }

  // The sheet and every region cut from it, at any depth.
  function descendantsOf(id, atlas = atlasOf()) {
    const found = [];
    const walk = (parent) =>
      childrenOf(parent, atlas).forEach((child) => {
        found.push(child);
        walk(child.id);
      });
    walk(id);
    return found;
  }

  function depthOf(current, atlas = atlasOf()) {
    let depth = 0;
    let parent = current.id === "world" ? null : current.parentId || "world";
    while (parent) {
      depth += 1;
      parent = parent === "world" ? null : (sheetById(parent, atlas) || {}).parentId || "world";
    }
    return depth;
  }

  // Biome hints here: the nearest setting decides, this sheet's own or that of a sheet it was cut
  // from, so a "normal" valley can have them on inside a region that has them off.
  // { on, by: the sheet whose setting decides (null: nobody turned them off) }
  function hintsHere(current, atlas = atlasOf()) {
    let at = current;
    while (at) {
      if (at.hints) return { on: at.hints === "on", by: at };
      at = at.id === "world" ? null : sheetById(at.parentId || "world", atlas);
    }
    return { on: true, by: null };
  }

  function parentOf(current, atlas = atlasOf()) {
    return current.id === "world" ? null : sheetById(current.parentId || "world", atlas);
  }

  // World › Region › Smaller region
  function pathOf(current, atlas = atlasOf()) {
    const names = [];
    let at = current;
    while (at && at.id !== "world") {
      names.unshift(at.name);
      at = sheetById(at.parentId || "world", atlas);
    }
    return [t("atlasWorld"), ...names];
  }

  function atlasOf(project = activeProject()) {
    if (!project) return normalizeAtlas(null);
    if (!project.data || typeof project.data !== "object") project.data = {};
    const before = project.data.atlas;
    if (!before || !before.world || !Array.isArray(before.regions) || !before.biomeNames) project.data.atlas = normalizeAtlas(before);
    const atlas = project.data.atlas;
    if (!Array.isArray(atlas.customSymbols)) atlas.customSymbols = []; // saved before uploaded icons
    // Saved by the first version of the switch: hintsOff: true is hints: "off".
    [atlas.world, ...atlas.regions].forEach((current) => {
      if (!Array.isArray(current.rivers)) current.rivers = []; // saved before rivers
      if (!Array.isArray(current.symbols)) current.symbols = []; // saved before symbols
      if (!("hintsOff" in current)) return;
      if (current.hintsOff === true && !current.hints) current.hints = "off";
      delete current.hintsOff;
    });
    return atlas;
  }

  function sheet() {
    const atlas = atlasOf();
    return sheetId === "world" ? atlas.world : atlas.regions.find((region) => region.id === sheetId) || atlas.world;
  }

  function cellsOf(current = sheet()) {
    const cached = decoded.get(current.id);
    if (cached && cached.source === current.cells && cached.cells.length === current.w * current.h) return cached.cells;
    const cells = decode(current.cells, current.w * current.h);
    decoded.set(current.id, { source: current.cells, cells });
    return cells;
  }

  // The cells were changed in place: store them as text.
  function storeCells(current, cells) {
    current.cells = encode(cells);
    decoded.set(current.id, { source: current.cells, cells });
  }

  function changed() {
    const project = activeProject();
    if (project) markChanged(project);
  }

  function snapshot(current = sheet()) {
    return JSON.stringify({ w: current.w, h: current.h, cells: current.cells, labels: current.labels, pins: current.pins, rivers: current.rivers, symbols: current.symbols, imageId: current.imageId, paintOpacity: current.paintOpacity });
  }

  function pushTo(stacks, current, state) {
    const stack = stacks.get(current.id) || [];
    stack.push(state);
    if (stack.length > MAX_UNDO) stack.shift();
    stacks.set(current.id, stack);
  }

  function pushUndo(current = sheet()) {
    pushTo(undoStacks, current, snapshot(current));
    redoStacks.delete(current.id);
  }

  function restore(current, state) {
    const before = `${current.w}x${current.h}`;
    Object.assign(current, JSON.parse(state));
    if (before !== `${current.w}x${current.h}`) views.delete(current.id);
    changed();
    renderAll(true);
  }

  // Ctrl+Z goes back one edit, Ctrl+Y (or Ctrl+Shift+Z) forward again.
  function undo() {
    const current = sheet();
    const previous = (undoStacks.get(current.id) || []).pop();
    if (!previous) return;
    pushTo(redoStacks, current, snapshot(current));
    restore(current, previous);
  }

  function redo() {
    const current = sheet();
    const next = (redoStacks.get(current.id) || []).pop();
    if (!next) return;
    pushTo(undoStacks, current, snapshot(current));
    restore(current, next);
  }

  // ---------- Drawing ----------

  // Distance in cells from each ocean cell to the nearest land (land 0, capped), for shallow water.
  function coastDistance(cells, w, h, cap = 6) {
    const dist = new Uint8Array(cells.length).fill(cap);
    const queue = [];
    for (let index = 0; index < cells.length; index += 1) {
      if (cells[index] !== OCEAN) {
        dist[index] = 0;
        queue.push(index);
      }
    }
    for (let head = 0; head < queue.length; head += 1) {
      const index = queue[head];
      const next = dist[index] + 1;
      if (next >= cap) continue;
      const x = index % w;
      const neighbours = [x > 0 ? index - 1 : -1, x < w - 1 ? index + 1 : -1, index - w, index + w];
      neighbours.forEach((other) => {
        if (other >= 0 && other < cells.length && dist[other] > next) {
          dist[other] = next;
          queue.push(other);
        }
      });
    }
    return dist;
  }

  // Each canvas pixel takes the biome with the most weight among the 4×4 nearest cells (a soft
  // Gaussian), so coasts and biome borders come out as smooth curves instead of squares.
  const SIGMA = 0.62;
  function taps(position, size) {
    const base = Math.floor(position);
    const indices = [];
    const weights = [];
    for (let k = -1; k <= 2; k += 1) {
      const d = base + k + 0.5 - (position + 0.5);
      indices.push(Math.min(size - 1, Math.max(0, base + k)));
      weights.push(Math.exp((-d * d) / (2 * SIGMA * SIGMA)));
    }
    return { indices, weights };
  }

  // Map styles. "flat": plain biome colours (the world map). The illustrated styles, for regions,
  // soften the colours onto paper, ink the coasts with ripple lines offshore and draw small
  // symbols for each biome (trees, mountains, dunes, reeds…), like a hand-drawn map.
  const STYLES = ["flat", "parchment", "clean", "watercolor"];
  const PAPER = { parchment: [234, 217, 178], clean: [250, 249, 244], watercolor: [247, 241, 228] };
  const PAPER_MIX = { parchment: 0.48, clean: 0.16, watercolor: 0.14 };
  // Sea colours (shallow, deep) of each illustrated style.
  const SEA = {
    parchment: [[168, 184, 166], [126, 150, 146]],
    clean: [[178, 214, 228], [112, 162, 194]],
    watercolor: [[150, 194, 212], [92, 142, 178]],
  };
  const INK = { parchment: [74, 56, 38], clean: [52, 64, 74], watercolor: [70, 58, 48] };
  const styleOf = (current) => (current.id === "world" ? "flat" : current.style || "parchment");

  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const rgb = (c, alpha = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha})`;

  // A biome's colour on the paper of a style.
  function styledColor(style, code) {
    const base = BIOMES[code].color;
    return style === "flat" ? base : mix(base, PAPER[style], PAPER_MIX[style]);
  }

  // A number in [0, 1) from integers, for paper grain and symbol placement.
  function hash3(a, b, c) {
    let value = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  }

  function hashText(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 16777619);
    return value >>> 0;
  }

  const paperNoise = noise(9157);

  function drawRect(current, cells, cellX0 = 0, cellY0 = 0, cellX1 = current.w, cellY1 = current.h) {
    const { w, h } = current;
    const style = styleOf(current);
    const fancy = style !== "flat";
    const dist = coastDistance(cells, w, h);
    const x0 = Math.max(0, Math.floor(cellX0) * PX);
    const y0 = Math.max(0, Math.floor(cellY0) * PX);
    const x1 = Math.min(w * PX, Math.ceil(cellX1) * PX);
    const y1 = Math.min(h * PX, Math.ceil(cellY1) * PX);
    if (x1 <= x0 || y1 <= y0) return;
    // Ink lines look at the neighbouring pixels, so the illustrated styles work one pixel wider.
    const margin = fancy ? 2 : 0;
    const ax0 = Math.max(0, x0 - margin);
    const ay0 = Math.max(0, y0 - margin);
    const ax1 = Math.min(w * PX, x1 + margin);
    const ay1 = Math.min(h * PX, y1 + margin);
    const W = ax1 - ax0;
    const H = ay1 - ay0;
    const codes = new Uint8Array(W * H);
    const shore = new Float32Array(W * H);
    const depths = new Float32Array(W * H);
    const columns = [];
    for (let px = ax0; px < ax1; px += 1) columns.push(taps((px + 0.5) / PX - 0.5, w));
    const totals = new Float32Array(BIOMES.length);
    let at = 0;
    for (let py = ay0; py < ay1; py += 1) {
      const row = taps((py + 0.5) / PX - 0.5, h);
      for (let column = 0; column < columns.length; column += 1) {
        const col = columns[column];
        totals.fill(0);
        let sum = 0;
        let depth = 0;
        for (let b = 0; b < 4; b += 1) {
          const rowStart = row.indices[b] * w;
          const wy = row.weights[b];
          for (let a = 0; a < 4; a += 1) {
            const weight = wy * col.weights[a];
            const index = rowStart + col.indices[a];
            totals[cells[index]] += weight;
            depth += dist[index] * weight;
            sum += weight;
          }
        }
        let best = 0;
        for (let code = 1; code < totals.length; code += 1) if (totals[code] > totals[best]) best = code;
        // Land wins over sea where land has nearly as much weight, so thin coasts do not vanish.
        const oceanShare = totals[OCEAN] / sum;
        if (best === OCEAN && oceanShare < 0.5) {
          let land = 1;
          for (let code = 2; code < totals.length; code += 1) if (totals[code] > totals[land]) land = code;
          best = land;
        }
        codes[at] = best;
        shore[at] = oceanShare;
        depths[at] = depth / sum;
        at += 1;
      }
    }
    const image = ctx.createImageData(W, H);
    const out = image.data;
    const palette = BIOMES.map((biome, code) => styledColor(style, code));
    const deep = fancy ? SEA[style][1] : DEEP;
    const shallow = fancy ? SEA[style][0] : SHALLOW;
    const ink = INK[style];
    const wet = (code) => code === OCEAN || code === LAKE;
    const edge = Math.min(w, h) * PX * 0.08;
    at = 0;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1, at += 1) {
        const best = codes[at];
        let r;
        let g;
        let bl;
        if (best === OCEAN) {
          const k = Math.min(1, Math.max(0, (depths[at] - 0.6) / 4.5));
          r = shallow[0] + (deep[0] - shallow[0]) * k;
          g = shallow[1] + (deep[1] - shallow[1]) * k;
          bl = shallow[2] + (deep[2] - shallow[2]) * k;
        } else {
          [r, g, bl] = palette[best];
          // A darker rim along the coast (the illustrated styles ink it instead).
          if (!fancy && shore[at] > 0.3) {
            r *= 0.74;
            g *= 0.74;
            bl *= 0.74;
          }
        }
        if (fancy) {
          const px = ax0 + x;
          const py = ay0 + y;
          // Paper: fine grain everywhere but "clean"; blotches for watercolour; darker edges on parchment.
          let light = 1;
          if (style !== "clean") light += (hash3(px, py, 7) - 0.5) * 0.05;
          if (style === "watercolor") light += (paperNoise(px / 60, py / 60, 3) - 0.5) * 0.32;
          if (style === "parchment") {
            light += (paperNoise(px / 120, py / 120, 2) - 0.5) * 0.1;
            const fromEdge = Math.min(px, py, w * PX - px, h * PX - py);
            if (fromEdge < edge) light -= 0.14 * (1 - fromEdge / edge) ** 2;
          }
          // Ink: the coast (water next to land), ripple lines offshore, pigment at biome borders.
          let inkAlpha = 0;
          const isWet = wet(best);
          let border = false;
          for (let dy = -1; dy <= 1 && inkAlpha < 1; dy += 1) {
            const yy = y + dy;
            if (yy < 0 || yy >= H) continue;
            for (let dx = -1; dx <= 1; dx += 1) {
              const xx = x + dx;
              if (xx < 0 || xx >= W) continue;
              const other = codes[yy * W + xx];
              if (wet(other) !== isWet) {
                inkAlpha = 1;
                break;
              }
              if (other !== best) border = true;
            }
          }
          if (!inkAlpha && best === OCEAN) {
            const d = depths[at];
            if (Math.abs(d - 1.15) < 0.09) inkAlpha = 0.6;
            else if (Math.abs(d - 2.3) < 0.08 && paperNoise(px / 9, py / 9, 1) > 0.42) inkAlpha = 0.4;
          }
          if (!inkAlpha && border && style === "watercolor") light -= 0.18;
          r *= light;
          g *= light;
          bl *= light;
          if (inkAlpha) {
            r += (ink[0] - r) * inkAlpha;
            g += (ink[1] - g) * inkAlpha;
            bl += (ink[2] - bl) * inkAlpha;
          }
        }
        const o = at * 4;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = bl;
        out[o + 3] = 255;
      }
    }
    ctx.putImageData(image, ax0, ay0, x0 - ax0, y0 - ay0, x1 - x0, y1 - y0);
    if (fancy) drawSymbols(current, cells, style, x0, y0, x1, y1);
  }

  // ----- Symbols of the illustrated styles -----

  const SYMBOL_STEP = 2.6; // cells between symbols
  // How likely a grid point gets a symbol, per biome.
  const SYMBOL_DENSITY = {
    ocean: 0.05,
    lake: 0.12,
    ice: 0.14,
    tundra: 0.3,
    taiga: 1,
    temperateForest: 1,
    temperateRainforest: 1,
    tropicalRainforest: 1,
    wetland: 0.65,
    grassland: 0.4,
    savanna: 0.5,
    semiArid: 0.4,
    desert: 0.35,
    mountain: 0.95,
    mangrove: 0.9,
    snow: 0.7,
  };

  // The symbols whose drawing can reach into the pixel box, back to front.
  function symbolsIn(current, cells, x0, y0, x1, y1) {
    const { w, h } = current;
    const seed = hashText(current.id) % 100000;
    const onRiver = riverCells(current);
    const nearWater = coastDistance(cells.map((code) => (isWater(code) ? 1 : OCEAN)), w, h, 3);
    const fromLand = coastDistance(cells, w, h, 5);
    const reach = 4; // cells a symbol may stick out
    const g0x = Math.max(0, Math.floor((x0 / PX - reach) / SYMBOL_STEP));
    const g1x = Math.ceil((x1 / PX + reach) / SYMBOL_STEP);
    const g0y = Math.max(0, Math.floor((y0 / PX - reach) / SYMBOL_STEP));
    const g1y = Math.ceil((y1 / PX + reach) / SYMBOL_STEP);
    const found = [];
    for (let gy = g0y; gy <= g1y; gy += 1) {
      for (let gx = g0x; gx <= g1x; gx += 1) {
        const cx = (gx + 0.15 + 0.7 * hash3(gx, gy, seed)) * SYMBOL_STEP;
        const cy = (gy + 0.15 + 0.7 * hash3(gx, gy, seed + 1)) * SYMBOL_STEP;
        if (cx >= w || cy >= h) continue;
        const index = Math.floor(cy) * w + Math.floor(cx);
        const code = cells[index];
        const key = BIOMES[code].key;
        if (hash3(gx, gy, seed + 2) > SYMBOL_DENSITY[key] || onRiver[index]) continue;
        if (code === OCEAN && fromLand[index] < 4) continue; // waves only in open sea
        if (!isWater(code) && nearWater[index] <= 1 && key !== "mangrove" && key !== "wetland") continue; // a clean coast
        found.push({ x: cx * PX, y: cy * PX, key, code, r: hash3(gx, gy, seed + 3) });
      }
    }
    return found.sort((a, b) => a.y - b.y);
  }

  function drawSymbols(current, cells, style, x0, y0, x1, y1) {
    const ink = rgb(INK[style]);
    const faint = rgb(INK[style], 0.55);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.2;
    const s = SYMBOL_STEP * PX * 0.62; // symbol size in pixels
    symbolsIn(current, cells, x0, y0, x1, y1).forEach((symbol) => {
      const fill = rgb(mix(styledColor(style, symbol.code), INK[style], 0.28));
      const light = rgb(styledColor(style, symbol.code));
      drawSymbol(symbol, s * (0.85 + symbol.r * 0.3), { ink, faint, fill, light });
    });
    ctx.restore();
  }

  function drawSymbol({ x, y, key, r }, s, colors) {
    const { ink, faint, fill, light } = colors;
    const stroke = (color = ink) => {
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    const shape = (color) => {
      ctx.fillStyle = color;
      ctx.fill();
      stroke();
    };
    const trunk = (top, bottom) => {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      stroke();
    };
    const tuft = (cx, cy, size, color = ink) => {
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.35, cy - size * 0.45);
      ctx.lineTo(cx - size * 0.1, cy);
      ctx.moveTo(cx, cy - size * 0.6);
      ctx.lineTo(cx, cy);
      ctx.moveTo(cx + size * 0.35, cy - size * 0.45);
      ctx.lineTo(cx + size * 0.1, cy);
      stroke(color);
    };
    if (key === "taiga" || key === "temperateRainforest") {
      // A conifer: two stacked triangles on a trunk.
      const tall = key === "taiga" ? 1 : 1.2;
      trunk(y - s * 0.2, y);
      ctx.beginPath();
      ctx.moveTo(x, y - s * 1.05 * tall);
      ctx.lineTo(x + s * 0.28, y - s * 0.55 * tall);
      ctx.lineTo(x + s * 0.16, y - s * 0.55 * tall);
      ctx.lineTo(x + s * 0.36, y - s * 0.2);
      ctx.lineTo(x - s * 0.36, y - s * 0.2);
      ctx.lineTo(x - s * 0.16, y - s * 0.55 * tall);
      ctx.lineTo(x - s * 0.28, y - s * 0.55 * tall);
      ctx.closePath();
      shape(fill);
    } else if (key === "temperateForest") {
      trunk(y - s * 0.35, y);
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.62, s * 0.34, s * 0.36, 0, 0, Math.PI * 2);
      shape(fill);
    } else if (key === "tropicalRainforest") {
      trunk(y - s * 0.4, y);
      ctx.beginPath();
      ctx.arc(x - s * 0.22, y - s * 0.6, s * 0.24, 0, Math.PI * 2);
      ctx.arc(x + s * 0.22, y - s * 0.6, s * 0.24, 0, Math.PI * 2);
      ctx.moveTo(x + s * 0.24, y - s * 0.85);
      ctx.arc(x, y - s * 0.85, s * 0.24, 0, Math.PI * 2);
      shape(fill);
    } else if (key === "mangrove") {
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.62, s * 0.36, s * 0.26, 0, 0, Math.PI * 2);
      shape(fill);
      // Stilt roots.
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.4);
      ctx.quadraticCurveTo(x - s * 0.3, y - s * 0.2, x - s * 0.34, y);
      ctx.moveTo(x, y - s * 0.4);
      ctx.lineTo(x, y);
      ctx.moveTo(x, y - s * 0.4);
      ctx.quadraticCurveTo(x + s * 0.3, y - s * 0.2, x + s * 0.34, y);
      stroke();
    } else if (key === "mountain" || key === "snow") {
      // A peak with its shaded side (white on snowfields).
      const m = s * 1.7;
      const peak = x + (r - 0.5) * m * 0.2;
      ctx.beginPath();
      ctx.moveTo(x - m * 0.5, y);
      ctx.lineTo(peak, y - m * 0.75);
      ctx.lineTo(x + m * 0.5, y);
      ctx.closePath();
      shape(light);
      ctx.beginPath();
      ctx.moveTo(peak, y - m * 0.75);
      ctx.lineTo(x + m * 0.5, y);
      ctx.lineTo(peak + m * 0.05, y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - m * 0.5, y);
      ctx.lineTo(peak, y - m * 0.75);
      ctx.lineTo(x + m * 0.5, y);
      stroke();
    } else if (key === "savanna") {
      tuft(x - s * 0.2, y, s * 0.5);
      if (r < 0.3) {
        // An acacia: a flat crown on a thin trunk.
        trunk(y - s * 0.55, y);
        ctx.beginPath();
        ctx.ellipse(x, y - s * 0.62, s * 0.42, s * 0.12, 0, 0, Math.PI * 2);
        shape(fill);
      }
    } else if (key === "grassland") {
      tuft(x, y, s * 0.55);
    } else if (key === "tundra") {
      tuft(x, y, s * 0.4, faint);
    } else if (key === "semiArid") {
      ctx.beginPath();
      ctx.arc(x, y - s * 0.15, s * 0.16, 0, Math.PI * 2);
      shape(fill);
      ctx.beginPath();
      ctx.arc(x + s * 0.3, y - s * 0.05, s * 0.06, 0, Math.PI * 2);
      ctx.arc(x - s * 0.28, y - s * 0.02, s * 0.05, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
    } else if (key === "desert") {
      // A dune: a curved crest with its shadow.
      ctx.beginPath();
      ctx.moveTo(x - s * 0.5, y);
      ctx.quadraticCurveTo(x - s * 0.05, y - s * 0.45, x + s * 0.5, y);
      stroke();
      ctx.beginPath();
      ctx.moveTo(x - s * 0.02, y - s * 0.22);
      ctx.quadraticCurveTo(x + s * 0.12, y - s * 0.05, x + s * 0.05, y);
      stroke(faint);
    } else if (key === "wetland") {
      ctx.beginPath();
      [-0.2, 0, 0.2].forEach((k, i) => {
        ctx.moveTo(x + s * k, y);
        ctx.lineTo(x + s * k + s * 0.05 * (i - 1), y - s * (0.4 + 0.15 * (i % 2)));
      });
      stroke();
      ctx.beginPath();
      ctx.moveTo(x - s * 0.45, y + s * 0.05);
      ctx.lineTo(x - s * 0.15, y + s * 0.05);
      ctx.moveTo(x + s * 0.15, y + s * 0.05);
      ctx.lineTo(x + s * 0.45, y + s * 0.05);
      stroke(faint);
    } else if (key === "ice") {
      ctx.beginPath();
      ctx.moveTo(x - s * 0.3, y - s * 0.1);
      ctx.lineTo(x - s * 0.05, y + s * 0.05);
      ctx.lineTo(x + s * 0.1, y - s * 0.12);
      ctx.lineTo(x + s * 0.32, y);
      stroke(faint);
    } else if (key === "ocean" || key === "lake") {
      // A wave mark.
      const k = key === "lake" ? 0.6 : 1;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.5 * k, y);
      ctx.quadraticCurveTo(x - s * 0.25 * k, y - s * 0.22 * k, x, y);
      ctx.quadraticCurveTo(x + s * 0.25 * k, y + s * 0.22 * k, x + s * 0.5 * k, y);
      stroke(faint);
    }
  }

  const drawKey = (current) => `${current.id}|${current.w}x${current.h}|${styleOf(current)}|${current.cells}|${styleOf(current) === "flat" ? "" : JSON.stringify(current.rivers)}`;

  function drawAll(force = false) {
    const current = sheet();
    const key = drawKey(current);
    if (!force && key === drawn) return;
    drawn = key;
    if (canvasEl.width !== current.w * PX || canvasEl.height !== current.h * PX) {
      canvasEl.width = current.w * PX;
      canvasEl.height = current.h * PX;
    }
    drawRect(current, cellsOf(current));
  }

  // ---------- Generator ----------

  function random(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Smooth value noise and its fractal sum, in [0, 1].
  function noise(seed) {
    const lattice = (x, y) => {
      let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
      value = Math.imul(value ^ (value >>> 13), 1274126177);
      return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
    };
    const smooth = (t) => t * t * (3 - 2 * t);
    const at = (x, y) => {
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const sx = smooth(x - x0);
      const sy = smooth(y - y0);
      const top = lattice(x0, y0) + (lattice(x0 + 1, y0) - lattice(x0, y0)) * sx;
      const bottom = lattice(x0, y0 + 1) + (lattice(x0 + 1, y0 + 1) - lattice(x0, y0 + 1)) * sx;
      return top + (bottom - top) * sy;
    };
    return (x, y, octaves = 5) => {
      let sum = 0;
      let amplitude = 0.5;
      let frequency = 1;
      let total = 0;
      for (let octave = 0; octave < octaves; octave += 1) {
        sum += at(x * frequency + octave * 17.3, y * frequency - octave * 9.1) * amplitude;
        total += amplitude;
        amplitude *= 0.5;
        frequency *= 2;
      }
      return sum / total;
    };
  }

  function quantile(values, q) {
    const sorted = Float32Array.from(values).sort();
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];
  }

  // Land shape per template, then biomes from temperature (latitude, height) and moisture, after
  // the Whittaker biome diagram (README, "World map").
  function generate(kind, w, h, seed) {
    const cells = new Uint8Array(w * h).fill(OCEAN);
    if (kind === "ocean") return cells;
    const rand = random(seed);
    const shapeNoise = noise(seed + 1);
    const moistNoise = noise(seed + 2);
    const tempNoise = noise(seed + 3);
    const ridgeNoise = noise(seed + 4);
    const warpX = noise(seed + 5);
    const warpY = noise(seed + 6);
    const settings = {
      pangea: { blobs: 1, radius: [0.34, 0.4], land: 0.38, frequency: 3 },
      continents: { blobs: 3 + Math.floor(rand() * 3), radius: [0.12, 0.2], land: 0.34, frequency: 3.5 },
      archipelago: { blobs: 14 + Math.floor(rand() * 10), radius: [0.04, 0.08], land: 0.2, frequency: 7 },
      island: { blobs: 1, radius: [0.2, 0.24], land: 0.16, frequency: 4 },
    }[kind] || { blobs: 3, radius: [0.12, 0.2], land: 0.34, frequency: 3.5 };
    const aspect = w / h;
    const blobs = Array.from({ length: settings.blobs }, () => ({
      x: settings.blobs === 1 ? 0.5 + (rand() - 0.5) * 0.1 : 0.12 + rand() * 0.76,
      y: settings.blobs === 1 ? 0.5 + (rand() - 0.5) * 0.1 : 0.15 + rand() * 0.7,
      r: settings.radius[0] + rand() * (settings.radius[1] - settings.radius[0]),
    }));
    const height = new Float32Array(w * h);
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const nx = i / w;
        const ny = j / h;
        // Warped coordinates bend the round blobs into coastlines with bays and peninsulas.
        const wx = nx + (warpX(nx * 2.2 * aspect, ny * 2.2, 4) - 0.5) * 0.34;
        const wy = ny + (warpY(nx * 2.2 * aspect, ny * 2.2, 4) - 0.5) * 0.34;
        let shape = 0;
        blobs.forEach((blob) => {
          const dx = (wx - blob.x) * aspect;
          const dy = wy - blob.y;
          const d = Math.sqrt(dx * dx + dy * dy) / blob.r;
          shape = Math.max(shape, 1 - d * d);
        });
        const edge = Math.min(1, Math.min(nx, 1 - nx, ny, 1 - ny) * 10);
        height[j * w + i] = (0.6 * Math.max(0, shape) + 0.5 * shapeNoise(nx * settings.frequency * aspect, ny * settings.frequency)) * edge;
      }
    }
    const sea = quantile(height, 1 - settings.land);
    const landHeights = height.filter((value) => value > sea);
    if (!landHeights.length) return cells;
    const lowland = quantile(landHeights, 0.1);
    const top = quantile(landHeights, 0.999);
    // Distance to the sea, for wetter coasts.
    const land = new Uint8Array(w * h);
    for (let index = 0; index < land.length; index += 1) land[index] = height[index] > sea ? 1 : 0;
    const inland = coastDistance(land.map((value) => (value ? OCEAN : 1)), w, h, 12);
    for (let index = 0; index < cells.length; index += 1) {
      if (!land[index]) continue;
      const i = index % w;
      const j = Math.floor(index / w);
      const nx = i / w;
      const ny = j / h;
      const altitude = Math.min(1, (height[index] - sea) / Math.max(0.001, top - sea));
      const temperature = 1 - Math.abs(ny - 0.5) * 2.1 - altitude * 0.35 + (tempNoise(nx * 3 * aspect, ny * 3, 3) - 0.5) * 0.18;
      const moisture = Math.min(1, moistNoise(nx * 2.6 * aspect, ny * 2.6, 3) * 1.25 + Math.max(0, 0.22 - inland[index] * 0.025) - 0.14);
      // Mountains follow ridges (lines where the noise crosses its middle), on higher ground.
      const ridge = 1 - Math.abs(ridgeNoise(nx * 3.2 * aspect, ny * 3.2, 4) - 0.5) * 2;
      let biome;
      // Cold ridges are above the snow line, which is lower toward the poles.
      if (ridge > 0.95 && altitude > 0.2 && inland[index] > 1) biome = temperature < 0.25 ? "snow" : "mountain";
      else biome = climateBiome(temperature, moisture, height[index] <= lowland, inland[index] <= 1);
      cells[index] = CODE[biome];
    }
    return cells;
  }

  // Land biome from temperature and moisture (both about 0–1), after the Whittaker diagram.
  // lowland: low, wet ground (wetland); coast: next to the sea (mangrove where warm and wet).
  function climateBiome(temperature, moisture, lowland, coast) {
    // Mangroves line warm, wet coasts (they cannot stand frost).
    if (coast && temperature > 0.72 && moisture > 0.5) return "mangrove";
    if (temperature < 0.1) return "ice";
    if (temperature < 0.24) return "tundra";
    if (temperature < 0.4) return moisture > 0.42 ? "taiga" : "grassland";
    if (lowland && moisture > 0.6) return "wetland";
    if (temperature < 0.7) {
      if (moisture > 0.68) return "temperateRainforest";
      if (moisture > 0.5) return "temperateForest";
      if (moisture > 0.36) return "grassland";
      if (moisture > 0.26) return "semiArid";
      return "desert";
    }
    if (moisture > 0.58) return "tropicalRainforest";
    if (moisture > 0.42) return "savanna";
    if (moisture > 0.3) return "semiArid";
    return "desert";
  }

  // The biome at a point of the world, sampled like the drawing (smooth borders).
  function sampleSmooth(cells, w, h, u, v) {
    const i0 = Math.floor(u - 0.5);
    const j0 = Math.floor(v - 0.5);
    const fx = u - 0.5 - i0;
    const fy = v - 0.5 - j0;
    const at = (i, j) => cells[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))];
    const options = [
      [at(i0, j0), (1 - fx) * (1 - fy)],
      [at(i0 + 1, j0), fx * (1 - fy)],
      [at(i0, j0 + 1), (1 - fx) * fy],
      [at(i0 + 1, j0 + 1), fx * fy],
    ];
    let best = options[0][0];
    let bestWeight = -1;
    options.forEach(([code]) => {
      const sum = options.reduce((total, [other, weight]) => total + (other === code ? weight : 0), 0);
      if (sum > bestWeight) {
        bestWeight = sum;
        best = code;
      }
    });
    return best;
  }

  // A region map: the part of the parent sheet inside bounds, enlarged, with wavier borders for detail.
  function regionCells(parent, bounds, w, h, seed) {
    const parentCells = cellsOf(parent);
    const warp = noise(seed);
    const warp2 = noise(seed + 9);
    // Over an uploaded image the borders stay where the image has them.
    const amount = parent.imageId ? 0 : 1.6;
    const cells = new Uint8Array(w * h);
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const u = bounds.x + ((i + 0.5) / w) * bounds.w;
        const v = bounds.y + ((j + 0.5) / h) * bounds.h;
        const du = (warp(u * 0.35, v * 0.35, 4) - 0.5) * amount;
        const dv = (warp2(u * 0.35, v * 0.35, 4) - 0.5) * amount;
        cells[j * w + i] = sampleSmooth(parentCells, parent.w, parent.h, u + du, v + dv);
      }
    }
    return cells;
  }

  // ---------- View ----------

  function viewOf(current = sheet()) {
    if (!views.has(current.id)) views.set(current.id, fitView(current));
    return views.get(current.id);
  }

  function fitView(current = sheet()) {
    const box = viewport.getBoundingClientRect();
    const width = current.w * PX;
    const height = current.h * PX;
    const scale = Math.max(0.05, Math.min((box.width - 40) / width, (box.height - 90) / height, 4)) || 0.5;
    return { scale, x: (box.width - width * scale) / 2, y: Math.max(56, (box.height - height * scale) / 2) };
  }

  function applyView() {
    const view = viewOf();
    stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
    // Labels and pins keep a readable size at any zoom.
    stage.style.setProperty("--atlas-inverse", String(1 / view.scale));
  }

  // Zooming glides to the new scale over a few frames, keeping the point under the pointer still.
  // Wheel turns add up while it glides, so a fast scroll or a trackpad pinch stays smooth.
  let glide = null; // { target, x, y, frame }

  const clampScale = (scale) => Math.min(8, Math.max(0.05, scale));

  function zoomTo(view, next, x, y) {
    view.x = x - ((x - view.x) * next) / view.scale;
    view.y = y - ((y - view.y) * next) / view.scale;
    view.scale = next;
  }

  function zoomAt(scale, clientX, clientY, smooth = true) {
    const view = viewOf();
    const box = viewport.getBoundingClientRect();
    const x = clientX === undefined ? box.width / 2 : clientX - box.left;
    const y = clientY === undefined ? box.height / 2 : clientY - box.top;
    const target = clampScale(scale);
    if (!smooth || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (glide) cancelAnimationFrame(glide.frame);
      glide = null;
      zoomTo(view, target, x, y);
      applyView();
      return;
    }
    if (glide) {
      glide.target = target;
      glide.x = x;
      glide.y = y;
      return;
    }
    glide = { target, x, y, frame: 0 };
    const step = () => {
      const current = viewOf();
      const gap = Math.log(glide.target / current.scale);
      if (Math.abs(gap) < 0.002) {
        zoomTo(current, glide.target, glide.x, glide.y);
        applyView();
        glide = null;
        return;
      }
      zoomTo(current, current.scale * Math.exp(gap * 0.28), glide.x, glide.y);
      applyView();
      glide.frame = requestAnimationFrame(step);
    };
    glide.frame = requestAnimationFrame(step);
  }

  // Where a glide is heading, for adding more wheel turns to it.
  const zoomTarget = () => (glide ? glide.target : viewOf().scale);

  function toCell(clientX, clientY) {
    const view = viewOf();
    const box = viewport.getBoundingClientRect();
    return { x: (clientX - box.left - view.x) / view.scale / PX, y: (clientY - box.top - view.y) / view.scale / PX };
  }

  // ---------- Overlay: labels, regions, pins ----------

  function liveMap(mapId) {
    const record = records.get(mapId);
    return record && record.kind === "map" && !record.deleted && !record.trashedAt ? record : null;
  }

  function renderOverlay() {
    const current = sheet();
    const atlas = atlasOf();
    const parts = [riversSvg(current), decorSvg(current, atlas)];
    childrenOf(current.id, atlas).forEach((region) => {
      if (!region.bounds) return;
      const { x, y, w, h } = region.bounds;
      // Pins moved into the region (or a smaller one inside it) are counted on its box.
      const pinned = new Set();
      [region, ...descendantsOf(region.id, atlas)].forEach((inner) => inner.pins.forEach((pin) => liveMap(pin.mapId) && pinned.add(pin.mapId)));
      const count = pinned.size ? ` <small aria-label="${escapeHtml(t("regionPins", { count: pinned.size }))}">📍${pinned.size}</small>` : "";
      parts.push(
        `<button type="button" class="atlas-region" data-region="${escapeHtml(region.id)}" style="left:${x * PX}px;top:${y * PX}px;width:${w * PX}px;height:${h * PX}px" title="${escapeHtml(t("openRegion", { name: region.name }))}"><span>${escapeHtml(region.name)}${count}${hintsMark(region, atlas)}</span></button>`,
      );
    });
    const symbolInk = rgb(INK[styleOf(current)] || [45, 40, 32]);
    current.symbols.forEach((symbol) => {
      if (symbol.kind.startsWith(CUSTOM) && !imageSrc((customOf(symbol.kind) || {}).imageId)) return;
      const classes = `atlas-symbol${symbol.kind.startsWith(CUSTOM) ? " is-custom" : ""}${tool === "symbol" && symbol.id === selectedSymbol ? " is-selected" : ""}`;
      parts.push(
        `<div class="${classes}" data-symbol="${escapeHtml(symbol.id)}" title="${escapeHtml(symbolName(symbol.kind))}" style="${symbolStyle(symbol)};color:${symbolInk}">${symbolSvg(symbol.kind)}</div>`,
      );
    });
    current.labels.forEach((label) => {
      parts.push(
        `<div class="atlas-label" data-label="${escapeHtml(label.id)}" dir="auto" style="left:${label.x * PX}px;top:${label.y * PX}px;font-size:${label.size * PX}px">${escapeHtml(label.text)}</div>`,
      );
    });
    current.pins.forEach((pin) => {
      const map = liveMap(pin.mapId);
      if (!map) return;
      parts.push(
        `<button type="button" class="atlas-pin" data-pin="${escapeHtml(pin.id)}" style="left:${pin.x * PX}px;top:${pin.y * PX}px" title="${escapeHtml(t("openEcosystem", { name: displayName(map.name, "mainMapName") }))}"><span class="atlas-pin-dot" aria-hidden="true"></span><span class="atlas-pin-name" dir="auto">${escapeHtml(displayName(map.name, "mainMapName"))}</span></button>`,
      );
    });
    overlay.innerHTML = parts.join("");
  }

  // Rivers as lines in cell units, wider toward the mouth (drawn in pieces of growing width).
  function riversSvg(current) {
    if (!current.rivers.length) return "";
    const style = styleOf(current);
    const fancy = style !== "flat";
    const color = fancy ? rgb(mix([84, 140, 178], PAPER[style], 0.2)) : RIVER_COLOR;
    const ink = fancy ? rgb(INK[style]) : "transparent";
    const line = (points) => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}`;
    const rivers = current.rivers.map((river) => {
      const { points } = river;
      const last = points.length - 1;
      const pieces = [];
      const PIECE = 6;
      const inked = [];
      for (let start = 0; start < last; start += PIECE) {
        const end = Math.min(last, start + PIECE);
        const width = river.width * (0.5 + 0.5 * ((start + end) / 2 / last));
        const d = line(points.slice(start, end + 1));
        pieces.push(`<path d="${d}" stroke-width="${width.toFixed(2)}"/>`);
        // Illustrated maps draw the banks in ink.
        if (fancy) inked.push(`<path class="atlas-river-ink" d="${d}" stroke-width="${(width + 0.4).toFixed(2)}"/>`);
      }
      pieces.unshift(...inked);
      const hit = `<path class="atlas-river-hit" d="${line(points)}" stroke-width="${Math.max(1.4, river.width * 2).toFixed(2)}"/>`;
      return `<g class="atlas-river" data-river="${escapeHtml(river.id)}">${pieces.join("")}${hit}</g>`;
    });
    return `<svg class="atlas-rivers" viewBox="0 0 ${current.w} ${current.h}" width="${current.w * PX}" height="${current.h * PX}" preserveAspectRatio="none" aria-hidden="true" style="--river:${color};--river-ink:${ink}">${rivers.join("")}</svg>`;
  }

  // Prevailing surface winds on an Earth-like planet, by latitude in degrees: trade winds from the
  // east below 30°, westerlies from the west to 60°, polar easterlies beyond (README, "World map").
  const windBand = (latitude) => (latitude < 30 ? "trade" : latitude < 60 ? "westerly" : "polar");

  // The latitude (0–90°) of a row of a sheet; the middle of the world map is the equator.
  function latitudeOf(current, y, atlas = atlasOf()) {
    const place = onWorld(current, atlas);
    return Math.abs((place.y0 + y * place.sy) / atlas.world.h - 0.5) * 180;
  }

  // Compass rose, prevailing wind and frame of the illustrated styles, in the canvas' pixels.
  function decorSvg(current, atlas) {
    const style = styleOf(current);
    if (style === "flat" || current.decor === false) return "";
    const W = current.w * PX;
    const H = current.h * PX;
    const ink = rgb(INK[style]);
    const paper = rgb(PAPER[style]);
    const unit = Math.min(W, H);
    const b = unit * 0.012;
    const f = (value) => value.toFixed(1);
    const parts = [
      `<rect x="${f(b)}" y="${f(b)}" width="${f(W - 2 * b)}" height="${f(H - 2 * b)}" fill="none" stroke="${ink}" stroke-width="${f(b * 0.5)}"/>`,
      `<rect x="${f(b * 1.6)}" y="${f(b * 1.6)}" width="${f(W - 3.2 * b)}" height="${f(H - 3.2 * b)}" fill="none" stroke="${ink}" stroke-width="${f(b * 0.8)}" stroke-dasharray="${f(b * 0.45)} ${f(b * 1.1)}" opacity="0.75"/>`,
      `<rect x="${f(b * 2.2)}" y="${f(b * 2.2)}" width="${f(W - 4.4 * b)}" height="${f(H - 4.4 * b)}" fill="none" stroke="${ink}" stroke-width="${f(b * 0.25)}"/>`,
    ];
    [
      [b * 0.4, b * 0.4],
      [W - b * 3.4, b * 0.4],
      [b * 0.4, H - b * 3.4],
      [W - b * 3.4, H - b * 3.4],
    ].forEach(([x, y]) => parts.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(b * 3)}" height="${f(b * 3)}" fill="${paper}" stroke="${ink}" stroke-width="${f(b * 0.35)}"/>`));
    // The rose: four long points (north up) and four short ones, each half light, half dark.
    const R = unit * 0.1;
    const cx = b * 5 + R;
    const cy = b * 5 + R * 1.2;
    parts.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.72)}" fill="${paper}" fill-opacity="0.7" stroke="${ink}" stroke-width="${f(R * 0.03)}"/>`);
    for (let k = 7; k >= 0; k -= 1) {
      const angle = (k * Math.PI) / 4 - Math.PI / 2;
      const length = k % 2 ? R * 0.55 : R;
      const half = R * (k % 2 ? 0.1 : 0.14);
      const tip = [cx + Math.cos(angle) * length, cy + Math.sin(angle) * length];
      const left = [cx + Math.cos(angle - Math.PI / 2) * half, cy + Math.sin(angle - Math.PI / 2) * half];
      const right = [cx + Math.cos(angle + Math.PI / 2) * half, cy + Math.sin(angle + Math.PI / 2) * half];
      const triangle = (side, fill) => `<polygon points="${f(cx)},${f(cy)} ${f(tip[0])},${f(tip[1])} ${f(side[0])},${f(side[1])}" fill="${fill}" stroke="${ink}" stroke-width="${f(R * 0.02)}"/>`;
      parts.push(triangle(left, paper), triangle(right, ink));
    }
    parts.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.07)}" fill="${ink}"/>`);
    ["compassN", "compassE", "compassS", "compassW"].forEach((key, k) => {
      const angle = (k * Math.PI) / 2 - Math.PI / 2;
      parts.push(
        `<text x="${f(cx + Math.cos(angle) * R * 1.2)}" y="${f(cy + Math.sin(angle) * R * 1.2)}" font-size="${f(R * 0.3)}" fill="${ink}" stroke="${paper}" stroke-width="${f(R * 0.06)}">${escapeHtml(t(key))}</text>`,
      );
    });
    // The prevailing wind at the middle of the map: an arrow the way it blows.
    const band = windBand(latitudeOf(current, current.h / 2, atlas));
    const ay = cy + R * 1.75;
    const toWest = band !== "westerly";
    const head = toWest ? cx - R * 0.8 : cx + R * 0.8;
    const tail = toWest ? cx + R * 0.8 : cx - R * 0.8;
    const back = toWest ? R * 0.22 : -R * 0.22;
    parts.push(
      `<path d="M${f(tail)} ${f(ay)}L${f(head)} ${f(ay)}M${f(head + back)} ${f(ay - R * 0.14)}L${f(head)} ${f(ay)}L${f(head + back)} ${f(ay + R * 0.14)}" fill="none" stroke="${ink}" stroke-width="${f(R * 0.05)}" stroke-linecap="round"/>`,
      `<text x="${f(cx)}" y="${f(ay + R * 0.38)}" font-size="${f(R * 0.24)}" fill="${ink}" stroke="${paper}" stroke-width="${f(R * 0.06)}">${escapeHtml(t(`wind_${band}`))}</text>`,
    );
    return `<svg class="atlas-decor" data-wind="${band}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${parts.join("")}</svg>`;
  }

  // A dashed line drawn while dragging a river or a mountain range.
  function previewLine(current) {
    overlay.insertAdjacentHTML(
      "beforeend",
      `<svg class="atlas-preview-line" viewBox="0 0 ${current.w} ${current.h}" width="${current.w * PX}" height="${current.h * PX}" preserveAspectRatio="none" aria-hidden="true"><polyline points=""/></svg>`,
    );
    return overlay.lastElementChild;
  }

  function renderLegend() {
    const cells = cellsOf();
    const counts = new Uint32Array(BIOMES.length);
    cells.forEach((code) => {
      counts[code] += 1;
    });
    const used = BIOMES.map((biome, code) => ({ ...biome, code })).filter((biome) => biome.code !== OCEAN && counts[biome.code]);
    legendEl.hidden = !used.length;
    legendEl.classList.toggle("is-folded", !layout.legend);
    const head = `<button type="button" class="atlas-legend-head" data-legend-toggle aria-expanded="${layout.legend}" title="${escapeHtml(t("legendToggle"))}">${escapeHtml(t("biomes"))} <span aria-hidden="true">${layout.legend ? "▾" : "▸"}</span></button>`;
    if (!layout.legend) {
      legendEl.innerHTML = head;
      return;
    }
    legendEl.innerHTML = `${head}${used
      .map(
        (biome) =>
          `<button type="button" class="atlas-legend-item" data-rename-biome="${biome.key}" title="${escapeHtml(t("renameBiome"))}"><i style="background:rgb(${biome.color.join(",")})"></i>${escapeHtml(biomeName(biome.key))}</button>`,
      )
      .join("")}`;
  }

  // ---------- Toolbar ----------

  const TOOLS = [
    ["move", "✋"],
    ["paint", "🖌"],
    ["fill", "🪣"],
    ["shape", "⬭"],
    ["range", "⛰"],
    ["river", "〰"],
    ["seaice", "🧊"],
    ["symbol", "✦"],
    ["label", "A"],
    ["region", "▭"],
    ["pin", "📍"],
  ];

  function renderToolbar() {
    const atlas = atlasOf();
    const current = sheet();
    const inRegion = current.id !== "world";
    // Sea ice is for the detailed maps of regions.
    if (tool === "seaice" && !inRegion) tool = "move";
    const tools = TOOLS.filter(([key]) => key !== "seaice" || inRegion);
    const usesBiome = tool === "paint" || tool === "fill" || tool === "shape";
    const usesSize = tool === "paint" || tool === "range" || tool === "seaice";
    const usesKeep = tool === "paint" || tool === "shape" || tool === "range";
    const parent = inRegion ? sheetById(current.parentId || "world", atlas) : null;
    // Regions under their parent, indented by depth.
    const options = [];
    const addOptions = (id, depth) =>
      childrenOf(id, atlas).forEach((region) => {
        options.push(`<option value="${escapeHtml(region.id)}">${"\u00a0\u00a0".repeat(depth - 1)}› ${escapeHtml(region.name)}</option>`);
        addOptions(region.id, depth + 1);
      });
    addOptions("world", 1);
    const undoable = (undoStacks.get(current.id) || []).length;
    const chosen = chosenSymbol(current);
    toolbar.innerHTML = `
      <div class="atlas-panel-head">
        <strong>${escapeHtml(t("atlasPanel"))}</strong>
        <div>
        <button type="button" data-atlas="focus" aria-pressed="${focus}" title="${escapeHtml(t(focus ? "exitFocus" : "focusMode"))}" aria-label="${escapeHtml(t(focus ? "exitFocus" : "focusMode"))}">${focus ? "✕" : "⛶"}</button>
        <button type="button" data-atlas="hide-panel" title="${escapeHtml(t("hidePanel"))}" aria-label="${escapeHtml(t("hidePanel"))}">»</button>
        </div>
      </div>
      <div class="atlas-group">
        <h3 class="atlas-heading">${escapeHtml(t("panelMap"))}</h3>
        ${parent ? `<button type="button" data-atlas="up" title="${escapeHtml(t("atlasUp", { name: parent.id === "world" ? t("atlasWorld") : parent.name }))}">↑</button>` : ""}
        <select data-atlas="sheet" aria-label="${escapeHtml(t("atlasSheet"))}">
          <option value="world">${escapeHtml(t("atlasWorld"))}</option>
          ${options.join("")}
        </select>
        ${inRegion ? `<button type="button" data-atlas="rename-region">${escapeHtml(t("renameRegion"))}</button><button type="button" class="danger" data-atlas="delete-region">${escapeHtml(t("delete"))}</button>` : ""}
        ${hintsToggle(current, atlas)}
        ${inRegion ? styleControls(current) : ""}
      </div>
      <div class="atlas-group atlas-view-group">
        <button type="button" data-atlas="undo" title="${escapeHtml(t("undo"))}" aria-label="${escapeHtml(t("undo"))}" ${undoable ? "" : "disabled"}>↶</button>
        <button type="button" data-atlas="redo" title="${escapeHtml(t("redo"))}" aria-label="${escapeHtml(t("redo"))}" ${(redoStacks.get(current.id) || []).length ? "" : "disabled"}>↷</button>
        <button type="button" data-atlas="zoom-out" aria-label="${escapeHtml(t("zoomOut"))}">−</button>
        <button type="button" data-atlas="zoom-in" aria-label="${escapeHtml(t("zoomIn"))}">+</button>
        <button type="button" data-atlas="fit">${escapeHtml(t("zoomFit"))}</button>
      </div>
      <div class="atlas-group atlas-brushes">
        <h3 class="atlas-heading">${escapeHtml(t("panelBrushes"))}</h3>
        ${brushButtons(atlas, inRegion)}
      </div>
      <div class="atlas-group atlas-tools" role="radiogroup" aria-label="${escapeHtml(t("atlasTools"))}">
        <h3 class="atlas-heading">${escapeHtml(t("atlasTools"))}</h3>
        ${tools
          .map(
            ([key, icon]) =>
              `<button type="button" role="radio" aria-checked="${key === tool}" data-tool="${key}" title="${escapeHtml(t(`tool_${key}`))}"><span aria-hidden="true">${icon}</span> ${escapeHtml(t(`tool_${key}`))}</button>`,
          )
          .join("")}
      </div>
      <div class="atlas-group" ${usesBiome || usesSize || usesKeep ? "" : "hidden"}>
        <h3 class="atlas-heading">${escapeHtml(t("panelOptions"))}</h3>
        ${
          usesBiome
            ? `<span class="atlas-current-biome"><span class="atlas-swatch" style="background:rgb(${BIOMES[brushCode].color.join(",")})"></span> ${escapeHtml(biomeName(BIOMES[brushCode].key, atlas))}</span>
        <button type="button" data-atlas="rename-biome" title="${escapeHtml(t("renameBiome"))}" aria-label="${escapeHtml(t("renameBiome"))}">✎</button>`
            : ""
        }
        ${usesSize ? `<label>${escapeHtml(t(tool === "range" ? "rangeWidth" : "brushSize"))} <input type="range" min="1" max="16" value="${brushSize}" data-atlas="brush" /></label>` : ""}
        ${usesKeep ? `<label class="atlas-check" title="${escapeHtml(t("keepWaterHelp"))}"><input type="checkbox" data-atlas="keep-water" ${keepWater ? "checked" : ""} /> ${escapeHtml(t("keepWater"))}</label>` : ""}
        ${tool === "range" ? `<label class="atlas-check"><input type="checkbox" data-atlas="snowy" ${snowyPeaks ? "checked" : ""} /> ${escapeHtml(t("snowyPeaks"))}</label>` : ""}
      </div>
      <div class="atlas-group" ${tool === "symbol" ? "" : "hidden"}>
        <h3 class="atlas-heading">${escapeHtml(t("tool_symbol"))}</h3>
        <div class="atlas-symbol-picker" role="radiogroup" aria-label="${escapeHtml(t("tool_symbol"))}">
          ${[...SYMBOL_KINDS, ...atlas.customSymbols.filter((icon) => imageSrc(icon.imageId)).map((icon) => CUSTOM + icon.id)]
            .map((kind) => `<button type="button" role="radio" aria-checked="${kind === symbolKind}" data-symbol-kind="${escapeHtml(kind)}" title="${escapeHtml(symbolName(kind, atlas))}">${symbolSvg(kind)}<span>${escapeHtml(symbolName(kind, atlas))}</span></button>`)
            .join("")}
        </div>
        <label class="file-button"><span>${escapeHtml(t("uploadIcon"))}</span><input type="file" accept="image/png,image/webp,image/svg+xml,image/gif,image/jpeg" data-atlas="symbol-upload" /></label>
        ${customOf(symbolKind, atlas) ? `<button type="button" data-atlas="symbol-rename">${escapeHtml(t("renameIcon"))}</button> <button type="button" data-atlas="symbol-remove">${escapeHtml(t("removeIcon"))}</button>` : ""}
        <p class="atlas-note">${escapeHtml(t("uploadIconHelp"))}</p>
        ${chosen ? `<p class="atlas-chosen"><strong>${escapeHtml(t("selectedSymbol", { name: symbolName(chosen.kind, atlas) }))}</strong> <button type="button" data-atlas="symbol-deselect">${escapeHtml(t("deselectSymbol"))}</button></p>` : ""}
        <label>${escapeHtml(t("symbolSize"))} <input type="range" min="1" max="20" step="0.5" value="${symbolSize}" data-atlas="symbol-size" /></label>
        <label>${escapeHtml(t("symbolRotate"))} <input type="range" min="0" max="345" step="15" value="${symbolRotate}" data-atlas="symbol-rotate" /> <output data-symbol-angle>${symbolRotate}°</output></label>
        <button type="button" data-atlas="symbol-flip" aria-pressed="${symbolFlip}">⇋ ${escapeHtml(t("symbolFlip"))}</button>
      </div>
      <div class="atlas-group" ${tool === "river" ? "" : "hidden"}>
        <h3 class="atlas-heading">${escapeHtml(t("tool_river"))}</h3>
        <select data-atlas="river-mode" aria-label="${escapeHtml(t("riverMode"))}">
          <option value="auto" ${riverMode === "auto" ? "selected" : ""}>${escapeHtml(t("riverAuto"))}</option>
          <option value="draw" ${riverMode === "draw" ? "selected" : ""}>${escapeHtml(t("riverDraw"))}</option>
        </select>
        <label>${escapeHtml(t("riverWidth"))} <input type="range" min="1" max="5" value="${riverWidth}" data-atlas="river-width" /></label>
        <button type="button" data-atlas="rivers-from-mountains" title="${escapeHtml(t("riversFromMountainsHelp"))}">${escapeHtml(t("riversFromMountains"))}</button>
      </div>
      <div class="atlas-group">
        <h3 class="atlas-heading">${escapeHtml(t("panelClimate"))}</h3>
        ${inRegion ? "" : `<button type="button" data-atlas="poles" title="${escapeHtml(t("addPolesHelp"))}">${escapeHtml(t("addPoles"))}</button>`}
        <button type="button" data-atlas="climate" title="${escapeHtml(t("climateBiomesHelp"))}">${escapeHtml(t("climateBiomes"))}</button>
      </div>
      <div class="atlas-group">
        <h3 class="atlas-heading">${escapeHtml(t("generate"))}</h3>
        <select data-atlas="template" aria-label="${escapeHtml(t("generateTemplate"))}">
          ${TEMPLATES.map((key) => `<option value="${key}" ${key === template ? "selected" : ""}>${escapeHtml(t(`gen_${key}`))}</option>`).join("")}
        </select>
        <button type="button" data-atlas="generate">${escapeHtml(t("generate"))}</button>
      </div>
      <div class="atlas-group">
        <h3 class="atlas-heading">${escapeHtml(t("panelImage"))}</h3>
        <label class="file-button"><span>${escapeHtml(t(current.imageId ? "replaceMapImage" : "uploadMapImage"))}</span><input type="file" accept="image/*" data-atlas="image" /></label>
        ${current.imageId ? `<button type="button" data-atlas="from-image">${escapeHtml(t("biomesFromImage"))}</button>` : ""}
        ${current.imageId ? `<button type="button" data-atlas="remove-image">${escapeHtml(t("removeImage"))}</button>` : ""}
        ${current.imageId ? `<label>${escapeHtml(t("paintOpacity"))} <input type="range" min="0" max="100" value="${Math.round(current.paintOpacity * 100)}" data-atlas="opacity" /></label>` : ""}
      </div>
      `;
    toolbar.querySelector('[data-atlas="sheet"]').value = current.id;
    helpEl.textContent = t(tool === "river" ? `help_river_${riverMode}` : `help_${tool}`);
    viewEl.dataset.tool = tool;
  }

  // Quick brushes: every biome (with the project's names), plus rivers and, in regions, sea ice.
  // A biome brush paints with the Paint tool, or with Fill or Natural shape if one is chosen.
  function brushButtons(atlas, inRegion) {
    const biomeTool = tool === "paint" || tool === "fill" || tool === "shape";
    const buttons = BIOMES.map((biome, code) => {
      const on = biomeTool && code === brushCode;
      return `<button type="button" data-brush="${biome.key}" aria-pressed="${on}" title="${escapeHtml(biomeName(biome.key, atlas))}"><i style="background:rgb(${biome.color.join(",")})"></i><span>${escapeHtml(biomeName(biome.key, atlas))}</span></button>`;
    });
    buttons.push(`<button type="button" data-brush-tool="river" aria-pressed="${tool === "river"}"><i class="is-river"></i><span>${escapeHtml(t("tool_river"))}</span></button>`);
    if (inRegion) buttons.push(`<button type="button" data-brush-tool="seaice" aria-pressed="${tool === "seaice"}"><i class="is-seaice"></i><span>${escapeHtml(t("tool_seaice"))}</span></button>`);
    return buttons.join("");
  }

  // A region's map style, and its compass rose and frame.
  function styleControls(current) {
    const style = styleOf(current);
    const options = STYLES.map((key) => `<option value="${key}" ${key === style ? "selected" : ""}>${escapeHtml(t(`style_${key}`))}</option>`).join("");
    const decor = style === "flat" ? "" : `<label class="atlas-check"><input type="checkbox" data-atlas="decor" ${current.decor === false ? "" : "checked"} /> ${escapeHtml(t("mapDecor"))}</label>`;
    return `<label>${escapeHtml(t("mapStyle"))} <select data-atlas="map-style">${options}</select></label>${decor}`;
  }

  const sheetName = (current) => (current.id === "world" ? t("atlasWorld") : current.name);

  // "Biome hints" for this sheet, ticked when they are on here. The tooltip says which sheet
  // decides when it is not this one, or that this region has them on inside one that has them off.
  function hintsToggle(current, atlas) {
    const here = hintsHere(current, atlas);
    const parent = parentOf(current, atlas);
    const parentHints = parent ? hintsHere(parent, atlas) : { on: true, by: null };
    let title = t("biomeHintsHelp");
    if (!here.on && here.by !== current) title = t("biomeHintsInherited", { name: sheetName(here.by) });
    else if (here.on && here.by === current && !parentHints.on) title = t("biomeHintsOverride", { name: sheetName(parentHints.by) });
    return `<label class="atlas-hints-toggle" title="${escapeHtml(title)}"><input type="checkbox" data-atlas="biome-hints" ${here.on ? "checked" : ""} /> ${escapeHtml(t("biomeHints"))}</label>`;
  }

  // 🔕 on a region's box where it turns biome hints off, 🔔 where it turns them back on.
  function hintsMark(region, atlas) {
    const parent = parentOf(region, atlas);
    const parentOn = parent ? hintsHere(parent, atlas).on : true;
    if (region.hints === "off" && parentOn) return ` <small title="${escapeHtml(t("biomeHintsOffHere"))}">🔕</small>`;
    if (region.hints === "on" && !parentOn) return ` <small title="${escapeHtml(t("biomeHintsOnHere"))}">🔔</small>`;
    return "";
  }

  // Ticking or unticking stores a setting only where it differs from the parent's; otherwise the
  // region follows its parent again.
  function setHints(current, on, atlas = atlasOf()) {
    const parent = parentOf(current, atlas);
    const parentOn = parent ? hintsHere(parent, atlas).on : true;
    if (on === parentOn) delete current.hints;
    else current.hints = on ? "on" : "off";
  }

  function renderImage() {
    const current = sheet();
    const src = imageSrc(current.imageId);
    imageEl.hidden = !src;
    if (src && imageEl.getAttribute("src") !== src) imageEl.src = src;
    if (!src) imageEl.removeAttribute("src");
    imageEl.style.width = `${current.w * PX}px`;
    imageEl.style.height = `${current.h * PX}px`;
    canvasEl.style.opacity = src ? String(current.paintOpacity) : "1";
  }

  function renderAll(force = false) {
    if (!open || !activeProject()) return;
    if (!sheetById(sheetId)) sheetId = "world";
    drawAll(force);
    renderImage();
    renderOverlay();
    renderLegend();
    renderToolbar();
    applyView();
    const current = sheet();
    document.querySelector("#map-title").textContent = pathOf(current).join(" › ");
    document.querySelector("#map-summary").textContent = t("atlasSummary");
  }

  // ---------- Editing ----------

  function paintAt(current, cells, x, y, code, allow = settable) {
    const radius = brushSize / 2;
    const x0 = Math.max(0, Math.floor(x - radius));
    const x1 = Math.min(current.w - 1, Math.ceil(x + radius));
    const y0 = Math.max(0, Math.floor(y - radius));
    const y1 = Math.min(current.h - 1, Math.ceil(y + radius));
    for (let j = y0; j <= y1; j += 1) {
      for (let i = x0; i <= x1; i += 1) {
        const dx = i + 0.5 - x;
        const dy = j + 0.5 - y;
        if (dx * dx + dy * dy <= radius * radius + 0.25 && allow(cells, j * current.w + i)) cells[j * current.w + i] = code;
      }
    }
    return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  }

  function fillAt(current, cells, x, y, code) {
    const start = Math.floor(y) * current.w + Math.floor(x);
    const from = cells[start];
    if (from === undefined || from === code) return false;
    const stack = [start];
    while (stack.length) {
      const index = stack.pop();
      if (cells[index] !== from) continue;
      cells[index] = code;
      const i = index % current.w;
      if (i > 0) stack.push(index - 1);
      if (i < current.w - 1) stack.push(index + 1);
      if (index >= current.w) stack.push(index - current.w);
      if (index + current.w < cells.length) stack.push(index + current.w);
    }
    return true;
  }

  function biomeAt(current, x, y) {
    const cells = cellsOf(current);
    const i = Math.min(current.w - 1, Math.max(0, Math.floor(x)));
    const j = Math.min(current.h - 1, Math.max(0, Math.floor(y)));
    return BIOMES[cells[j * current.w + i]].key;
  }

  function inside(current, point) {
    return point.x >= 0 && point.y >= 0 && point.x < current.w && point.y < current.h;
  }

  function addLabel(point) {
    askName({ title: t("newLabelTitle"), label: t("labelText"), value: "", button: t("add") }, (text) => {
      const current = sheet();
      pushUndo(current);
      current.labels.push({ id: createId(), x: point.x, y: point.y, text, size: current.id === "world" ? 6 : 5 });
      changed();
      renderAll();
    });
  }

  function editLabel(label) {
    askName({ title: t("editLabelTitle"), label: t("labelText"), value: label.text, button: t("save") }, (text) => {
      if (text === label.text) return;
      pushUndo();
      label.text = text;
      changed();
      renderAll();
    });
  }

  function createRegion(rect) {
    const world = sheet(); // the parent: the world or a region
    const bounds = {
      x: Math.max(0, Math.min(rect.x0, rect.x1)),
      y: Math.max(0, Math.min(rect.y0, rect.y1)),
      w: Math.abs(rect.x1 - rect.x0),
      h: Math.abs(rect.y1 - rect.y0),
    };
    bounds.w = Math.min(bounds.w, world.w - bounds.x);
    bounds.h = Math.min(bounds.h, world.h - bounds.y);
    if (bounds.w < 4 || bounds.h < 3) return;
    const scale = Math.max(2, Math.min(12, Math.floor(Math.min(REGION_MAX_W / bounds.w, REGION_MAX_H / bounds.h))));
    const w = Math.max(8, Math.round(bounds.w * scale));
    const h = Math.max(6, Math.round(bounds.h * scale));
    const suggested = t("newRegionName", { count: atlasOf().regions.length + 1 });
    askName({ title: t("newRegionTitle"), label: t("regionName"), value: suggested, button: t("create") }, async (name) => {
      const id = createId();
      const region = normalizeSheet({ id, name, w, h, bounds, parentId: world.id }, { id, w, h });
      storeCells(region, regionCells(world, bounds, w, h, Math.floor(Math.random() * 1e9)));
      // Labels of the parent inside the region come along, at the same size.
      region.labels = world.labels
        .filter((label) => label.x >= bounds.x && label.x <= bounds.x + bounds.w && label.y >= bounds.y && label.y <= bounds.y + bounds.h)
        .map((label) => ({ ...label, id: createId(), x: ((label.x - bounds.x) / bounds.w) * w, y: ((label.y - bounds.y) / bounds.h) * h }));
      region.rivers = clipRivers(world.rivers, bounds, w, h);
      region.symbols = world.symbols
        .filter((symbol) => symbol.x >= bounds.x && symbol.x <= bounds.x + bounds.w && symbol.y >= bounds.y && symbol.y <= bounds.y + bounds.h)
        .map((symbol) => ({
          ...symbol,
          id: createId(),
          x: round2(((symbol.x - bounds.x) / bounds.w) * w),
          y: round2(((symbol.y - bounds.y) / bounds.h) * h),
          // As big next to the region's map as it was next to its parent's: smaller when the
          // region has fewer cells across than its parent.
          size: round2(Math.min(30, Math.max(1, (symbol.size * Math.max(w, h)) / Math.max(world.w, world.h)))),
        }));
      const worldImage = imageSrc(world.imageId);
      if (worldImage) region.imageId = (await cropImage(worldImage, world, bounds)) || "";
      region.paintOpacity = world.paintOpacity;
      pushUndo(world);
      // Pins inside the rectangle move into the region, the more detailed map.
      const within = (pin) => pin.x >= bounds.x && pin.x <= bounds.x + bounds.w && pin.y >= bounds.y && pin.y <= bounds.y + bounds.h;
      const moved = world.pins.filter(within);
      region.pins = moved.map((pin) => ({ ...pin, id: createId(), x: ((pin.x - bounds.x) / bounds.w) * w, y: ((pin.y - bounds.y) / bounds.h) * h }));
      world.pins = world.pins.filter((pin) => !within(pin));
      moved.forEach((pin) => {
        const map = liveMap(pin.mapId);
        if (!map) return;
        // The location follows if it is empty or was the parent region's name.
        fillHabitat(map, "location", name, world.id === "world" ? "" : world.name);
        markChanged(map);
      });
      atlasOf().regions.push(region);
      changed();
      sheetId = region.id;
      renderAll(true);
    });
  }

  async function cropImage(src, world, bounds) {
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = reject;
        element.src = src;
      });
      const sx = (bounds.x / world.w) * image.naturalWidth;
      const sy = (bounds.y / world.h) * image.naturalHeight;
      const sw = (bounds.w / world.w) * image.naturalWidth;
      const sh = (bounds.h / world.h) * image.naturalHeight;
      const canvas = document.createElement("canvas");
      const scale = Math.min(MAP_IMAGE_SIDE / sw, MAP_IMAGE_SIDE / sh, 4);
      canvas.width = Math.max(1, Math.round(sw * scale));
      canvas.height = Math.max(1, Math.round(sh * scale));
      canvas.getContext("2d").drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      return addImage(await ImageTools.compress(canvas.toDataURL("image/png"), MAP_IMAGE_SIDE));
    } catch (error) {
      return "";
    }
  }

  function askPin(point) {
    const project = activeProject();
    const select = pinDialog.querySelector("#atlas-pin-map");
    select.innerHTML = [
      ...mapsOf(project.id).map((map) => `<option value="${escapeHtml(map.id)}">${escapeHtml(displayName(map.name, "mainMapName"))}</option>`),
      `<option value="__new">${escapeHtml(t("pinNewMap"))}</option>`,
    ].join("");
    const used = new Set(sheet().pins.map((pin) => pin.mapId));
    const free = mapsOf(project.id).find((map) => !used.has(map.id));
    select.value = free ? free.id : "__new";
    pinDialog.querySelector("#atlas-pin-biome").textContent = t("pinBiome", { biome: biomeName(biomeAt(sheet(), point.x, point.y)) });
    pendingPin = point;
    openDialog(pinDialog);
    select.focus();
  }

  // Sets an ecosystem value where it is empty (or still the value `replaces`, filled in before).
  function fillHabitat(map, key, value, replaces = "") {
    if (!value) return;
    const habitat = habitatSheet(map);
    const property = habitat.properties.find((entry) => entry.key === key);
    if (!property) habitat.properties.push({ key, value });
    else if (!property.value.trim() || (replaces && property.value.trim() === replaces)) property.value = value;
  }

  function placePin(point, mapId) {
    const current = sheet();
    const map = liveMap(mapId);
    if (!map) return;
    pushUndo(current);
    current.pins = current.pins.filter((pin) => pin.mapId !== mapId);
    current.pins.push({ id: createId(), x: point.x, y: point.y, mapId });
    // The biome under the pin becomes the ecosystem's habitat type, and the region its location,
    // where those are still empty.
    const biome = biomeAt(current, point.x, point.y);
    fillHabitat(map, "habitatType", biomeName(biome));
    if (current.id !== "world") fillHabitat(map, "location", current.name);
    markChanged(map);
    changed();
    renderAll();
  }

  function openEcosystem(mapId) {
    if (!liveMap(mapId)) return;
    close();
    openMap(mapId);
  }

  // ---------- Biome names ----------

  // Writing the biome's own name back (or nothing) returns to it.
  function renameBiome(key) {
    const atlas = atlasOf();
    askName({ title: t("renameBiomeTitle", { biome: t(`biome_${key}`) }), label: t("biomeNameLabel"), value: biomeName(key, atlas), button: t("save") }, (name) => {
      const value = String(name || "").trim().slice(0, 40);
      if (!value || value === t(`biome_${key}`)) delete atlas.biomeNames[key];
      else atlas.biomeNames[key] = value;
      changed();
      renderAll();
    });
  }

  // ---------- Uploaded image ----------

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = reject;
      element.src = src;
    });
  }

  // An image on a blank world (only ocean, no names, pins or regions): the grid takes the image's
  // shape, about as many cells as before, so the image is not stretched.
  async function fitBlankWorld(current, src) {
    if (current.id !== "world") return;
    const blank =
      !cellsOf(current).some((code) => code !== OCEAN) && !current.labels.length && !current.pins.length && !current.rivers.length && !childrenOf("world").length;
    if (!blank) return;
    try {
      const image = await loadImage(src);
      const aspect = image.naturalWidth / image.naturalHeight;
      if (!Number.isFinite(aspect) || aspect <= 0) return;
      const area = WORLD_W * WORLD_H;
      const w = Math.round(Math.min(400, Math.max(32, Math.sqrt(area * aspect))));
      const h = Math.round(Math.min(300, Math.max(18, w / aspect)));
      if (w === current.w && h === current.h) return;
      current.w = w;
      current.h = h;
      storeCells(current, new Uint8Array(w * h).fill(OCEAN));
      views.delete(current.id);
    } catch (error) {
      // keep the grid
    }
  }

  // The image's main colours per cell. Each cell takes the most common colour among 4×4 samples;
  // transparent pixels count as "none" (-1). Colours closer than MERGE are one colour.
  const SAMPLES = 4;
  const MERGE = 48;
  async function imageColors(current) {
    const image = await loadImage(imageSrc(current.imageId));
    const canvas = document.createElement("canvas");
    canvas.width = current.w * SAMPLES;
    canvas.height = current.h * SAMPLES;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const quantize = (value) => Math.min(255, Math.round(value / 16) * 16);
    const cellColor = new Int32Array(current.w * current.h);
    const counts = new Map();
    for (let j = 0; j < current.h; j += 1) {
      for (let i = 0; i < current.w; i += 1) {
        const local = new Map();
        for (let y = 0; y < SAMPLES; y += 1) {
          for (let x = 0; x < SAMPLES; x += 1) {
            const at = ((j * SAMPLES + y) * canvas.width + i * SAMPLES + x) * 4;
            const key = data[at + 3] < 128 ? -1 : (quantize(data[at]) << 16) | (quantize(data[at + 1]) << 8) | quantize(data[at + 2]);
            local.set(key, (local.get(key) || 0) + 1);
          }
        }
        let best = -1;
        let bestCount = -1;
        local.forEach((count, key) => {
          if (count > bestCount) {
            best = key;
            bestCount = count;
          }
        });
        cellColor[j * current.w + i] = best;
        counts.set(best, (counts.get(best) || 0) + 1);
      }
    }
    const rgb = (key) => [(key >> 16) & 255, (key >> 8) & 255, key & 255];
    const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // Main colours, most common first; small anti-aliasing shades join the nearest main colour.
    const total = cellColor.length;
    const groups = [];
    [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .forEach(([key, count]) => {
        if (key === -1) {
          groups.push({ key, color: null, count, members: [key] });
          return;
        }
        const color = rgb(key);
        const near = groups.find((group) => group.color && distance(group.color, color) < MERGE);
        if (near) {
          near.count += count;
          near.members.push(key);
        } else if (count / total >= 0.003 && groups.filter((group) => group.color).length < 12) {
          groups.push({ key, color, count, members: [key] });
        } else {
          const nearest = groups.filter((group) => group.color).sort((a, b) => distance(a.color, color) - distance(b.color, color))[0];
          if (nearest) {
            nearest.count += count;
            nearest.members.push(key);
          } else groups.push({ key, color, count, members: [key] });
        }
      });
    // The colour along the edge of the map is most likely the sea.
    const edge = new Map();
    for (let index = 0; index < total; index += 1) {
      const i = index % current.w;
      const j = Math.floor(index / current.w);
      if (i && j && i < current.w - 1 && j < current.h - 1) continue;
      edge.set(cellColor[index], (edge.get(cellColor[index]) || 0) + 1);
    }
    const groupOf = new Map();
    groups.forEach((group, position) => group.members.forEach((key) => groupOf.set(key, position)));
    const edgeCounts = groups.map((group) => group.members.reduce((sum, key) => sum + (edge.get(key) || 0), 0));
    const edgeGroup = edgeCounts.indexOf(Math.max(...edgeCounts));
    groups.forEach((group, position) => {
      if (!group.color || position === edgeGroup) group.biome = OCEAN;
      else {
        let best = 1;
        BIOMES.forEach((biome, code) => {
          if (code !== OCEAN && distance(biome.color, group.color) < distance(BIOMES[best].color, group.color)) best = code;
        });
        group.biome = best;
      }
    });
    return { groups, cells: Array.from(cellColor, (key) => groupOf.get(key)) };
  }

  let pendingColors = null;
  const colorsDialog = document.querySelector("#atlas-colors-dialog");

  async function askImageColors() {
    const current = sheet();
    if (!current.imageId) return;
    let found;
    try {
      found = await imageColors(current);
    } catch (error) {
      window.alert(t("imageError"));
      return;
    }
    const total = found.cells.length;
    const atlas = atlasOf();
    colorsDialog.querySelector("#atlas-colors-list").innerHTML = found.groups
      .map(
        (group, position) => `
        <label class="atlas-color-row">
          <span class="atlas-color-swatch ${group.color ? "" : "is-clear"}" ${group.color ? `style="background:rgb(${group.color.join(",")})"` : ""}></span>
          <span class="atlas-color-name">${escapeHtml(group.color ? t("imageColor", { share: Math.max(1, Math.round((group.count / total) * 100)) }) : t("imageTransparent", { share: Math.max(1, Math.round((group.count / total) * 100)) }))}</span>
          <select data-color="${position}">${BIOMES.map((biome, code) => `<option value="${code}" ${code === group.biome ? "selected" : ""}>${escapeHtml(biomeName(biome.key, atlas))}</option>`).join("")}</select>
        </label>`,
      )
      .join("");
    pendingColors = { sheetId: current.id, cells: found.cells, count: found.groups.length };
    openDialog(colorsDialog);
  }

  colorsDialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const pending = pendingColors;
    pendingColors = null;
    const choices = Array.from({ length: pending ? pending.count : 0 }, (_, position) =>
      Number(colorsDialog.querySelector(`[data-color="${position}"]`).value),
    );
    closeDialog(colorsDialog);
    const current = pending && sheetById(pending.sheetId);
    if (!current || pending.cells.length !== current.w * current.h) return;
    pushUndo(current);
    storeCells(current, Uint8Array.from(pending.cells, (group) => choices[group] ?? OCEAN));
    changed();
    renderAll(true);
  });
  colorsDialog.querySelector("[data-atlas-cancel]").addEventListener("click", () => {
    pendingColors = null;
    closeDialog(colorsDialog);
  });

  // ---------- Biome of an ecosystem ----------

  // Where an ecosystem map is pinned, on the most detailed sheet that has it: the biome under the
  // pin and the biomes within two cells (borders are drawn smooth, so a pin near one may be on
  // either side).
  function biomeFor(mapId, project = activeProject()) {
    if (!project || !project.data || !project.data.atlas) return null;
    const atlas = atlasOf(project);
    let found = null;
    [atlas.world, ...atlas.regions].forEach((current) => {
      const pin = current.pins.find((entry) => entry.mapId === mapId);
      if (!pin) return;
      const depth = depthOf(current, atlas);
      if (!found || depth > found.depth) found = { current, pin, depth };
    });
    if (!found) return null;
    const { current, pin } = found;
    const cells = cellsOf(current);
    const i = Math.min(current.w - 1, Math.max(0, Math.floor(pin.x)));
    const j = Math.min(current.h - 1, Math.max(0, Math.floor(pin.y)));
    const nearby = new Set();
    for (let y = Math.max(0, j - 2); y <= Math.min(current.h - 1, j + 2); y += 1) {
      for (let x = Math.max(0, i - 2); x <= Math.min(current.w - 1, i + 2); x += 1) nearby.add(BIOMES[cells[y * current.w + x]].key);
    }
    const key = BIOMES[cells[j * current.w + i]].key;
    const hints = hintsHere(current, atlas);
    return {
      key,
      name: biomeName(key, atlas),
      place: pathOf(current, atlas).join(" › "),
      nearby: [...nearby],
      names: { ...atlas.biomeNames },
      hintsOff: hints.on ? "" : pathOf(hints.by, atlas).join(" › "),
    };
  }

  // ---------- Terrain tools: natural shapes, mountain ranges, rivers, poles, climate ----------

  const randomSeed = () => Math.floor(Math.random() * 1e9);

  // Starts an edit of the sheet's cells; finish() stores them if any changed, else drops the undo.
  function editCells(current, change) {
    pushUndo(current);
    const cells = cellsOf(current);
    const count = change(cells);
    if (!count) {
      undoStacks.get(current.id).pop();
      return 0;
    }
    storeCells(current, cells);
    changed();
    renderAll();
    return count;
  }

  const settable = (cells, index) => !(keepWater && isWater(cells[index]));

  // A natural patch (a forest, a desert, a sea or a bay) filling about the dragged box: an ellipse
  // with a warped, noisy edge, so it does not look drawn with a ruler.
  function applyShape(rect, code = brushCode, seed = randomSeed()) {
    const current = sheet();
    const left = Math.min(rect.x0, rect.x1);
    const top = Math.min(rect.y0, rect.y1);
    const rx = Math.abs(rect.x1 - rect.x0) / 2;
    const ry = Math.abs(rect.y1 - rect.y0) / 2;
    if (rx < 1 || ry < 1) return 0;
    const cx = left + rx;
    const cy = top + ry;
    const edge = noise(seed);
    const warpA = noise(seed + 1);
    const warpB = noise(seed + 2);
    const f = 2.4 / Math.max(rx, ry); // a few bays and points around the edge, whatever the size
    return editCells(current, (cells) => {
      let count = 0;
      const j0 = Math.max(0, Math.floor(cy - ry * 1.3));
      const j1 = Math.min(current.h - 1, Math.ceil(cy + ry * 1.3));
      const i0 = Math.max(0, Math.floor(cx - rx * 1.3));
      const i1 = Math.min(current.w - 1, Math.ceil(cx + rx * 1.3));
      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          const x = i + 0.5;
          const y = j + 0.5;
          const wx = x + (warpA(x * f, y * f, 3) - 0.5) * rx * 0.5;
          const wy = y + (warpB(x * f, y * f, 3) - 0.5) * ry * 0.5;
          const d = Math.hypot((wx - cx) / rx, (wy - cy) / ry);
          if (d > 0.85 + (edge(x * f * 2, y * f * 2, 4) - 0.5) * 0.6) continue;
          const index = j * current.w + i;
          if (!settable(cells, index) || cells[index] === code) continue;
          cells[index] = code;
          count += 1;
        }
      }
      return count;
    });
  }

  // A mountain range along the dragged line: the crest wanders, the range swells and narrows and
  // tapers at both ends. Snowy peaks put ice along the crest.
  function applyRange(a, b, seed = randomSeed()) {
    const current = sheet();
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 2) return 0;
    const wobble = noise(seed);
    const swell = noise(seed + 1);
    const ux = (b.x - a.x) / length;
    const uy = (b.y - a.y) / length;
    const half = Math.max(0.8, brushSize / 2);
    const steps = Math.ceil(length / 0.5);
    const crest = [];
    for (let step = 0; step <= steps; step += 1) {
      const k = step / steps;
      const ends = Math.sin(Math.PI * k);
      const off = (wobble(k * length * 0.12, 0.5, 3) - 0.5) * Math.min(length * 0.3, 2 + half * 2) * (0.3 + 0.7 * ends);
      crest.push({
        x: a.x + ux * k * length - uy * off,
        y: a.y + uy * k * length + ux * off,
        r: half * (0.6 + 0.8 * swell(k * length * 0.2, 3.7, 3)) * (0.35 + 0.65 * Math.sqrt(ends)),
      });
    }
    return editCells(current, (cells) => {
      const near = new Float32Array(cells.length).fill(9); // distance to the crest / its radius
      crest.forEach(({ x, y, r }) => {
        for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(current.h - 1, Math.ceil(y + r)); j += 1) {
          for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(current.w - 1, Math.ceil(x + r)); i += 1) {
            const d = Math.hypot(i + 0.5 - x, j + 0.5 - y) / r;
            const index = j * current.w + i;
            if (d < near[index]) near[index] = d;
          }
        }
      });
      let count = 0;
      for (let index = 0; index < cells.length; index += 1) {
        if (near[index] > 1 || !settable(cells, index)) continue;
        const code = snowyPeaks && near[index] < 0.4 ? SNOW : MOUNTAIN;
        if (cells[index] === code) continue;
        cells[index] = code;
        count += 1;
      }
      return count;
    });
  }

  // ----- Rivers -----

  // Corner cutting (Chaikin) rounds a path of cell centres into a curve; ends stay put.
  function smoothPath(points, rounds = 2) {
    let path = points;
    for (let round = 0; round < rounds && path.length > 2; round += 1) {
      const next = [path[0]];
      for (let index = 0; index < path.length - 1; index += 1) {
        const [x0, y0] = path[index];
        const [x1, y1] = path[index + 1];
        if (index > 0) next.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25]);
        if (index < path.length - 2) next.push([x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
      }
      next.push(path[path.length - 1]);
      path = next;
    }
    return path;
  }

  // Fewer points where the path is nearly straight (Ramer–Douglas–Peucker).
  function simplifyPath(points, tolerance = 0.06) {
    if (points.length < 3) return points;
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [first, last] = stack.pop();
      const [ax, ay] = points[first];
      const [bx, by] = points[last];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      let worst = -1;
      let worstAt = -1;
      for (let index = first + 1; index < last; index += 1) {
        const [px, py] = points[index];
        const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length;
        if (d > worst) {
          worst = d;
          worstAt = index;
        }
      }
      if (worst > tolerance) {
        keep[worstAt] = 1;
        stack.push([first, worstAt], [worstAt, last]);
      }
    }
    let path = points.filter((point, index) => keep[index]);
    if (path.length > MAX_RIVER_POINTS) {
      const stride = path.length / MAX_RIVER_POINTS;
      path = Array.from({ length: MAX_RIVER_POINTS - 1 }, (unused, index) => path[Math.floor(index * stride)]).concat([path[path.length - 1]]);
    }
    return path.map(([x, y]) => [round2(x), round2(y)]);
  }

  // The cells a river's line passes through.
  function riverCells(current, rivers = current.rivers) {
    const marked = new Uint8Array(current.w * current.h);
    rivers.forEach((river) => {
      for (let index = 0; index < river.points.length - 1; index += 1) {
        const [x0, y0] = river.points[index];
        const [x1, y1] = river.points[index + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.4));
        for (let step = 0; step <= steps; step += 1) {
          const i = Math.min(current.w - 1, Math.max(0, Math.floor(x0 + ((x1 - x0) * step) / steps)));
          const j = Math.min(current.h - 1, Math.max(0, Math.floor(y0 + ((y1 - y0) * step) / steps)));
          marked[j * current.w + i] = 1;
        }
      }
    });
    return marked;
  }

  // A min-heap of cell indices by cost, for the flow field.
  function heap() {
    const items = [];
    const costs = [];
    return {
      get size() {
        return items.length;
      },
      push(item, cost) {
        let at = items.length;
        items.push(item);
        costs.push(cost);
        while (at > 0) {
          const parent = (at - 1) >> 1;
          if (costs[parent] <= costs[at]) break;
          [items[parent], items[at]] = [items[at], items[parent]];
          [costs[parent], costs[at]] = [costs[at], costs[parent]];
          at = parent;
        }
      },
      pop() {
        const top = items[0];
        const cost = costs[0];
        const lastItem = items.pop();
        const lastCost = costs.pop();
        if (items.length) {
          items[0] = lastItem;
          costs[0] = lastCost;
          let at = 0;
          for (;;) {
            const left = at * 2 + 1;
            const right = left + 1;
            let least = at;
            if (left < items.length && costs[left] < costs[least]) least = left;
            if (right < items.length && costs[right] < costs[least]) least = right;
            if (least === at) break;
            [items[least], items[at]] = [items[at], items[least]];
            [costs[least], costs[at]] = [costs[at], costs[least]];
            at = least;
          }
        }
        return { item: top, cost };
      },
    };
  }

  // Where water goes from every land cell: the cheapest way to the sea, a lake or a river already
  // drawn (it then joins as a tributary). Crossing mountains costs more, so rivers leave ranges
  // through the lower ground, and a little noise makes them meander. Worked out from the water
  // outward, lowest cost first, like a least-cost flow routing (README, "World map").
  function flowField(current, cells, seed) {
    const { w, h } = current;
    const onRiver = riverCells(current);
    const target = new Uint8Array(w * h);
    const cost = new Float32Array(w * h).fill(Infinity);
    const next = new Int32Array(w * h).fill(-1);
    const meander = noise(seed);
    const queue = heap();
    for (let index = 0; index < cells.length; index += 1) {
      if (isWater(cells[index]) || onRiver[index]) {
        target[index] = isWater(cells[index]) ? 1 : 2;
        cost[index] = 0;
        queue.push(index, 0);
      }
    }
    while (queue.size) {
      const { item: index, cost: at } = queue.pop();
      if (at > cost[index]) continue;
      const i = index % w;
      const j = (index - i) / w;
      for (let dj = -1; dj <= 1; dj += 1) {
        for (let di = -1; di <= 1; di += 1) {
          if (!di && !dj) continue;
          const x = i + di;
          const y = j + dj;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const other = y * w + x;
          if (target[other]) continue;
          const code = cells[other];
          const rough = 1 + (code === MOUNTAIN ? 3 : code === CODE.ice || code === SNOW ? 2 : 0) + meander(x * 0.3, y * 0.3, 2) * 0.9;
          const total = at + rough * (di && dj ? Math.SQRT2 : 1);
          if (total < cost[other]) {
            cost[other] = total;
            next[other] = index;
            queue.push(other, total);
          }
        }
      }
    }
    return { target, next };
  }

  // The river from a source point to where its water ends, as smooth points; null if there is
  // no way to water or the source is in water.
  function riverFrom(current, cells, field, point, seed) {
    const { w } = current;
    let index = Math.floor(point.y) * w + Math.floor(point.x);
    if (field.target[index] || field.next[index] < 0) return null;
    const path = [[point.x, point.y]];
    const wiggle = noise(seed + 7);
    while (!field.target[index]) {
      index = field.next[index];
      if (index < 0) return null;
      const i = index % w;
      const j = (index - i) / w;
      path.push([i + 0.5 + (wiggle(i * 0.3, j * 0.3, 2) - 0.5) * 0.8, j + 0.5 + (wiggle(j * 0.3 + 40, i * 0.3, 2) - 0.5) * 0.8]);
    }
    // A tributary meets the river it joins exactly.
    if (field.target[index] === 2) {
      let best = null;
      let bestDistance = Infinity;
      const [ex, ey] = path[path.length - 1];
      current.rivers.forEach((river) =>
        river.points.forEach(([x, y]) => {
          const d = Math.hypot(x - ex, y - ey);
          if (d < bestDistance) {
            bestDistance = d;
            best = [x, y];
          }
        }),
      );
      if (best && bestDistance < 2) path[path.length - 1] = best;
    }
    if (path.length < 3) return null;
    // Every other cell, so the grid's stair steps round off into bends.
    const sparse = path.filter((point, at) => at === 0 || at === path.length - 1 || at % 2 === 0);
    return simplifyPath(smoothPath(sparse, 3));
  }

  const hasWater = (current, cells) => current.rivers.length > 0 || cells.some(isWater);

  function addRiver(current, points, width) {
    current.rivers.push({ id: createId(), points, width: round2(width) });
  }

  // Auto mode: a click on land sends a river from there to the nearest water by the easiest way.
  function riverFromClick(point, seed = randomSeed()) {
    const current = sheet();
    const cells = cellsOf(current);
    if (!hasWater(current, cells)) {
      window.alert(t("noWaterForRiver"));
      return false;
    }
    if (current.rivers.length >= MAX_RIVERS) return false;
    const points = riverFrom(current, cells, flowField(current, cells, seed), point, seed);
    if (!points) {
      window.alert(t("noRiverPath"));
      return false;
    }
    pushUndo(current);
    addRiver(current, points, riverWidth * 0.3);
    changed();
    renderAll();
    return true;
  }

  // Several rivers springing from the edges of mountain ranges (or, without mountains, from the
  // land farthest from the sea), spread apart. Later ones may join earlier ones.
  function riversFromMountains(seed = randomSeed()) {
    const current = sheet();
    const { w, h } = current;
    const cells = cellsOf(current);
    if (!hasWater(current, cells)) {
      window.alert(t("noWaterForRiver"));
      return 0;
    }
    const rand = random(seed);
    const onRiver = riverCells(current);
    const land = (index) => !isWater(cells[index]) && !onRiver[index];
    const inland = coastDistance(cells.map((code) => (isWater(code) ? 1 : OCEAN)), w, h, 40);
    const sources = [];
    for (let index = 0; index < cells.length; index += 1) {
      if (cells[index] !== MOUNTAIN || onRiver[index]) continue;
      const i = index % w;
      const edge = [i > 0 ? index - 1 : -1, i < w - 1 ? index + 1 : -1, index - w, index + w].some(
        (other) => other >= 0 && other < cells.length && cells[other] !== MOUNTAIN && cells[other] !== CODE.ice && cells[other] !== SNOW && land(other),
      );
      if (edge) sources.push(index);
    }
    if (!sources.length) {
      for (let index = 0; index < cells.length; index += 1) if (land(index) && inland[index] >= 4) sources.push(index);
    }
    if (!sources.length) {
      window.alert(t("noRiverSources"));
      return 0;
    }
    // Far from the sea first (long rivers), with some chance, then keep sources `spacing` apart.
    const score = new Map(sources.map((index) => [index, inland[index] + rand() * 6]));
    sources.sort((a, b) => score.get(b) - score.get(a));
    const spacing = Math.max(6, (w + h) / 14);
    const wanted = Math.max(2, Math.round((w + h) / 50));
    const chosen = [];
    sources.forEach((index) => {
      if (chosen.length >= wanted) return;
      const x = index % w;
      const y = (index - x) / w;
      if (chosen.every(([cx, cy]) => Math.hypot(cx - x, cy - y) >= spacing)) chosen.push([x, y]);
    });
    pushUndo(current);
    let count = 0;
    chosen.forEach(([x, y], position) => {
      if (current.rivers.length >= MAX_RIVERS) return;
      const field = flowField(current, cells, seed + position);
      const points = riverFrom(current, cells, field, { x: x + 0.5, y: y + 0.5 }, seed + position);
      if (!points || points.length < 3) return;
      addRiver(current, points, riverWidth * 0.3);
      count += 1;
    });
    if (!count) {
      undoStacks.get(current.id).pop();
      window.alert(t("noRiverPath"));
      return 0;
    }
    changed();
    renderAll();
    return count;
  }

  // Draw mode: the dragged line, rounded. Drawn from the source to the mouth.
  function riverFromDrawing(points) {
    const current = sheet();
    let length = 0;
    for (let index = 1; index < points.length; index += 1) length += Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]);
    if (points.length < 2 || length < 1 || current.rivers.length >= MAX_RIVERS) return false;
    pushUndo(current);
    addRiver(current, simplifyPath(smoothPath(points, 2), 0.04), riverWidth * 0.3);
    changed();
    renderAll();
    return true;
  }

  // The part of a segment inside a box (Liang–Barsky), or null.
  function clipSegment([x0, y0], [x1, y1], box) {
    let t0 = 0;
    let t1 = 1;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const checks = [
      [-dx, x0 - box.x],
      [dx, box.x + box.w - x0],
      [-dy, y0 - box.y],
      [dy, box.y + box.h - y0],
    ];
    for (const [p, q] of checks) {
      if (p === 0) {
        if (q < 0) return null;
      } else {
        const r = q / p;
        if (p < 0) t0 = Math.max(t0, r);
        else t1 = Math.min(t1, r);
        if (t0 > t1) return null;
      }
    }
    return [
      [x0 + dx * t0, y0 + dy * t0],
      [x0 + dx * t1, y0 + dy * t1],
    ];
  }

  // The parent's rivers inside a new region, in the region's cells, a little wider as it is larger.
  function clipRivers(rivers, bounds, w, h) {
    const k = w / bounds.w;
    const toRegion = ([x, y]) => [round2(((x - bounds.x) / bounds.w) * w), round2(((y - bounds.y) / bounds.h) * h)];
    const result = [];
    rivers.forEach((river) => {
      let run = [];
      const flush = () => {
        if (run.length >= 2) result.push({ id: createId(), points: simplifyPath(run.map(toRegion), 0.02), width: round2(Math.min(2.5, Math.max(river.width, river.width * k * 0.35))) });
        run = [];
      };
      for (let index = 0; index < river.points.length - 1; index += 1) {
        const p = river.points[index];
        const q = river.points[index + 1];
        const part = clipSegment(p, q, bounds);
        if (!part) {
          flush();
          continue;
        }
        const last = run[run.length - 1];
        if (!last || Math.hypot(last[0] - part[0][0], last[1] - part[0][1]) > 1e-6) {
          flush();
          run.push(part[0]);
        }
        run.push(part[1]);
        if (part[1][0] !== q[0] || part[1][1] !== q[1]) flush();
      }
      flush();
    });
    return result;
  }

  // ----- Poles and climate -----

  // Ice caps on the land at the top and bottom of the world, with a ragged edge, and a band of
  // tundra next to them. The sea stays open; sea ice is painted in regions (the Sea ice tool).
  function addPoles(seed = randomSeed()) {
    const current = sheet();
    if (current.id !== "world") return 0;
    const { w, h } = current;
    const edge = noise(seed);
    const band = noise(seed + 1);
    return editCells(current, (cells) => {
      let count = 0;
      const set = (index, code) => {
        if (cells[index] === code) return;
        cells[index] = code;
        count += 1;
      };
      for (let i = 0; i < w; i += 1) {
        [0, 1].forEach((side) => {
          const cap = h * (0.04 + 0.06 * edge(i * 0.05, side * 7.3, 4));
          const tundra = cap + h * (0.03 + 0.05 * band(i * 0.05, side * 7.3, 3));
          for (let depth = 0; depth < tundra && depth < h / 2; depth += 1) {
            const j = side ? h - 1 - depth : depth;
            const index = j * w + i;
            if (isWater(cells[index])) continue; // the polar sea stays open on the world map
            if (depth < cap) set(index, CODE.ice);
            else if (cells[index] !== MOUNTAIN && cells[index] !== CODE.ice && cells[index] !== SNOW) set(index, CODE.tundra);
          }
        });
      }
      return count;
    });
  }

  // How a sheet's cells sit on the world: world x = x0 + x * sx (and y), through the regions'
  // bounds, so a region knows its latitude.
  function onWorld(current, atlas = atlasOf()) {
    let x0 = 0;
    let y0 = 0;
    let sx = 1;
    let sy = 1;
    let at = current;
    while (at.id !== "world" && at.bounds) {
      const k = at.bounds.w / at.w;
      const l = at.bounds.h / at.h;
      x0 = at.bounds.x + x0 * k;
      y0 = at.bounds.y + y0 * l;
      sx *= k;
      sy *= l;
      at = parentOf(at, atlas);
      if (!at) break;
    }
    return { x0, y0, sx, sy };
  }

  // Land biomes worked out again from the climate: temperature from latitude (the middle of the
  // world is the equator), cooler next to mountains; moisture from noise, wetter near the sea;
  // wetlands by lakes and rivers; mangroves on warm wet coasts. Seas, lakes and mountains stay.
  function climateBiomes(seed = randomSeed()) {
    const current = sheet();
    const atlas = atlasOf();
    const { w, h } = current;
    const world = atlas.world;
    const place = onWorld(current, atlas);
    const aspect = world.w / world.h;
    const moistNoise = noise(seed);
    const tempNoise = noise(seed + 1);
    const detail = noise(seed + 2);
    return editCells(current, (cells) => {
      const fromWater = coastDistance(cells.map((code) => (isWater(code) ? 1 : OCEAN)), w, h, 12);
      const fromSea = coastDistance(cells.map((code) => (code === OCEAN ? 1 : OCEAN)), w, h, 4);
      const high = highGround(cells, w, h);
      const fromMountain = coastDistance(high.map((on) => (on ? 1 : OCEAN)), w, h, 5);
      // How far inside the mountains a cell is: a stand-in for height, as the map has none.
      const depth = coastDistance(high.map((on) => (on ? OCEAN : 1)), w, h, 8);
      const onRiver = riverCells(current);
      const fresh = coastDistance(cells.map((code, index) => (code === LAKE || onRiver[index] ? 1 : OCEAN)), w, h, 4);
      // Rain shadow: land downwind of mountains is drier, the slopes facing the wind wetter. The wind
      // of each row follows its latitude (windBand); "reach" is about ten world cells.
      const reach = Math.max(4, Math.min(80, Math.round(10 / place.sx)));
      const shadow = new Float32Array(cells.length);
      const windward = new Uint8Array(cells.length);
      for (let j = 0; j < h; j += 1) {
        const fromEast = windBand(latitudeOf(current, j + 0.5, atlas)) !== "westerly";
        // Downwind: from the side the wind comes from.
        let since = Infinity;
        for (let step = 0; step < w; step += 1) {
          const i = fromEast ? w - 1 - step : step;
          const index = j * w + i;
          if (high[index]) since = 0;
          else {
            since += 1;
            if (since <= reach) shadow[index] = 1 - (since - 1) / reach;
          }
        }
        // Upwind: the slopes before a range.
        let until = Infinity;
        for (let step = 0; step < w; step += 1) {
          const i = fromEast ? step : w - 1 - step;
          const index = j * w + i;
          if (high[index]) until = 0;
          else {
            until += 1;
            if (until <= reach / 3) windward[index] = 1;
          }
        }
      }
      let count = 0;
      for (let index = 0; index < cells.length; index += 1) {
        const code = cells[index];
        if (isWater(code)) continue;
        const i = index % w;
        const j = (index - i) / w;
        const wx = (place.x0 + (i + 0.5) * place.sx) / world.w;
        const wy = (place.y0 + (j + 0.5) * place.sy) / world.h;
        if (high[index]) {
          // Snow above the snow line: it lies lower toward the poles and on wetter ranges, so cold or
          // wet ranges are white to their foot and warm ones only on their widest crests.
          const latitudeWarmth = 1 - Math.abs(wy - 0.5) * 2.1 + (tempNoise(wx * 3 * aspect, wy * 3, 3) - 0.5) * 0.18;
          const wet = moistNoise(wx * 2.6 * aspect, wy * 2.6, 3) * 1.25 - 0.14 - shadow[index] * 0.32;
          const snowLine = 1 + (latitudeWarmth - 0.25) * 14 - (wet - 0.5) * 2;
          const next = depth[index] >= snowLine ? SNOW : MOUNTAIN;
          if (next !== code) {
            cells[index] = next;
            count += 1;
          }
          continue;
        }
        const temperature =
          1 - Math.abs(wy - 0.5) * 2.1 - (fromMountain[index] <= 2 ? 0.12 : fromMountain[index] <= 4 ? 0.06 : 0) + (tempNoise(wx * 3 * aspect, wy * 3, 3) - 0.5) * 0.18;
        const moisture = Math.min(
          1,
          moistNoise(wx * 2.6 * aspect, wy * 2.6, 3) * 1.25 +
            Math.max(0, 0.22 - fromWater[index] * 0.025) -
            0.14 +
            (detail(i * 0.08, j * 0.08, 3) - 0.5) * 0.12 -
            shadow[index] * 0.32 +
            windward[index] * 0.08,
        );
        const biome = CODE[climateBiome(temperature, moisture, fresh[index] <= 2, fromSea[index] <= 1)];
        if (biome === code) continue;
        cells[index] = biome;
        count += 1;
      }
      return count;
    });
  }

  // Mountains and the snow lying on them (a snowfield touching mountains, or snow inside a range).
  // Snow painted on the plain is not high ground.
  function highGround(cells, w, h) {
    const high = new Uint8Array(cells.length);
    const queue = [];
    cells.forEach((code, index) => {
      if (code === MOUNTAIN) {
        high[index] = 1;
        queue.push(index);
      }
    });
    for (let head = 0; head < queue.length; head += 1) {
      const index = queue[head];
      const i = index % w;
      [i > 0 ? index - 1 : -1, i < w - 1 ? index + 1 : -1, index - w, index + w].forEach((other) => {
        if (other < 0 || other >= cells.length || high[other] || cells[other] !== SNOW) return;
        high[other] = 1;
        queue.push(other);
      });
    }
    return high;
  }

  // ---------- Symbols ----------

  // Landmarks placed on a map, drawn in ink like the illustrated styles (24×24 icons). The outline
  // takes the ink colour (currentColor); the fills are fixed.
  const SYMBOLS = {
    volcano: '<path d="M2 21 9 8h6l7 13Z" fill="#8c7d6c"/><path d="M9 8l2 4 2-3 2-1" fill="#d9542b"/><path d="M10 6c-1-2 1-3 0-5M14 6c1-2-1-3 0-5"/>',
    geyser: '<path d="M3 21q9-6 18 0Z" fill="#b9a98a"/><path d="M12 17V7M9 10q3-8 6 0" stroke="#3f7fb0" stroke-width="1.8"/>',
    hotSpring: '<ellipse cx="12" cy="18" rx="8.5" ry="3.5" fill="#7cc4c0"/><path d="M8 13c-2-3 2-4 0-7M12 13c-2-3 2-4 0-7M16 13c-2-3 2-4 0-7"/>',
    cave: '<path d="M2 21Q4 6 12 5q8 1 10 16Z" fill="#9a8c78"/><path d="M8 21q0-9 4-9t4 9Z" fill="#2b241c"/>',
    waterfall: '<path d="M3 4h10v17H3Z" fill="#9a8c78"/><path d="M13 5q2 1 2 5v10" stroke="#3f7fb0" stroke-width="2.4"/><path d="M11 21q5-4 11 0Z" fill="#9fd0e6"/>',
    reef: '<path d="M3 21h18"/><path d="M12 21v-8m0 2-4-4V8m4 6 4-4V7M8 11 6 9m10 1 2-2" stroke="#d8604f" stroke-width="2"/>',
    giantTree: '<path d="M10.5 21v-8h3v8Z" fill="#6b4a2e"/><circle cx="12" cy="9" r="7" fill="#3f8a4a"/><path d="M8 9q4 3 8 0"/>',
    oasis: '<ellipse cx="12" cy="19" rx="9" ry="2.6" fill="#6cb6d6"/><path d="M12 18q-1-7 0-11"/><path d="M12 7Q7 5 4 9m8-2q5-2 8 2M12 7Q9 3 6 4m6 3q3-4 6-3" stroke="#3f8a4a" stroke-width="1.8"/>',
    crater: '<ellipse cx="12" cy="14" rx="9.5" ry="6" fill="#c9b893"/><ellipse cx="12" cy="14.6" rx="5.6" ry="3.3" fill="#8f7d5e"/>',
    nest: '<path d="M3 14q9 10 18 0Z" fill="#a9824f"/><path d="M5 16l3-1m11 1-3-1"/><ellipse cx="9.5" cy="12.6" rx="2.3" ry="2.9" fill="#f2ead8"/><ellipse cx="14.5" cy="12.6" rx="2.3" ry="2.9" fill="#f2ead8"/>',
    fossil: '<path d="M7 8.5 17 15.5" stroke-width="3.6"/><path d="M7 8.5 17 15.5" stroke="#efe6cf" stroke-width="2"/><circle cx="5.5" cy="6.5" r="2" fill="#efe6cf"/><circle cx="8" cy="5.6" r="1.8" fill="#efe6cf"/><circle cx="18.5" cy="17.5" r="2" fill="#efe6cf"/><circle cx="16" cy="18.4" r="1.8" fill="#efe6cf"/>',
    spring: '<path d="M12 3q6 8 6 12a6 6 0 0 1-12 0q0-4 6-12Z" fill="#7fbfe0"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/>',
    hydrothermalVent: '<path d="M3 21h18"/><path d="M9 21l1.5-9h3L15 21Z" fill="#7a6a58"/><path d="M12 11c-2-2 1-3-1-5s1-3 0-5" stroke="#3b3631" stroke-width="2.2"/>',
    sinkhole: '<ellipse cx="12" cy="14" rx="10" ry="6" fill="#b8a888"/><ellipse cx="12" cy="14.5" rx="6.5" ry="3.8" fill="#2f4f5c"/><path d="M6.5 13q1 2.5 0 3.5M17.5 13q-1 2.5 0 3.5"/>',
    colony: '<path d="M4 21q2-14 5-16q2-2 3 1q1-3 3-1q3 3 5 16Z" fill="#b98a5a"/><circle cx="10" cy="14" r="1" fill="currentColor"/><circle cx="14" cy="10.5" r="1" fill="currentColor"/><circle cx="13.5" cy="17" r="1" fill="currentColor"/>',
    iceberg: '<path d="M2 15h20"/><path d="M5 15l3-7 3 2 3-6 4 11Z" fill="#f4f9fb"/><path d="M6 15l2 5h9l2-5" fill="#a9d3e6" stroke-dasharray="1.6 1.6"/>',
    tarPit: '<ellipse cx="12" cy="17" rx="9.5" ry="4" fill="#1f1b18"/><circle cx="8.5" cy="16" r="1.2" fill="#6a645c" stroke="none"/><circle cx="15.5" cy="18" r="1" fill="#6a645c" stroke="none"/><path d="M14 15.5 17 8m-1.5-.5L18 8.5"/>',
    kelp: '<path d="M3 21h18"/><path d="M8 21q-3-6 0-10t0-9M13 21q3-6 0-10t1-8M17 21q-2-4 0-7" stroke="#5a7a2a" stroke-width="1.8"/><ellipse cx="7.3" cy="9" rx="1.4" ry="2.2" fill="#7a9a3a"/><ellipse cx="14" cy="7" rx="1.4" ry="2.2" fill="#7a9a3a"/>',
  };
  const SYMBOL_KINDS = Object.keys(SYMBOLS);

  // Icons the project's author uploaded: atlas.customSymbols [{ id, name, imageId }], placed as
  // kind "custom:<id>".
  const CUSTOM = "custom:";
  const MAX_CUSTOM_SYMBOLS = 200;
  const CUSTOM_ICON_SIDE = 256;
  const customOf = (kind, atlas = atlasOf()) =>
    typeof kind === "string" && kind.startsWith(CUSTOM) ? atlas.customSymbols.find((icon) => icon.id === kind.slice(CUSTOM.length)) || null : null;
  const symbolName = (kind, atlas = atlasOf()) => {
    const custom = customOf(kind, atlas);
    return custom ? custom.name : t(`sym_${kind}`);
  };

  function symbolSvg(kind) {
    const custom = customOf(kind);
    if (custom) return `<img src="${escapeHtml(imageSrc(custom.imageId))}" alt="" draggable="false" />`;
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${SYMBOLS[kind] || ""}</g></svg>`;
  }

  const symbolStyle = (symbol) =>
    `left:${symbol.x * PX}px;top:${symbol.y * PX}px;width:${symbol.size * PX}px;height:${symbol.size * PX}px;transform:translate(-50%,-50%) rotate(${symbol.rotate || 0}deg)${symbol.flip ? " scaleX(-1)" : ""}`;

  // A new symbol takes the panel's kind, size, turn and mirroring, and is selected, so it can be
  // adjusted right away.
  function placeSymbol(point) {
    const current = sheet();
    pushUndo(current);
    const symbol = { id: createId(), x: round2(point.x), y: round2(point.y), kind: symbolKind, size: symbolSize, rotate: symbolRotate, flip: symbolFlip };
    current.symbols.push(symbol);
    selectedSymbol = symbol.id;
    changed();
    renderAll();
  }

  // Leaving the Symbol tool lets go of the selected symbol (and its mark on the map).
  function setTool(next) {
    tool = next;
    if (tool !== "symbol" && selectedSymbol) {
      selectedSymbol = null;
      renderAll();
    } else renderToolbar();
  }

  const chosenSymbol = (current = sheet()) => (tool === "symbol" && selectedSymbol ? current.symbols.find((symbol) => symbol.id === selectedSymbol) || null : null);

  function selectSymbol(symbol) {
    selectedSymbol = symbol ? symbol.id : null;
    if (symbol) {
      symbolSize = symbol.size;
      symbolRotate = symbol.rotate || 0;
      symbolFlip = !!symbol.flip;
    }
    renderAll();
  }

  // The panel's sliders change the selected symbol as they move: one undo step per drag.
  let symbolEditUndone = false;
  function editChosenSymbol(change) {
    const current = sheet();
    const symbol = chosenSymbol(current);
    if (!symbol) return;
    if (!symbolEditUndone) {
      pushUndo(current);
      symbolEditUndone = true;
    }
    change(symbol);
    const element = overlay.querySelector(`[data-symbol="${CSS.escape(symbol.id)}"]`);
    if (element) element.setAttribute("style", `${symbolStyle(symbol)};color:${element.style.color}`);
    clearTimeout(editChosenSymbol.timer);
    editChosenSymbol.timer = setTimeout(changed, 400);
  }

  async function uploadCustomSymbol(file) {
    const atlas = atlasOf();
    if (atlas.customSymbols.length >= MAX_CUSTOM_SYMBOLS) {
      window.alert(t("tooManyIcons", { count: MAX_CUSTOM_SYMBOLS }));
      return;
    }
    let src;
    try {
      src = await ImageTools.compress(file, CUSTOM_ICON_SIDE);
    } catch (error) {
      window.alert(t("imageError"));
      return;
    }
    const suggested = String(file.name || "").replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 40);
    askName({ title: t("newIconTitle"), label: t("iconName"), value: suggested, button: t("add") }, (name) => {
      const icon = { id: createId(), name: name.slice(0, 40), imageId: addImage(src) };
      atlasOf().customSymbols.push(icon);
      symbolKind = CUSTOM + icon.id;
      changed();
      renderToolbar();
    });
  }

  function renameCustomSymbol() {
    const icon = customOf(symbolKind);
    if (!icon) return;
    askName({ title: t("renameIcon"), label: t("iconName"), value: icon.name, button: t("save") }, (name) => {
      icon.name = name.slice(0, 40);
      changed();
      renderAll();
    });
  }

  // Removes the icon from the project, and every symbol made with it on every map.
  function removeCustomSymbol() {
    const atlas = atlasOf();
    const icon = customOf(symbolKind, atlas);
    if (!icon) return;
    const kind = CUSTOM + icon.id;
    const placed = [atlas.world, ...atlas.regions].reduce((total, current) => total + current.symbols.filter((symbol) => symbol.kind === kind).length, 0);
    if (!window.confirm(t("removeIconConfirm", { name: icon.name, count: placed }))) return;
    pushUndo(sheet());
    [atlas.world, ...atlas.regions].forEach((current) => {
      current.symbols = current.symbols.filter((symbol) => symbol.kind !== kind);
    });
    atlas.customSymbols = atlas.customSymbols.filter((entry) => entry.id !== icon.id);
    symbolKind = SYMBOL_KINDS[0];
    changed();
    renderAll();
  }

  // Images the atlas of a project's data uses (map images and uploaded icons), so the app does not
  // clean them away.
  function usedImages(data) {
    const atlas = data && data.atlas;
    if (!atlas || typeof atlas !== "object") return [];
    const ids = [];
    [atlas.world, ...(Array.isArray(atlas.regions) ? atlas.regions : [])].forEach((current) => current && current.imageId && ids.push(current.imageId));
    (Array.isArray(atlas.customSymbols) ? atlas.customSymbols : []).forEach((icon) => icon && icon.imageId && ids.push(icon.imageId));
    return ids;
  }

  // ---------- Pointer ----------

  function startGesture(event) {
    if (event.button !== 0 && event.button !== 1) return;
    if (gesture) return;
    const current = sheet();
    const target = event.target;
    const point = toCell(event.clientX, event.clientY);
    if (event.button === 0 && target.closest("[data-rename-biome], [data-legend-toggle]")) return; // a click on the legend
    const panning = event.button === 1 || tool === "move" || event.target.closest(".atlas-legend");
    event.preventDefault();
    viewport.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY };
    const view = viewOf();
    const state = { moved: false, startView: { ...view }, start, point, target, pointerId: event.pointerId };

    const symbolEl = target.closest(".atlas-symbol");
    if (symbolEl && tool === "symbol") {
      const symbol = current.symbols.find((entry) => entry.id === symbolEl.dataset.symbol);
      if (symbol) {
        gesture = { kind: "symbol", symbol, offset: { x: symbol.x - point.x, y: symbol.y - point.y }, ...state, undone: false };
        return;
      }
    }
    const labelEl = target.closest(".atlas-label");
    if (labelEl && tool === "label") {
      const label = current.labels.find((entry) => entry.id === labelEl.dataset.label);
      if (label) {
        gesture = { kind: "label", label, offset: { x: label.x - point.x, y: label.y - point.y }, ...state, undone: false };
        return;
      }
    }
    if (panning) {
      gesture = { kind: "pan", ...state };
      viewEl.classList.add("is-panning");
      return;
    }
    if ((tool === "paint" || tool === "seaice") && inside(current, point)) {
      pushUndo(current);
      const cells = cellsOf(current);
      const picking = event.altKey && tool === "paint";
      const code = picking ? cells[Math.floor(point.y) * current.w + Math.floor(point.x)] : tool === "seaice" ? CODE.ice : brushCode;
      // Sea ice goes on water only.
      const allow = tool === "seaice" ? (all, index) => isWater(all[index]) : settable;
      if (picking) {
        brushCode = code;
        renderToolbar();
        viewport.releasePointerCapture(event.pointerId);
        undoStacks.get(current.id).pop();
        return;
      }
      gesture = { kind: "paint", cells, last: point, code, allow, ...state };
      const box = paintAt(current, cells, point.x, point.y, code, allow);
      drawRect(current, cells, box.x0 - 7, box.y0 - 7, box.x1 + 7, box.y1 + 7);
      return;
    }
    if (tool === "shape" && inside(current, point)) {
      const preview = document.createElement("div");
      preview.className = "atlas-shape-preview";
      overlay.appendChild(preview);
      gesture = { kind: "shape", rect: { x0: point.x, y0: point.y, x1: point.x, y1: point.y }, preview, ...state };
      return;
    }
    if (tool === "range" && inside(current, point)) {
      gesture = { kind: "range", from: point, to: point, preview: previewLine(current), ...state };
      return;
    }
    if (tool === "river" && riverMode === "draw" && inside(current, point)) {
      gesture = { kind: "river", points: [[point.x, point.y]], preview: previewLine(current), ...state };
      return;
    }
    if (tool === "region" && inside(current, point)) {
      const preview = document.createElement("div");
      preview.className = "atlas-region-preview";
      overlay.appendChild(preview);
      gesture = { kind: "region", rect: { x0: point.x, y0: point.y, x1: point.x, y1: point.y }, preview, ...state };
      return;
    }
    gesture = { kind: "click", ...state };
  }

  function moveGesture(event) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = event.clientX - gesture.start.x;
    const dy = event.clientY - gesture.start.y;
    if (!gesture.moved && Math.hypot(dx, dy) >= 4) gesture.moved = true;
    const current = sheet();
    const point = toCell(event.clientX, event.clientY);
    if (gesture.kind === "pan" && gesture.moved) {
      const view = viewOf();
      view.x = gesture.startView.x + dx;
      view.y = gesture.startView.y + dy;
      applyView();
    } else if (gesture.kind === "label" && gesture.moved) {
      if (!gesture.undone) {
        pushUndo(current);
        gesture.undone = true;
      }
      gesture.label.x = Math.min(current.w, Math.max(0, point.x + gesture.offset.x));
      gesture.label.y = Math.min(current.h, Math.max(0, point.y + gesture.offset.y));
      const element = overlay.querySelector(`[data-label="${CSS.escape(gesture.label.id)}"]`);
      if (element) {
        element.style.left = `${gesture.label.x * PX}px`;
        element.style.top = `${gesture.label.y * PX}px`;
      }
    } else if (gesture.kind === "paint") {
      const steps = Math.max(1, Math.ceil(Math.hypot(point.x - gesture.last.x, point.y - gesture.last.y) / Math.max(0.5, brushSize / 3)));
      let box = null;
      for (let step = 1; step <= steps; step += 1) {
        const x = gesture.last.x + ((point.x - gesture.last.x) * step) / steps;
        const y = gesture.last.y + ((point.y - gesture.last.y) * step) / steps;
        const part = paintAt(current, gesture.cells, x, y, gesture.code, gesture.allow);
        box = box ? { x0: Math.min(box.x0, part.x0), y0: Math.min(box.y0, part.y0), x1: Math.max(box.x1, part.x1), y1: Math.max(box.y1, part.y1) } : part;
      }
      gesture.last = point;
      drawRect(current, gesture.cells, box.x0 - 7, box.y0 - 7, box.x1 + 7, box.y1 + 7);
    } else if (gesture.kind === "symbol" && gesture.moved) {
      if (!gesture.undone) {
        pushUndo(current);
        gesture.undone = true;
      }
      gesture.symbol.x = round2(Math.min(current.w, Math.max(0, point.x + gesture.offset.x)));
      gesture.symbol.y = round2(Math.min(current.h, Math.max(0, point.y + gesture.offset.y)));
      const element = overlay.querySelector(`[data-symbol="${CSS.escape(gesture.symbol.id)}"]`);
      if (element) {
        element.style.left = `${gesture.symbol.x * PX}px`;
        element.style.top = `${gesture.symbol.y * PX}px`;
      }
    } else if (gesture.kind === "range") {
      gesture.to = { x: Math.min(current.w, Math.max(0, point.x)), y: Math.min(current.h, Math.max(0, point.y)) };
      gesture.preview.firstElementChild.setAttribute("points", `${gesture.from.x},${gesture.from.y} ${gesture.to.x},${gesture.to.y}`);
    } else if (gesture.kind === "river") {
      const [lx, ly] = gesture.points[gesture.points.length - 1];
      const x = Math.min(current.w, Math.max(0, point.x));
      const y = Math.min(current.h, Math.max(0, point.y));
      if (Math.hypot(x - lx, y - ly) >= 0.35) {
        gesture.points.push([x, y]);
        gesture.preview.firstElementChild.setAttribute("points", gesture.points.map((p) => p.join(",")).join(" "));
      }
    } else if (gesture.kind === "region" || gesture.kind === "shape") {
      gesture.rect.x1 = Math.min(current.w, Math.max(0, point.x));
      gesture.rect.y1 = Math.min(current.h, Math.max(0, point.y));
      const { x0, y0, x1, y1 } = gesture.rect;
      Object.assign(gesture.preview.style, {
        left: `${Math.min(x0, x1) * PX}px`,
        top: `${Math.min(y0, y1) * PX}px`,
        width: `${Math.abs(x1 - x0) * PX}px`,
        height: `${Math.abs(y1 - y0) * PX}px`,
      });
    }
  }

  function endGesture(event) {
    if (!gesture || (event && event.pointerId !== gesture.pointerId)) return;
    const done = gesture;
    gesture = null;
    viewEl.classList.remove("is-panning");
    const current = sheet();
    if (done.kind === "paint") {
      storeCells(current, done.cells);
      drawn = drawKey(current);
      changed();
      renderLegend();
      renderToolbar();
      return;
    }
    if (done.kind === "symbol") {
      if (done.moved) changed();
      if (done.moved && selectedSymbol === done.symbol.id) return;
      selectSymbol(done.symbol); // a click (or a drag) picks the symbol for the panel
      return;
    }
    if (done.kind === "label") {
      if (done.moved) {
        changed();
        return;
      }
      // Pointer capture hides the label from "dblclick", so two quick clicks are counted here.
      const now = Date.now();
      if (lastLabelClick.id === done.label.id && now - lastLabelClick.at < 450) {
        lastLabelClick = { id: "", at: 0 };
        editLabel(done.label);
      } else {
        lastLabelClick = { id: done.label.id, at: now };
      }
      return;
    }
    if (done.kind === "region") {
      done.preview.remove();
      createRegion(done.rect);
      return;
    }
    if (done.kind === "shape") {
      done.preview.remove();
      applyShape(done.rect);
      return;
    }
    if (done.kind === "range") {
      done.preview.remove();
      applyRange(done.from, done.to);
      return;
    }
    if (done.kind === "river") {
      done.preview.remove();
      riverFromDrawing(done.points);
      return;
    }
    if (done.moved || !event || event.type !== "pointerup") return;
    // A click.
    const regionEl = done.target.closest(".atlas-region");
    const pinEl = done.target.closest(".atlas-pin");
    if (pinEl && tool !== "pin") {
      const pin = current.pins.find((entry) => entry.id === pinEl.dataset.pin);
      if (pin) openEcosystem(pin.mapId);
      return;
    }
    if (regionEl && done.kind === "pan") {
      showSheet(regionEl.dataset.region);
      return;
    }
    if (!inside(current, done.point)) return;
    if (tool === "fill") {
      pushUndo(current);
      const cells = cellsOf(current);
      if (fillAt(current, cells, done.point.x, done.point.y, brushCode)) {
        storeCells(current, cells);
        changed();
        renderAll();
      } else {
        undoStacks.get(current.id).pop();
      }
    } else if (tool === "label" && !done.target.closest(".atlas-label")) {
      addLabel(done.point);
    } else if (tool === "pin") {
      askPin(done.point);
    } else if (tool === "river" && riverMode === "auto") {
      riverFromClick(done.point);
    } else if (tool === "symbol") {
      placeSymbol(done.point);
    }
  }

  // ---------- Opening ----------

  function showSheet(id) {
    sheetId = id;
    renderAll(true);
  }

  function setOpen(value) {
    if (value && !open) shellHadHiddenMenu = shell.classList.contains("sidebar-hidden");
    open = value;
    viewEl.hidden = !value;
    document.querySelector("#canvas-viewport").hidden = value;
    document.body.classList.toggle("atlas-open", value);
    // The ecosystem maps keep their own menu setting.
    shell.classList.toggle("sidebar-hidden", value ? !layout.menu : shellHadHiddenMenu);
    applyLayout();
  }

  // The full-screen editor: only the map and its tools, over the whole window (and the whole
  // screen where the browser allows it). Esc leaves it.
  let fullScreenAsked = false;
  function setFocus(value) {
    if (value === focus) return;
    focus = value;
    document.body.classList.toggle("atlas-focus", value);
    if (value && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      fullScreenAsked = true;
      document.documentElement.requestFullscreen().catch(() => {
        fullScreenAsked = false;
      });
    } else if (!value && fullScreenAsked && document.fullscreenElement) {
      fullScreenAsked = false;
      document.exitFullscreen().catch(() => {});
    }
    applyLayout();
    renderToolbar();
    requestAnimationFrame(() => {
      views.set(sheet().id, fitView(sheet()));
      applyView();
    });
  }

  document.addEventListener("fullscreenchange", () => {
    // Esc in the browser's full screen leaves the editor too.
    if (!document.fullscreenElement && fullScreenAsked) {
      fullScreenAsked = false;
      setFocus(false);
    }
  });

  function applyLayout() {
    viewEl.classList.toggle("panel-hidden", !layout.panel);
    viewEl.querySelector("#atlas-show-menu").hidden = layout.menu || focus;
    viewEl.querySelector("#atlas-show-panel").hidden = layout.panel;
  }

  function setLayout(key, value, refit = true) {
    layout[key] = value;
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
    } catch (error) {
      // not remembered
    }
    if (key === "menu") shell.classList.toggle("sidebar-hidden", !value);
    applyLayout();
    if (!refit) return;
    // The viewport changed size: fit the map to it again.
    views.set(sheet().id, fitView(sheet()));
    applyView();
  }

  function openAtlas(id = "world") {
    if (!activeProject()) return;
    if (typeof flushSave === "function" && saveTimer) flushSave();
    setOpen(true);
    sheetId = id;
    renderMapTabs();
    renderAll(true);
  }

  function close() {
    if (!open) return;
    setFocus(false);
    setOpen(false);
    gesture = null;
  }

  // Called by the app after any change (sync, project switch, language): redraw what changed.
  function refresh() {
    if (!open) return;
    if (gesture) return;
    renderAll();
  }

  // ---------- Export, import, duplicate ----------

  // For a file: images inline, pins by map position instead of id.
  function exportAtlas(project, maps) {
    const atlas = JSON.parse(JSON.stringify(atlasOf(project)));
    const index = new Map(maps.map((map, position) => [map.id, position]));
    [atlas.world, ...atlas.regions].forEach((current) => {
      current.image = imageSrc(current.imageId);
      delete current.imageId;
      current.pins = current.pins.filter((pin) => index.has(pin.mapId)).map(({ mapId, ...pin }) => ({ ...pin, mapIndex: index.get(mapId) }));
    });
    atlas.customSymbols = atlas.customSymbols.map(({ imageId, ...icon }) => ({ ...icon, image: imageSrc(imageId) }));
    return atlas;
  }

  // From a file or a copy: pins by position become the new maps' ids; inline images are stored.
  async function importAtlas(source, mapIds) {
    const atlas = normalizeAtlas(source);
    for (const icon of atlas.customSymbols) {
      if (icon.image && !icon.imageId) {
        try {
          icon.imageId = addImage(await ImageTools.compress(icon.image, CUSTOM_ICON_SIDE));
        } catch (error) {
          icon.imageId = "";
        }
      }
      delete icon.image;
    }
    for (const current of [atlas.world, ...atlas.regions]) {
      if (current.image && /^data:image\//.test(current.image) && !current.imageId) {
        try {
          current.imageId = addImage(await ImageTools.compress(current.image, MAP_IMAGE_SIDE));
        } catch (error) {
          current.imageId = "";
        }
      }
      delete current.image;
      current.pins = current.pins
        .map((pin) => (Number.isInteger(pin.mapIndex) ? { id: pin.id, x: pin.x, y: pin.y, mapId: mapIds[pin.mapIndex] } : pin))
        .filter((pin) => pin.mapId);
    }
    return atlas;
  }

  // For Duplicate project: same images (shared by id), pins moved to the copied maps.
  function copyAtlas(project, maps) {
    const atlas = JSON.parse(JSON.stringify(atlasOf(project)));
    const index = new Map(maps.map((map, position) => [map.id, position]));
    [atlas.world, ...atlas.regions].forEach((current) => {
      current.pins = current.pins.filter((pin) => index.has(pin.mapId)).map(({ mapId, ...pin }) => ({ ...pin, mapIndex: index.get(mapId) }));
    });
    return atlas;
  }

  // ---------- Events ----------

  viewport.insertAdjacentHTML(
    "beforeend",
    `<button id="atlas-show-menu" class="edge-toggle edge-left" type="button" hidden>» <span data-i18n="showLeft">${escapeHtml(t("showLeft"))}</span></button>` +
      `<button id="atlas-show-panel" class="edge-toggle edge-right" type="button" hidden><span data-i18n="atlasPanel">${escapeHtml(t("atlasPanel"))}</span> «</button>`,
  );
  viewport.querySelector("#atlas-show-menu").addEventListener("click", () => setLayout("menu", true));
  viewport.querySelector("#atlas-show-panel").addEventListener("click", () => setLayout("panel", true));
  // The menu's own Hide button hides it for the atlas while the atlas is open.
  document.querySelector("#hide-left").addEventListener(
    "click",
    (event) => {
      if (!open) return;
      event.stopImmediatePropagation();
      setLayout("menu", false);
    },
    true,
  );
  ["pointerdown", "click"].forEach((type) =>
    viewport.querySelectorAll(".edge-toggle").forEach((button) => button.addEventListener(type, (event) => event.stopPropagation())),
  );

  viewport.addEventListener("pointerdown", startGesture);
  viewport.addEventListener("pointermove", moveGesture);
  viewport.addEventListener("pointerup", endGesture);
  viewport.addEventListener("pointercancel", endGesture);
  viewport.addEventListener("lostpointercapture", (event) => endGesture({ pointerId: event.pointerId, type: "lostpointercapture" }));
  viewport.addEventListener("dragstart", (event) => event.preventDefault());
  legendEl.addEventListener("click", (event) => {
    if (event.target.closest("[data-legend-toggle]")) {
      setLayout("legend", !layout.legend, false);
      renderLegend();
      return;
    }
    const button = event.target.closest("[data-rename-biome]");
    if (button) renameBiome(button.dataset.renameBiome);
  });
  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      // Lines (Firefox) and pages count as pixels; a trackpad pinch comes with Ctrl and small steps.
      const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1);
      const speed = event.ctrlKey ? 0.01 : 0.0018;
      zoomAt(zoomTarget() * Math.exp(-Math.max(-300, Math.min(300, pixels)) * speed), event.clientX, event.clientY);
    },
    { passive: false },
  );
  viewport.addEventListener("contextmenu", (event) => {
    // Right-click a label or pin to remove it.
    const current = sheet();
    const labelEl = event.target.closest(".atlas-label");
    const pinEl = event.target.closest(".atlas-pin");
    const riverEl = event.target.closest(".atlas-river");
    const symbolEl = event.target.closest(".atlas-symbol");
    if (!labelEl && !pinEl && !riverEl && !symbolEl) return;
    event.preventDefault();
    const message = labelEl ? t("removeLabelConfirm") : pinEl ? t("removePinConfirm") : symbolEl ? t("removeSymbolConfirm") : t("removeRiverConfirm");
    if (!window.confirm(message)) return;
    pushUndo(current);
    if (labelEl) current.labels = current.labels.filter((label) => label.id !== labelEl.dataset.label);
    if (pinEl) current.pins = current.pins.filter((pin) => pin.id !== pinEl.dataset.pin);
    if (symbolEl && !labelEl && !pinEl) current.symbols = current.symbols.filter((symbol) => symbol.id !== symbolEl.dataset.symbol);
    if (riverEl && !labelEl && !pinEl && !symbolEl) current.rivers = current.rivers.filter((river) => river.id !== riverEl.dataset.river);
    changed();
    renderAll();
  });

  toolbar.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const current = sheet();
    if (button.dataset.tool) {
      setTool(button.dataset.tool);
      return;
    }
    if (button.dataset.brush) {
      brushCode = CODE[button.dataset.brush];
      setTool(tool === "paint" || tool === "fill" || tool === "shape" ? tool : "paint");
      return;
    }
    if (button.dataset.brushTool) {
      setTool(button.dataset.brushTool);
      return;
    }
    if (button.dataset.symbolKind) {
      symbolKind = button.dataset.symbolKind;
      renderToolbar();
      return;
    }
    const action = button.dataset.atlas;
    if (action === "undo") undo();
    else if (action === "redo") redo();
    else if (action === "symbol-rename") renameCustomSymbol();
    else if (action === "symbol-deselect") selectSymbol(null);
    else if (action === "symbol-flip") {
      symbolFlip = !symbolFlip;
      const current = sheet();
      const symbol = chosenSymbol(current);
      if (symbol) {
        pushUndo(current);
        symbol.flip = symbolFlip;
        changed();
        renderAll();
      } else renderToolbar();
    }
    else if (action === "symbol-remove") removeCustomSymbol();
    else if (action === "zoom-in") zoomAt(zoomTarget() * 1.4);
    else if (action === "zoom-out") zoomAt(zoomTarget() / 1.4);
    else if (action === "focus") setFocus(!focus);
    else if (action === "fit") {
      views.set(current.id, fitView(current));
      applyView();
    } else if (action === "generate") {
      const painted = cellsOf(current).some((code) => code !== OCEAN) || current.rivers.length;
      if (painted && !window.confirm(t("generateConfirm"))) return;
      pushUndo(current);
      storeCells(current, generate(template, current.w, current.h, Math.floor(Math.random() * 1e9)));
      current.rivers = []; // they would not fit the new land
      changed();
      renderAll(true);
    } else if (action === "remove-image") {
      pushUndo(current);
      current.imageId = "";
      current.paintOpacity = 1;
      changed();
      renderAll();
    } else if (action === "rename-region") {
      askName({ title: t("renameRegionTitle"), label: t("regionName"), value: current.name, button: t("save") }, (name) => {
        current.name = name;
        changed();
        renderAll();
      });
    } else if (action === "delete-region") {
      const atlas = atlasOf();
      const inner = descendantsOf(current.id, atlas);
      const message = inner.length ? t("deleteRegionWithInnerConfirm", { name: current.name, count: inner.length }) : t("deleteRegionConfirm", { name: current.name });
      if (!window.confirm(message)) return;
      const gone = new Set([current.id, ...inner.map((region) => region.id)]);
      atlas.regions = atlas.regions.filter((region) => !gone.has(region.id));
      gone.forEach((id) => undoStacks.delete(id));
      changed();
      showSheet(current.parentId && sheetById(current.parentId) ? current.parentId : "world");
    } else if (action === "up") {
      showSheet(current.parentId || "world");
    } else if (action === "rename-biome") {
      renameBiome(BIOMES[brushCode].key);
    } else if (action === "from-image") {
      askImageColors();
    } else if (action === "hide-panel") setLayout("panel", false);
    else if (action === "rivers-from-mountains") {
      riversFromMountains();
    } else if (action === "poles") {
      addPoles();
    } else if (action === "climate") {
      if (window.confirm(t("climateBiomesConfirm"))) climateBiomes();
    }
  });

  toolbar.addEventListener("change", async (event) => {
    const field = event.target;
    if (field.dataset.atlas === "symbol-size" || field.dataset.atlas === "symbol-rotate") {
      // The slider was let go: the next drag is a new undo step.
      symbolEditUndone = false;
      clearTimeout(editChosenSymbol.timer);
      if (chosenSymbol()) changed();
      renderToolbar();
      return;
    }
    const current = sheet();
    const action = field.dataset.atlas;
    if (action === "sheet") showSheet(field.value);
    else if (action === "biome-hints") {
      setHints(current, field.checked);
      changed();
      renderAll();
    }
    else if (action === "biome") {
      brushCode = Number(field.value);
      renderToolbar();
    } else if (action === "map-style" && STYLES.includes(field.value)) {
      current.style = field.value;
      changed();
      renderAll(true);
    } else if (action === "decor") {
      if (field.checked) delete current.decor;
      else current.decor = false;
      changed();
      renderAll();
    } else if (action === "keep-water") keepWater = field.checked;
    else if (action === "snowy") snowyPeaks = field.checked;
    else if (action === "river-mode") {
      riverMode = field.value === "draw" ? "draw" : "auto";
      renderToolbar();
    } else if (action === "template") template = field.value;
    else if (action === "symbol-upload" && field.files[0]) {
      const file = field.files[0];
      field.value = "";
      uploadCustomSymbol(file);
    } else if (action === "image" && field.files[0]) {
      const file = field.files[0];
      field.value = "";
      try {
        const src = await ImageTools.compress(file, MAP_IMAGE_SIDE);
        pushUndo(current);
        await fitBlankWorld(current, src);
        current.imageId = addImage(src);
        if (!cellsOf(current).some((code) => code !== OCEAN)) current.paintOpacity = 0;
        changed();
        renderAll();
      } catch (error) {
        window.alert(t("imageError"));
      }
    }
  });

  toolbar.addEventListener("input", (event) => {
    const field = event.target;
    const current = sheet();
    if (field.dataset.atlas === "brush") brushSize = Number(field.value);
    if (field.dataset.atlas === "river-width") riverWidth = Number(field.value);
    if (field.dataset.atlas === "symbol-size") {
      symbolSize = Number(field.value);
      editChosenSymbol((symbol) => (symbol.size = symbolSize));
    }
    if (field.dataset.atlas === "symbol-rotate") {
      symbolRotate = Number(field.value);
      const angle = toolbar.querySelector("[data-symbol-angle]");
      if (angle) angle.textContent = `${symbolRotate}°`;
      editChosenSymbol((symbol) => (symbol.rotate = symbolRotate));
    }
    if (field.dataset.atlas === "opacity") {
      current.paintOpacity = Number(field.value) / 100;
      canvasEl.style.opacity = String(current.paintOpacity);
      clearTimeout(toolbar.opacityTimer);
      toolbar.opacityTimer = setTimeout(changed, 400);
    }
  });

  pinDialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const point = pendingPin;
    pendingPin = null;
    const value = pinDialog.querySelector("#atlas-pin-map").value;
    closeDialog(pinDialog);
    if (!point) return;
    if (value !== "__new") {
      placePin(point, value);
      return;
    }
    const project = activeProject();
    const suggested = uniqueName(t("newMapName", { count: mapsOf(project.id).length + 1 }), mapsOf(project.id));
    askName({ title: t("newMap"), label: t("mapName"), value: suggested, button: t("create") }, (name) => {
      const map = storeRecord(newRecord("map", { projectId: project.id, name, data: normalizeMapData({}) }));
      markChanged(map);
      placePin(point, map.id);
      renderMapTabs();
    });
  });
  pinDialog.querySelector("[data-atlas-cancel]").addEventListener("click", () => {
    pendingPin = null;
    closeDialog(pinDialog);
  });

  // Ctrl+Z undoes atlas edits while the atlas is open (before the map's own undo sees it).
  window.addEventListener(
    "keydown",
    (event) => {
      if (!open) return;
      const typing =
        event.target.closest &&
        (event.target.closest("textarea, dialog, [contenteditable]") ||
          (event.target.matches("input") && !["range", "checkbox", "radio", "file", "button"].includes(event.target.type)));
      if (typing) return;
      if (event.key === "Escape" && chosenSymbol()) {
        selectSymbol(null);
        return;
      }
      if (event.key === "Escape" && focus) {
        setFocus(false);
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      const again = key === "y" || (key === "z" && event.shiftKey);
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (again) redo();
      else undo();
    },
    true,
  );

  window.addEventListener("resize", () => {
    if (open) applyView();
  });

  // Adding an organism or a relationship from the menu goes to the open ecosystem map: show it.
  ["#organism-form", "#link-form"].forEach((selector) => {
    const form = document.querySelector(selector);
    if (form) form.addEventListener("submit", () => close(), true);
  });

  return {
    BIOMES,
    open: openAtlas,
    close,
    isOpen: () => open,
    refresh,
    normalizeAtlas,
    atlasOf,
    biomeFor,
    biomeName,
    exportAtlas,
    importAtlas,
    usedImages,
    copyAtlas,
    generate,
    encode,
    decode,
    // for tests
    _layout: () => ({ ...layout }),
    _state: () => ({ sheetId, tool, brushCode, brushSize, template, keepWater, snowyPeaks, riverMode, riverWidth, symbolKind, symbolSize, symbolRotate, symbolFlip, selectedSymbol, focus }),
    _tools: { latitudeOf, windBand, styleOf, applyShape, applyRange, riverFromClick, riversFromMountains, addPoles, climateBiomes, clipRivers, onWorld, smoothPath, simplifyPath },
  };
})();
