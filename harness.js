import ForceGraph3D from '3d-force-graph';
import ForceGraph from 'force-graph';
import SpriteText from 'three-spritetext';
import * as THREE from 'three';
import { forceCollide, forceY, forceZ } from 'd3-force-3d';

/* ================= vocabulary ================= */

const LAYERS = [
  { id: 'disruption', label: 'Disruption', color: '#d1495b',
    blurb: 'Sudden events (C1–C10). They reach the rest of the graph only through “changes” links.' },
  { id: 'suppliers', label: 'Suppliers', color: '#7b4fd1',
    blurb: 'Who does the work at each tier.' },
  { id: 'tiers', label: 'Tiers', color: '#2f6fdd',
    blurb: 'Supply-chain tiers T4 → T0, and the Market they deliver to.' },
  { id: 'material', label: 'Material and product', color: '#2e9e5b',
    blurb: 'What gets made: Commodity → Yarn → Fabric → Garment, and the merch tree SKU → Category.' },
  { id: 'cost', label: 'Cost', color: '#d08a1a',
    blurb: 'Cost drivers and parameters. They feed the cost rollup in KPIs.' },
  { id: 'kpi', label: 'KPIs', color: '#b8439a',
    blurb: 'The measures a question ends on: cost to DDP, lead time, capacity, quality, continuity.' },
];
const LAYER = Object.fromEntries(LAYERS.map((l, i) => [l.id, { ...l, index: i }]));

const VERB_COLOR = {
  impacts: '#d1495b', part_of: '#2f6fdd', type_of: '#9aa1b0', maps_to: '#e07b00',
  supplies_to: '#2e9e5b', produces: '#2e9e5b', transformed_into: '#2e9e5b',
};
const VERB_SHORT = {
  impacts: 'changes', part_of: 'rolls up', type_of: 'kind of', maps_to: 'maps to',
  supplies_to: 'supplies', produces: 'produces', transformed_into: 'becomes',
};
const THEMES = {
  dark: {
    bg: '#191A1A', surface: '#202222', input: '#262828',
    ink: '#E8E8E6', muted: '#9B9C98', line: '#343636',
    accent: '#20B8CD', warn: '#FF6B6B',
  },
  light: {
    bg: '#f6f7f9', surface: '#ffffff', input: '#f3f4f6',
    ink: '#1d2330', muted: '#6b7385', line: '#e3e6ec',
    accent: '#20B8CD', warn: '#c5362b',
  },
};
const THEME = { ...THEMES.dark };
let ACCENT = THEME.accent, WARN = THEME.warn, INK = THEME.ink;
const CONCEPT_FOR_CONCERN = {
  lead_time: 'lead_time', cost: 'cost_decomposition',
  quality: 'quality', continuity: 'continuity',
};
const LEAF_FOR_CONCERN = {
  cost: ['DDP'],
  lead_time: ['ProductLeadTime', 'ShippingLeadTime'],
  capacity: ['UsableCapacity'],
  quality: ['Quality'],
  continuity: ['SupplyContinuity'],
};
const COST_ROLLUP = new Set(['CommodityCost', 'YarnCost', 'FabricCost', 'FOB', 'DDP', 'Logistics', 'Tariffs', 'Duties']);
const isKpi = id => (groupsOf(id) || []).includes('kpi');

const NODE_ISSUES = {
  T1: 'maps_to four different things: a supplier, a cost KPI, a lead-time KPI and a capacity KPI.',
  Brent: 'Typed as OilDerivatives. It is a crude benchmark and should specialise Oil.',
  WTI: 'Typed as OilDerivatives. It is a crude benchmark and should specialise Oil.',
  Logistics: 'Three jobs in one node: cost rollup into DDP, landing pad for disruptions, and bridge to ShippingLeadTime.',
  Garment: 'In both material and product; joins the two trees with “is a kind of SKU”.',
  Style: 'fob_target / ddp_target are attributes, so no link reaches FOB or DDP.',
  FOB: 'Aliased “Landed Cost”, which belongs nearer DDP.',
  CottonFibreSupplier: 'subtype_of is an entity field with no link, so this type is unreachable. Attributes include the token “Farm”.',
  OilDerivativeSupplier: 'subtype_of is an entity field with no link, so this type is unreachable.',
  ProcessingCost: 'Rolls up into four parents. A rollup that sums children counts it four times.',
  LabourCost: 'Rolls up into two parents. A rollup that sums children counts it twice.',
};

function edgeIssue(e) {
  if (e.verb === 'maps_to') return 'One verb, three meanings here: run by, costed as, measured by. An agent that reads maps_to as “same as” would equate a tier with a KPI.';
  if (e.verb === 'part_of' && e.card === 'N:N') return 'Multi-parent rollup: summing children double counts this driver.';
  if (e.verb === 'type_of' && ['Brent', 'WTI'].includes(e.from)) return 'Type error: crude benchmark typed as an oil derivative.';
  if (e.verb === 'type_of' && e.from === 'Garment') return 'Joins the material chain to the merch tree with “is a kind of”.';
  return null;
}

const DEMOS = [
  {
    label: 'Oil price up — what moves DDP?',
    route: { entry_nodes: ['Oil', 'OilDerivatives'], follow_forward: ['impacts', 'part_of'], follow_backward: [],
      concerns: [], targets: ['DDP'], max_hops: 6,
      why: 'Start at both oil drivers, follow “changes” then “rolls up into” until DDP.' },
    answer: 'Two routes reach DDP. Oil changes Logistics, which rolls straight into DDP [3][5]. OilDerivatives changes the CommodityIndex, which changes CommodityCost, and that rolls up through YarnCost, FabricCost and FOB into DDP [4][6][7][8][9][10]. Brent and WTI are dead ends [1][2]: they are typed under OilDerivatives instead of Oil, so the graph never connects crude to feedstock.',
  },
  {
    label: 'Cyclone — what happens to lead time?',
    route: { entry_nodes: ['NaturalHazard'], follow_forward: ['impacts', 'supplies_to', 'maps_to'], follow_backward: [],
      concerns: ['lead_time'], targets: ['ProductLeadTime', 'ShippingLeadTime'], max_hops: 4,
      why: 'Leave the disruption layer only on links tagged lead time, then follow the tiers to the lead-time KPIs.' },
    answer: 'A natural hazard hits the garment tier (T1), Logistics, and both lead-time KPIs directly. From T1 the delay flows downstream to T0 and then Market. Logistics carries it into ShippingLeadTime. The hit on spinning (T3) is tagged capacity only, so a lead-time walk never sees that a spinning outage also delays fabric and garments.',
  },
  {
    label: 'Where does yarn cost sit?',
    route: { entry_nodes: ['YarnCost'], follow_forward: ['part_of'], follow_backward: ['part_of', 'maps_to'],
      concerns: [], targets: [], max_hops: 4,
      why: 'Start at YarnCost: roll up to DDP, walk down to what feeds it, and back to the tier it belongs to.' },
    answer: 'YarnCost rolls up into FabricCost, then FOB, then DDP. It is fed by CommodityCost and ProcessingCost, and it is the cost view of tier T3. ProcessingCost also feeds CommodityCost, FabricCost and FOB, so a rollup that adds up children would count it several times.',
  },
];

/* ================= state ================= */

let D, byId, EDGES, layerOf, verbInfo;
let graph = null;
let nodeCache = new Map();
const S = {
  mode: '2d', view: 'overview', layerId: 'disruption', askMode: 'path', expanded: new Set(), problems: false, tab: 'chat',
  messages: [], msgSeq: 0, collapseHits: [],
  hoverNode: null, hoverLink: null, selected: null,
  trace: null, timer: null, focus: null, config: { has_key: false, default_model: '' },
  dataOn: false, dataCache: {}, dataContext: null, dataToken: 0,
  questions: null, qRun: null, qFilter: '',
};
const $ = id => document.getElementById(id);
const el = $('graph');

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
let BG = parseInt(THEME.bg.slice(1), 16);
const shade = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c, b) => Math.round(b + (c - b) * a);
  return `rgb(${mix((n >> 16) & 255, (BG >> 16) & 255)},${mix((n >> 8) & 255, (BG >> 8) & 255)},${mix(n & 255, BG & 255)})`;
};
const idOf = x => (typeof x === 'object' ? x.id : x);
const pretty = c => c.replace(/_/g, ' ');
const groupsOf = id => (byId[id] ? byId[id].groups || [byId[id].group] : []);

function layerOfEntity(ent) {
  const g = ent.groups || [ent.group];
  if (g.includes('acute_disruption')) return 'disruption';
  if (g.includes('kpi')) return 'kpi';
  if (g.includes('supplier')) return 'suppliers';
  if (g.includes('supplychain') || g.includes('organization')) return 'tiers';
  if (g.includes('material') || g.includes('product')) return 'material';
  return 'cost';
}

function typeBadge(ent) {
  const g = ent.groups || [ent.group];
  if (g.includes('acute_disruption')) return ent.id === 'AcuteDisruption' ? 'event class' : 'event';
  if (g.includes('supplier')) return 'supplier';
  if (g.includes('supplychain')) return 'tier';
  if (g.includes('organization')) return 'market';
  if (g.includes('lead_time_kpi')) return 'lead-time KPI';
  if (g.includes('capacity_kpi')) return 'capacity KPI';
  if (g.includes('quality_kpi')) return 'quality KPI';
  if (g.includes('continuity_kpi')) return 'continuity KPI';
  if (g.includes('cost_kpi')) return 'cost KPI';
  if (g.includes('cost_parameter')) return 'parameter';
  if (g.includes('cost_driver')) return 'driver';
  if (g.includes('material') && g.includes('product')) return 'material + product';
  return g[0];
}

function verbWord(e) {
  if (e.verb === 'maps_to') {
    const g = groupsOf(e.to);
    if (g.includes('supplier')) return 'is run by';
    if (g.includes('cost_kpi')) return 'is costed as';
    if (g.includes('kpi')) return 'is measured by';
    return 'maps to';
  }
  return { impacts: 'changes', part_of: 'rolls up into', type_of: 'is a kind of', supplies_to: 'supplies',
    produces: 'produces', transformed_into: 'becomes' }[e.verb] || e.verb;
}
const sentence = e => `${e.from} ${verbWord(e)} ${e.to}`;
const sentenceHtml = e => `<b>${esc(e.from)}</b> <span class="v">${esc(verbWord(e))}</span> <b>${esc(e.to)}</b>`;
const concernText = e => ((e.concerns || []).length ? ` (${e.concerns.map(pretty).join(', ')})` : '');

/* ================= graph data (overview / detail) ================= */

function getNode(id, props) {
  let n = nodeCache.get(id);
  if (!n) {
    n = { id };
    const parent = nodeCache.get('L:' + props.layer);
    if (parent && parent.x !== undefined) {
      n.x = parent.x + (Math.random() - 0.5) * 80;
      n.y = parent.y + (Math.random() - 0.5) * 40;
      n.z = (parent.z || 0) + (Math.random() - 0.5) * 80;
    }
    nodeCache.set(id, n);
  }
  return Object.assign(n, props);
}

function viewId(entId) {
  const L = layerOf[entId];
  return S.expanded.has(L) ? entId : 'L:' + L;
}

/* Columns for the layer map. Anything the ontology adds later falls into "Other". */
const LAYER_CLUSTERS = {
  disruption: [
    { title: 'Events', ids: ['NaturalHazard', 'HealthOutbreak', 'ConflictMaritime', 'CivilUnrest', 'LabourAction', 'LogisticsFailure', 'UtilityShortage', 'IndustrialIncident', 'CyberOutage', 'FinancialShock'] },
    { title: 'Event class', ids: ['AcuteDisruption'] },
  ],
  suppliers: [
    { title: 'Fibre', ids: ['CottonFibreSupplier', 'OilDerivativeSupplier'] },
    { title: 'Tier suppliers', ids: ['CommoditySupplier', 'YarnSupplier', 'FabricMill', 'GarmentSupplier'] },
  ],
  tiers: [
    { title: 'Tier chain', ids: ['T4', 'T3', 'T2', 'T1', 'T0', 'Market'] },
  ],
  material: [
    { title: 'What gets made', ids: ['Commodity', 'Yarn', 'Fabric', 'Garment'] },
    { title: 'Merch tree', ids: ['SKU', 'Style', 'ProductType', 'ProductCategory'] },
  ],
  cost: [
    { title: 'Parameters', ids: ['Electricity', 'Water', 'Chemicals', 'Energy', 'Brent', 'WTI'] },
    { title: 'Drivers', ids: ['CottonFibre', 'OilDerivatives', 'SyntheticFibres', 'CommodityIndex', 'Utilities', 'ProcessingCost', 'Wages', 'LabourCost', 'Oil'] },
  ],
  kpi: [
    { title: 'Cost rollup', ids: ['CommodityCost', 'YarnCost', 'FabricCost', 'FOB', 'DDP'] },
    { title: 'Added at DDP', ids: ['Logistics', 'Tariffs', 'Duties'] },
    { title: 'Time and capacity', ids: ['ProductLeadTime', 'ShippingLeadTime', 'UsableCapacity'] },
    { title: 'Quality and continuity', ids: ['Quality', 'SupplyContinuity'] },
  ],
};
const REACH_ORDER = {
  disruption: ['kpi', 'tiers', 'cost', 'suppliers'],
  suppliers: ['tiers', 'material'],
  tiers: ['suppliers', 'material', 'kpi'],
  material: ['tiers', 'kpi', 'cost'],
  cost: ['kpi', 'material', 'disruption'],
  kpi: ['disruption', 'cost', 'tiers', 'material'],
};

function layerEntities(id) {
  const rank = new Map();
  (LAYER_CLUSTERS[id] || []).forEach((col, ci) => col.ids.forEach((n, i) => rank.set(n, ci * 100 + i)));
  return D.entities.filter(e => layerOf[e.id] === id)
    .sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) || a.id.localeCompare(b.id));
}

function reachSummary(edges) {
  const counts = {};
  for (const e of edges) {
    const w = verbWord(e);
    counts[w] = (counts[w] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([w, c]) => `${c} ${w}`).join(' · ');
}

function buildLayerData() {
  const id = S.layerId;
  const nodes = layerEntities(id).map(ent =>
    getNode(ent.id, { label: ent.id, sub: typeBadge(ent), layer: id, super: false, reach: false }));
  const links = [];
  const fanCount = new Map();
  const reached = new Map();
  for (const e of EDGES) {
    const a = layerOf[e.from], b = layerOf[e.to];
    if (a === id && b === id) {
      const fanKey = `${e.verb}|${e.to}`;
      const arc = fanCount.get(fanKey) || 0;
      fanCount.set(fanKey, arc + 1);
      links.push({ key: e.id, source: e.from, target: e.to, kind: 'edge', edge: e, cross: false, arc, fanLabel: arc === 0 });
      continue;
    }
    const other = a === id ? b : b === id ? a : null;
    if (!other) continue;
    if (!reached.has(other)) reached.set(other, []);
    reached.get(other).push(e);
  }
  const order = REACH_ORDER[id] || LAYERS.map(L => L.id);
  const others = [...reached.keys()].sort((p, q) => (order.indexOf(p) < 0 ? 99 : order.indexOf(p)) - (order.indexOf(q) < 0 ? 99 : order.indexOf(q)));
  for (const other of others) {
    const edges = reached.get(other);
    nodes.push(getNode('R:' + other, {
      label: LAYER[other].label, sub: reachSummary(edges), layer: other,
      super: false, reach: true, edges,
    }));
  }
  return { nodes, links };
}

function buildData() {
  if (S.view === 'layer') return buildLayerData();
  const nodes = [];
  for (const L of LAYERS) {
    if (S.expanded.has(L.id)) {
      for (const ent of D.entities.filter(e => layerOf[e.id] === L.id)) {
        nodes.push(getNode(ent.id, { label: ent.id, sub: typeBadge(ent), layer: L.id, super: false }));
      }
    } else {
      const n = D.entities.filter(e => layerOf[e.id] === L.id).length;
      nodes.push(getNode('L:' + L.id, { label: L.label, sub: `${n} types · click to open`, layer: L.id, super: true }));
    }
  }
  const links = [], agg = new Map();
  for (const e of EDGES) {
    const s = viewId(e.from), t = viewId(e.to);
    if (s === t) continue;
    if (!s.startsWith('L:') && !t.startsWith('L:')) {
      links.push({ key: e.id, source: s, target: t, kind: 'edge', edge: e, cross: layerOf[e.from] !== layerOf[e.to] });
      continue;
    }
    const key = s + '>' + t;
    if (!agg.has(key)) agg.set(key, { key, source: s, target: t, kind: 'agg', edges: [], cross: true });
    agg.get(key).edges.push(e);
  }
  return { nodes, links: links.concat([...agg.values()]) };
}

function aggText(l) {
  const counts = {};
  l.edges.forEach(e => { counts[e.verb] = (counts[e.verb] || 0) + 1; });
  let text = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([v, c]) => `${c} ${VERB_SHORT[v] || v}`).join(' · ');
  if (S.problems) {
    const flagged = l.edges.filter(edgeIssue).length;
    if (flagged) text += ` · ${flagged} flagged`;
  }
  return text;
}

let problemCountByLayer = {};
function indexProblems() {
  problemCountByLayer = Object.fromEntries(LAYERS.map(L => [L.id, 0]));
  for (const id of Object.keys(NODE_ISSUES)) if (problemCountByLayer[layerOf[id]] !== undefined) problemCountByLayer[layerOf[id]]++;
  for (const e of EDGES) {
    if (!edgeIssue(e)) continue;
    for (const L of new Set([layerOf[e.from], layerOf[e.to]])) if (problemCountByLayer[L] !== undefined) problemCountByLayer[L]++;
  }
}
function nodeFlagged(n) {
  return n.super ? (problemCountByLayer[n.layer] || 0) > 0 : !!NODE_ISSUES[n.id];
}
function nodeSub(n) {
  if (n.super && S.problems && nodeFlagged(n)) {
    const c = problemCountByLayer[n.layer];
    return `${c} problem${c === 1 ? '' : 's'} · click to open`;
  }
  return n.sub;
}
function nodeFill(n) {
  if (!n.super && !n.reach && S.problems && NODE_ISSUES[n.id]) return shade(WARN, 0.45);
  if (n.super || n.reach) return shade(LAYER[n.layer].color, 0.32);
  return THEME.surface;
}
const linkText = l => (l.kind === 'agg' ? aggText(l) : verbWord(l.edge));

/* ================= styling ================= */

function computeFocus() {
  if (S.trace) {
    const T = S.trace;
    const lit = T.traversed.slice(0, T.step);
    const nodes = new Set(T.route.entry_nodes);
    lit.forEach(h => { nodes.add(h.e.from); nodes.add(h.e.to); });
    const soft = new Set(T.route.entry_nodes);
    T.traversed.forEach(h => { soft.add(h.e.from); soft.add(h.e.to); });
    S.focus = { nodes, links: new Set(lit.map(h => h.e.id)), soft, softLinks: new Set(T.traversed.map(h => h.e.id)) };
    attachReachFocus();
    return;
  }
  const n = S.hoverNode || S.selected;
  if (n && graph) {
    const nodes = new Set([n.id]), links = new Set();
    for (const l of graph.graphData().links) {
      const s = idOf(l.source), t = idOf(l.target);
      if (s === n.id || t === n.id) { nodes.add(s); nodes.add(t); links.add(l.key); }
    }
    S.focus = { nodes, links };
    attachReachFocus();
    return;
  }
  if (S.hoverLink) {
    S.focus = { nodes: new Set([idOf(S.hoverLink.source), idOf(S.hoverLink.target)]), links: new Set([S.hoverLink.key]) };
    attachReachFocus();
    return;
  }
  S.focus = null;
}

/* A selected type lights the Reaches boxes it touches, and a Reaches box lights the types that touch it. */
function attachReachFocus() {
  if (S.view !== 'layer' || !S.focus || !layerOf) return;
  const extra = [];
  for (const id of S.focus.nodes) {
    if (String(id).startsWith('R:')) {
      for (const e of nodeCache.get(id)?.edges || []) {
        if (layerOf[e.from] === S.layerId) extra.push(e.from);
        if (layerOf[e.to] === S.layerId) extra.push(e.to);
      }
    } else if (layerOf[id] === S.layerId) {
      for (const e of EDGES) {
        if (e.from === id && layerOf[e.to] !== S.layerId) extra.push('R:' + layerOf[e.to]);
        if (e.to === id && layerOf[e.from] !== S.layerId) extra.push('R:' + layerOf[e.from]);
      }
    }
  }
  extra.forEach(id => S.focus.nodes.add(id));
}

function nodeAlpha(n) {
  const f = S.focus;
  if (!f) return 1;
  if (f.nodes.has(n.id)) return 1;
  if (f.soft && f.soft.has(n.id)) return 0.4;
  return 0.12;
}

function nodeBorder(n) {
  if (S.trace && S.trace.route.entry_nodes.includes(n.id)) return ACCENT;
  if (S.selected && S.selected.id === n.id) return INK;
  if (n.reach && S.focus && S.focus.nodes.has(n.id)) return ACCENT;
  if (S.problems && nodeFlagged(n)) return WARN;
  return LAYER[n.layer].color;
}

const isLive = l => S.trace && S.trace.live.has(l.key);
const isCurrent = l => S.trace && S.trace.step > 0 && S.trace.traversed[S.trace.step - 1].e.id === l.key;

function flaggedEdges(l) {
  if (l.kind === 'agg') return l.edges.filter(edgeIssue).length;
  return l.edge && edgeIssue(l.edge) ? 1 : 0;
}

function baseColor(l) {
  if (S.problems && flaggedEdges(l)) return WARN;
  if (l.kind === 'agg') {
    const counts = {};
    l.edges.forEach(e => { counts[e.verb] = (counts[e.verb] || 0) + 1; });
    return VERB_COLOR[Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]] || THEME.muted;
  }
  return VERB_COLOR[l.edge.verb] || '#555';
}

function linkColor(l) {
  const base = baseColor(l), f = S.focus;
  if (S.trace) {
    if (f.links.has(l.key)) return isLive(l) ? ACCENT : rgba(ACCENT, 0.4);
    if (f.softLinks.has(l.key)) return rgba(ACCENT, 0.15);
    return rgba(base, 0.05);
  }
  if (f) return f.links.has(l.key) ? base : rgba(base, 0.07);
  if (l.kind === 'edge' && l.edge.verb === 'impacts') return rgba(base, 0.3);
  return base;
}

function linkWidth(l) {
  if (S.trace && S.focus.links.has(l.key)) return isCurrent(l) ? 6 : 4;
  if (l.kind === 'agg') return 3 + Math.log2(l.edges.length) * 2.2;
  if (S.focus && S.focus.links.has(l.key)) return 3.5;
  if (l.edge.verb === 'impacts') return 1.4;
  return 2.4;
}

function linkDash(l) {
  if (S.trace && S.focus.links.has(l.key) && !isLive(l)) return [3, 3];
  if (l.kind === 'edge' && (l.edge.verb === 'maps_to' || (l.edge.verb === 'part_of' && l.edge.card === 'N:N'))) return [7, 4];
  return null;
}

function labelVisible(l) {
  if (S.view === 'layer') {
    if (S.focus) return S.focus.links.has(l.key);
    return !!l.fanLabel;
  }
  if (S.focus) return S.focus.links.has(l.key);
  if (l.kind === 'agg') return true;
  return l.cross && l.edge.verb !== 'impacts';
}

function curvature(l) {
  if (S.view === 'layer') {
    const s = l.source, t = l.target;
    if (!s || typeof s !== 'object' || s.x === undefined) return 0.15;
    const dx = t.x - s.x, dy = t.y - s.y;
    const fan = 1 + (l.arc || 0) * 0.2;
    if (Math.abs(dx) < Math.abs(dy)) {
      const clearance = Math.max(s.__w || 80, t.__w || 80) / 2 + 26;
      return Math.min(3.2, (2 * clearance) / (Math.abs(dy) || 1)) * fan;
    }
    return Math.min(0.16, 28 / (Math.hypot(dx, dy) || 1)) * fan;
  }
  return l.kind === 'agg' ? 0.2 : l.cross ? 0.08 : 0;
}

function pointOnLink(s, t, c, u) {
  const mx = (s.x + t.x) / 2, my = (s.y + t.y) / 2, dx = t.x - s.x, dy = t.y - s.y;
  const cx = mx + dy * c, cy = my - dx * c;
  const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, d = u * u;
  return { x: a * s.x + b * cx + d * t.x, y: a * s.y + b * cy + d * t.y };
}

const SUPER_X = { disruption: 0, suppliers: -460, tiers: 200, material: -340, cost: 400, kpi: -80 };

const particles = l => (S.trace && S.focus.links.has(l.key) && isLive(l) ? (isCurrent(l) ? 4 : 2) : 0);

function refresh() {
  computeFocus();
  if (!graph) return;
  graph
    .linkColor(l => linkColor(l))
    .linkWidth(l => (S.mode === '3d' ? linkWidth(l) * 0.35 : linkWidth(l)))
    .linkDirectionalArrowColor(l => linkColor(l))
    .linkDirectionalParticles(l => particles(l));
  if (S.mode === '2d') graph.linkLineDash(l => linkDash(l));
  else apply3D();
}

/* ================= hover cards ================= */

function nodeCard(n) {
  if (n.super) {
    const L = LAYER[n.layer];
    const inside = EDGES.filter(e => layerOf[e.from] === n.layer && layerOf[e.to] === n.layer).length;
    const out = {};
    EDGES.forEach(e => {
      if (layerOf[e.from] === n.layer && layerOf[e.to] !== n.layer) {
        const k = `→ ${LAYER[layerOf[e.to]].label}`;
        out[k] = (out[k] || 0) + 1;
      }
      if (layerOf[e.to] === n.layer && layerOf[e.from] !== n.layer) {
        const k = `← ${LAYER[layerOf[e.from]].label}`;
        out[k] = (out[k] || 0) + 1;
      }
    });
    return `<div class="card"><div class="k">Layer</div><div class="t" style="color:${L.color}">${esc(L.label)}</div>
      <div class="d">${esc(L.blurb)}</div>
      <div>${D.entities.filter(e => layerOf[e.id] === n.layer).length} types, ${inside} links inside</div>
      <ul>${Object.entries(out).map(([k, c]) => `<li>${esc(k)}: ${c} links</li>`).join('')}</ul>
      <div class="more">Click to open this layer.</div></div>`;
  }
  if (n.reach) {
    const L = LAYER[n.layer];
    const edges = n.edges || [];
    return `<div class="card"><div class="k">Reaches</div>
      <div class="t" style="color:${L.color}">${esc(L.label)}</div>
      <div>${esc(n.sub)}</div>
      <ul>${edges.slice(0, 8).map(e => `<li>${sentenceHtml(e)}</li>`).join('')}</ul>
      ${edges.length > 8 ? `<div class="more">+${edges.length - 8} more</div>` : ''}
    </div>`;
  }
  const e = byId[n.id], L = LAYER[n.layer];
  const out = EDGES.filter(x => x.from === n.id), inc = EDGES.filter(x => x.to === n.id);
  const list = (xs, max = 7) => xs.slice(0, max).map(x => `<li>${sentenceHtml(x)}${esc(concernText(x))}</li>`).join('') +
    (xs.length > max ? `<li class="more">+${xs.length - max} more</li>` : '');
  let html = `<div class="card">
    <div class="k" style="color:${L.color}">${esc(L.label)} · ${esc(typeBadge(e))}</div>
    <div class="t">${esc(n.id)}${(e.aliases || []).length ? ` <span class="more">aka ${esc(e.aliases.join(', '))}</span>` : ''}</div>
    <div class="d">${esc(e.description)}</div>
    <div class="attrs">attributes: ${esc((e.attributes || []).join(', '))}</div>
    ${out.length ? `<ul>${list(out)}</ul>` : ''}
    ${inc.length ? `<ul>${list(inc, 5)}</ul>` : ''}
    ${!out.length && !inc.length ? '<div class="issue">No links at all.</div>' : ''}
    ${NODE_ISSUES[n.id] ? `<div class="issue">Problem: ${esc(NODE_ISSUES[n.id])}</div>` : ''}
  `;
  if (S.dataOn) html += dataHoverHtml(n.id);
  return html + '</div>';
}

function linkCard(l) {
  if (l.kind === 'agg') {
    const s = nodeCache.get(idOf(l.source)), t = nodeCache.get(idOf(l.target));
    return `<div class="card"><div class="k">${l.edges.length} links</div>
      <div class="t">${esc(s.label)} → ${esc(t.label)}</div>
      <ul>${l.edges.slice(0, 10).map(x => `<li>${sentenceHtml(x)}${esc(concernText(x))}</li>`).join('')}
      ${l.edges.length > 10 ? `<li class="more">+${l.edges.length - 10} more</li>` : ''}</ul>
      <div class="more">Open a layer to see each link.</div></div>`;
  }
  const e = l.edge, v = verbInfo[e.verb] || {};
  const issue = edgeIssue(e);
  return `<div class="card"><div class="k">${esc(e.verb)} · ${esc(e.card || '')}</div>
    <div class="t">${sentenceHtml(e)}</div>
    ${(e.concerns || []).length ? `<div>Concerns: ${esc(e.concerns.map(pretty).join(', '))}</div>` : ''}
    ${e.note ? `<div class="d">${esc(e.note)}</div>` : ''}
    <div class="attrs">${esc(v.description || '')}</div>
    ${issue ? `<div class="issue">Problem: ${esc(issue)}</div>` : ''}</div>`;
}

/* ================= 2D ================= */

const BAND_OPEN = 210, BAND_SHUT = 120, BAND_GAP = 12;
let BANDS = {};
function layoutBands() {
  let y = 0;
  const out = {};
  for (const L of LAYERS) {
    const h = S.expanded.has(L.id) ? BAND_OPEN : BAND_SHUT;
    out[L.id] = { y: y + h / 2, h };
    y += h + BAND_GAP;
  }
  const mid = (y - BAND_GAP) / 2;
  for (const k in out) out[k].y -= mid;
  BANDS = out;
}
const bandY = L => BANDS[L].y;

/* Fixed positions: [x, offset within the band]. Tier columns line up across layers. */
const COL = { T4: -300, T3: -150, T2: 0, T1: 150, T0: 300, Market: 450 };
const LAYOUT = {
  AcuteDisruption: [0, -60],
  CommoditySupplier: [COL.T4, 10], YarnSupplier: [COL.T3, 10], FabricMill: [COL.T2, 10], GarmentSupplier: [COL.T1, 10],
  CottonFibreSupplier: [-480, -40], OilDerivativeSupplier: [-480, 50],
  T4: [COL.T4, 0], T3: [COL.T3, 0], T2: [COL.T2, 0], T1: [COL.T1, 0], T0: [COL.T0, 0], Market: [COL.Market, 0],
  Commodity: [COL.T4, -20], Yarn: [COL.T3, -20], Fabric: [COL.T2, -20], Garment: [COL.T1, -20],
  SKU: [290, -20], Style: [420, -20], ProductType: [550, -20], ProductCategory: [550, 50],
  CommodityIndex: [-450, -45], ProcessingCost: [-75, -45], LabourCost: [75, -45], Oil: [560, -45],
  CottonFibre: [-520, 0], OilDerivatives: [-380, 0], Utilities: [-150, 0], Wages: [75, 0], Brent: [500, 0], WTI: [610, 0],
  SyntheticFibres: [-380, 46], Electricity: [-250, 46], Water: [-150, 46], Chemicals: [-60, 46], Energy: [40, 46],
  CommodityCost: [COL.T4, -35], YarnCost: [COL.T3, -35], FabricCost: [COL.T2, -35], FOB: [COL.T1, -35], DDP: [COL.T0, -35],
  Logistics: [COL.Market, -35], Tariffs: [560, -35], Duties: [560, 40],
  SupplyContinuity: [COL.T4, 40], Quality: [COL.T3, 40], UsableCapacity: [COL.T2, 40],
  ProductLeadTime: [COL.T1, 40], ShippingLeadTime: [COL.Market, 40],
};
['NaturalHazard', 'HealthOutbreak', 'ConflictMaritime', 'CivilUnrest', 'LabourAction', 'LogisticsFailure',
  'UtilityShortage', 'IndustrialIncident', 'CyberOutage', 'FinancialShock']
  .forEach((id, i) => { LAYOUT[id] = [-500 + i * 112, i % 2 ? 55 : 5]; });

function presetFor(n) {
  if (n.super) return [SUPER_X[n.layer], 15];
  return LAYOUT[n.id] || null;
}
const FONT = 'Inter, -apple-system, BlinkMacSystemFont, sans-serif';

const measureCtx = document.createElement('canvas').getContext('2d');

function nodeBox(n) {
  const fs = n.super ? 32 : 11, fs2 = n.super ? 15 : 7.5;
  measureCtx.font = `${n.super ? 700 : 600} ${fs}px ${FONT}`;
  const w1 = measureCtx.measureText(n.label).width;
  measureCtx.font = `${fs2}px ${FONT}`;
  const lines = n.reach ? String(n.sub || '').split(' · ') : [nodeSub(n)];
  const w2 = Math.max(0, ...lines.map(s => measureCtx.measureText(s).width));
  const padX = n.super ? 16 : n.reach ? 12 : 6, padY = n.super ? 10 : 4;
  n.__lines = lines;
  n.__w = Math.max(w1, w2) + padX * 2;
  n.__h = fs + fs2 * lines.length + padY * 2 + 2;
  return { fs, fs2, w: n.__w, h: n.__h, lines };
}

function draw2DNode(n, ctx) {
  const L = LAYER[n.layer];
  const { fs, fs2, w, h } = nodeBox(n);

  ctx.globalAlpha = nodeAlpha(n);
  ctx.beginPath();
  ctx.roundRect(n.x - w / 2, n.y - h / 2, w, h, n.super || n.reach ? 10 : 5);
  ctx.fillStyle = nodeFill(n);
  ctx.fill();
  const border = nodeBorder(n);
  ctx.lineWidth = border === L.color ? (n.super ? 2 : 1.3) : 3;
  ctx.strokeStyle = border;
  if (!n.super && !n.reach && !EDGES.some(e => e.from === n.id || e.to === n.id)) ctx.setLineDash([3, 2]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = n.__lines || [nodeSub(n)];
  if (n.reach && lines.length > 1) {
    const block = fs + lines.length * fs2 + 2;
    let ty = n.y - block / 2;
    ctx.fillStyle = L.color;
    ctx.font = `600 ${fs}px ${FONT}`;
    ctx.fillText(n.label, n.x, ty + fs / 2);
    ty += fs + 2;
    ctx.fillStyle = THEME.muted;
    ctx.font = `${fs2}px ${FONT}`;
    for (const line of lines) { ctx.fillText(line, n.x, ty + fs2 / 2); ty += fs2; }
  } else {
    ctx.fillStyle = n.super || n.reach ? L.color : INK;
    ctx.font = `${n.super ? 700 : 600} ${fs}px ${FONT}`;
    ctx.fillText(n.label, n.x, n.y - fs2 / 2 - 1);
    const sub = nodeSub(n);
    ctx.fillStyle = n.super && sub !== n.sub ? WARN : THEME.muted;
    ctx.font = `${fs2}px ${FONT}`;
    ctx.fillText(sub, n.x, n.y + fs / 2 + 1);
  }

  if (S.problems && nodeFlagged(n)) {
    const label = n.super ? String(problemCountByLayer[n.layer]) : '!';
    ctx.font = `700 ${n.super ? 12 : 8}px ${FONT}`;
    const tw = ctx.measureText(label).width;
    const bw = Math.max(n.super ? 18 : 12, tw + 8), bh = n.super ? 18 : 12;
    const bx = n.x + w / 2, by = n.y - h / 2;
    ctx.beginPath(); ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, bh / 2);
    ctx.fillStyle = WARN; ctx.fill();
    ctx.fillStyle = THEME.bg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, bx, by + 0.5);
  }
  ctx.globalAlpha = 1;
}

function draw2DLinkLabel(l, ctx) {
  if (!labelVisible(l)) return;
  const s = l.source, t = l.target;
  if (typeof s !== 'object' || s.x === undefined) return;
  const { x, y } = pointOnLink(s, t, curvature(l), 0.42);
  const text = linkText(l), fs = l.kind === 'agg' ? 17 : (S.view === 'layer' ? 11 : 8);
  ctx.font = `600 ${fs}px ${FONT}`;
  const w = ctx.measureText(text).width + 8, h = fs + 6;
  const color = S.trace ? ACCENT : baseColor(l);
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 4);
  ctx.fillStyle = THEME.surface; ctx.fill();
  ctx.lineWidth = 0.8; ctx.strokeStyle = color; ctx.stroke();
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}

let CLUSTERS = [];

function drawClusters(ctx) {
  for (const c of CLUSTERS) {
    ctx.beginPath();
    ctx.roundRect(c.x, c.y, c.w, c.h, 12);
    ctx.fillStyle = rgba(c.color, 0.1);
    ctx.fill();
    ctx.strokeStyle = rgba(c.color, 0.45);
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(c.title, c.x + 12, c.y + 8);
  }
}

function drawBands(ctx, scale) {
  S.collapseHits = [];
  if (S.view === 'layer') { drawClusters(ctx); return; }
  const tl = graph.screen2GraphCoords(0, 0), br = graph.screen2GraphCoords(el.clientWidth, el.clientHeight);
  for (const L of LAYERS) {
    const { y, h } = BANDS[L.id];
    const open = S.expanded.has(L.id);
    ctx.fillStyle = rgba(L.color, 0.09);
    ctx.fillRect(tl.x, y - h / 2, br.x - tl.x, h);
    ctx.strokeStyle = rgba(L.color, 0.3); ctx.lineWidth = 1 / scale;
    ctx.beginPath(); ctx.moveTo(tl.x, y - h / 2); ctx.lineTo(br.x, y - h / 2); ctx.stroke();
    const x = tl.x + 12 / scale, ty = y - h / 2 + 6 / scale;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = L.color; ctx.font = `700 ${14 / scale}px ${FONT}`;
    ctx.fillText(L.label, x, ty);
    if (open) {
      const lw = ctx.measureText(L.label).width;
      ctx.fillStyle = THEME.muted; ctx.font = `600 ${13 / scale}px ${FONT}`;
      const mark = '   · collapse';
      ctx.fillText(mark, x + lw, ty + 1 / scale);
      const mw = ctx.measureText(mark).width;
      S.collapseHits.push({ layer: L.id, x0: x, y0: ty - 2 / scale, x1: x + lw + mw, y1: ty + 18 / scale });
    } else {
      ctx.fillStyle = THEME.muted; ctx.font = `${12 / scale}px ${FONT}`;
      ctx.fillText(L.blurb, x, ty + 18 / scale);
    }
  }
}

function make2D() {
  return ForceGraph()(el)
    .backgroundColor(THEME.bg)
    .autoPauseRedraw(false)
    .nodeCanvasObject((n, ctx) => draw2DNode(n, ctx))
    .nodePointerAreaPaint((n, color, ctx) => {
      ctx.fillStyle = color;
      ctx.fillRect(n.x - (n.__w || 40) / 2, n.y - (n.__h || 20) / 2, n.__w || 40, n.__h || 20);
    })
    .linkCurvature(l => curvature(l))
    .linkDirectionalArrowLength(l => (l.kind === 'agg' ? 12 : 7))
    .linkDirectionalArrowRelPos(0.62)
    .linkDirectionalParticleWidth(5)
    .linkDirectionalParticleSpeed(0.012)
    .linkDirectionalParticleColor(() => ACCENT)
    .linkCanvasObjectMode(() => 'after')
    .linkCanvasObject((l, ctx) => draw2DLinkLabel(l, ctx))
    .onRenderFramePre((ctx, scale) => drawBands(ctx, scale));
}

/* ================= 3D ================= */

const PLANE = 120, X3 = 0.5, Z3 = 1.6, PLANE_W = 680, PLANE_D = 320, PLANE_CX = 20;
const planeY = L => ((LAYERS.length - 1) / 2 - LAYER[L].index) * PLANE;

function make3DNode(n) {
  const s = new SpriteText(n.super ? `${n.label}\n${nodeSub(n)}` : `${n.label}\n${n.sub}`, n.super ? 11 : 5, n.super ? LAYER[n.layer].color : INK);
  s.fontFace = FONT;
  s.fontWeight = n.super ? '700' : '600';
  s.backgroundColor = nodeFill(n);
  s.padding = n.super ? 4 : 2;
  s.borderWidth = n.super ? 0.6 : 0.4;
  s.borderRadius = 3;
  s.borderColor = LAYER[n.layer].color;
  s.material.depthWrite = false;
  n.__sprite = s;
  return s;
}

function make3DLinkLabel(l) {
  const s = new SpriteText(linkText(l), l.kind === 'agg' ? 5 : 3, baseColor(l));
  s.fontFace = FONT; s.fontWeight = '600';
  s.backgroundColor = THEME.surface;
  s.padding = 1; s.borderRadius = 2;
  s.material.depthWrite = false;
  s.visible = labelVisible(l);
  l.__label = s;
  return s;
}

function apply3D() {
  for (const n of graph.graphData().nodes) {
    const s = n.__sprite;
    if (!s) continue;
    s.material.transparent = true;
    s.material.opacity = nodeAlpha(n);
    const b = nodeBorder(n);
    if (s.borderColor !== b) { s.borderColor = b; s.borderWidth = b === LAYER[n.layer].color ? (n.super ? 0.6 : 0.4) : 1.2; }
    const fill = nodeFill(n);
    if (s.backgroundColor !== fill) s.backgroundColor = fill;
    const text = n.super ? `${n.label}\n${nodeSub(n)}` : `${n.label}\n${n.sub}`;
    if (s.text !== text) s.text = text;
    const col = n.super ? LAYER[n.layer].color : INK;
    if (s.color !== col) s.color = col;
  }
  for (const l of graph.graphData().links) {
    if (!l.__label) continue;
    l.__label.visible = labelVisible(l);
    const c = S.trace ? ACCENT : baseColor(l);
    if (l.__label.color !== c) l.__label.color = c;
    const text = linkText(l);
    if (l.__label.text !== text) l.__label.text = text;
    if (l.__label.backgroundColor !== THEME.surface) l.__label.backgroundColor = THEME.surface;
  }
}

function addPlanes(scene) {
  for (const L of LAYERS) {
    const y = planeY(L.id);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PLANE_W, PLANE_D),
      new THREE.MeshBasicMaterial({ color: L.color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(PLANE_CX, y - 4, 0);
    scene.add(mesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: L.color, transparent: true, opacity: 0.4 }));
    edges.rotation.x = -Math.PI / 2;
    edges.position.set(PLANE_CX, y - 4, 0);
    scene.add(edges);
    const label = new SpriteText(L.label, 11, L.color);
    label.fontFace = FONT; label.fontWeight = '700';
    label.position.set(PLANE_CX - PLANE_W / 2 + 70, y + 2, PLANE_D / 2 - 14);
    scene.add(label);
  }
}

function make3D() {
  const g = ForceGraph3D({ controlType: 'orbit' })(el)
    .backgroundColor(THEME.bg)
    .showNavInfo(false)
    .nodeThreeObject(n => make3DNode(n))
    .linkOpacity(1)
    .linkDirectionalArrowLength(l => (l.kind === 'agg' ? 8 : 4))
    .linkDirectionalArrowRelPos(0.62)
    .linkDirectionalParticleWidth(2.2)
    .linkDirectionalParticleSpeed(0.012)
    .linkDirectionalParticleColor(() => ACCENT)
    .linkThreeObjectExtend(true)
    .linkThreeObject(l => make3DLinkLabel(l))
    .linkPositionUpdate((obj, { start, end }) => {
      if (!obj) return;
      obj.position.set(start.x + (end.x - start.x) * 0.42, start.y + (end.y - start.y) * 0.42, start.z + (end.z - start.z) * 0.42);
    });
  addPlanes(g.scene());
  g.cameraPosition({ x: 0, y: 330, z: 760 }, { x: 0, y: 0, z: 0 });
  const c = g.controls();
  c.autoRotate = true;
  c.autoRotateSpeed = 0.6;
  c.addEventListener('start', () => { c.autoRotate = false; });
  return g;
}

/* ================= build / switch ================= */

function collideRadius(n) {
  if (S.mode === '3d') return n.super ? 45 : n.label.length * 1.6 + 8;
  return n.super ? 170 : n.label.length * 3 + 12;
}

function createGraph() {
  if (graph) { graph._destructor(); el.innerHTML = ''; }
  graph = S.mode === '3d' ? make3D() : make2D();
  graph
    .width(el.clientWidth)
    .height(el.clientHeight)
    .nodeLabel(n => nodeCard(n))
    .linkLabel(l => linkCard(l))
    .onNodeHover(n => { S.hoverNode = n || null; el.style.cursor = n ? 'pointer' : ''; refresh(); })
    .onLinkHover(l => { S.hoverLink = l || null; refresh(); })
    .onNodeClick(n => {
      if (n.super) { S.layerId = n.layer; S.expanded.add(n.layer); rebuild(); return; }
      S.selected = S.selected && S.selected.id === n.id ? null : n;
      refresh();
      if (S.view === 'layer') renderLayerList();
      if (S.dataOn) renderDataPanel();
    })
    .onBackgroundClick(ev => {
      if (S.view !== 'layer' && S.mode === '2d' && ev && collapseHit(ev)) return;
      if (S.selected) { S.selected = null; refresh(); if (S.view === 'layer') renderLayerList(); if (S.dataOn) renderDataPanel(); return; }
      if (S.view === 'layer') return;
      if (!S.trace && S.expanded.size) { S.expanded.clear(); rebuild(); setTimeout(fit, 600); }
    })
    .cooldownTicks(120);

  // Every known node has a fixed position; forces only place types added to the JSON later.
  graph.d3Force('charge').strength(-60);
  graph.d3Force('link').strength(0.05);
  graph.d3Force('center', null);
  graph.d3Force('collide', forceCollide(n => collideRadius(n)).strength(0.8));
  if (S.mode === '3d') graph.d3Force('z', forceZ(0).strength(0.05));
  else graph.d3Force('y', forceY(n => bandY(n.layer)).strength(0.5));
  rebuild();
  setTimeout(() => fit(undefined, 0), 50);
}

function rebuild() {
  if (!graph) return;
  layoutBands();
  const data = buildData();
  if (S.view === 'layer') placeLayer(data.nodes);
  else for (const n of data.nodes) {
    const p = presetFor(n);
    if (S.mode === '3d') {
      n.fy = n.y = planeY(n.layer);
      if (p) { n.fx = n.x = p[0] * X3; n.fz = n.z = p[1] * Z3; } else { delete n.fx; delete n.fz; }
    } else {
      delete n.fz;
      if (p) { n.fx = n.x = p[0]; n.fy = n.y = bandY(n.layer) + p[1]; } else { delete n.fx; delete n.fy; }
    }
  }
  S.hoverNode = null; S.hoverLink = null;
  computeFocus();
  graph.graphData(data);
  refresh();
  renderLayerChips();
  if (S.expanded.size || innerWidth < 1200 || innerHeight < 900) $('legend').classList.add('mini');
}

const COL_GAP = 108, ROW_GAP = 22, PAD_X = 18, PAD_TOP = 32, PAD_BOT = 16;

function placeLayer(nodes) {
  const id = S.layerId;
  const spec = (LAYER_CLUSTERS[id] || []).map(col => ({
    title: col.title,
    nodes: col.ids.map(i => nodes.find(n => n.id === i)).filter(Boolean),
    reach: false,
  }));
  const listed = new Set((LAYER_CLUSTERS[id] || []).flatMap(col => col.ids));
  const rest = nodes.filter(n => !n.reach && !listed.has(n.id));
  if (rest.length) spec.push({ title: 'Other', nodes: rest, reach: false });
  const reaches = nodes.filter(n => n.reach);
  if (reaches.length) spec.push({ title: 'Reaches', nodes: reaches, reach: true });

  measureCtx.font = `700 14px ${FONT}`;
  const cols = spec.filter(col => col.nodes.length).map(col => {
    for (const n of col.nodes) nodeBox(n);
    const w = Math.max(measureCtx.measureText(col.title).width + 8, ...col.nodes.map(n => n.__w));
    const h = PAD_TOP + col.nodes.reduce((s, n) => s + n.__h, 0) + ROW_GAP * Math.max(0, col.nodes.length - 1) + PAD_BOT;
    return { ...col, w, h };
  });
  const maxH = Math.max(0, ...cols.map(c => c.h));
  let x = 0;
  CLUSTERS = cols.map(col => {
    const y0 = (maxH - col.h) / 2;
    let y = y0 + PAD_TOP;
    const cx = x + PAD_X + col.w / 2;
    for (const n of col.nodes) {
      n.fx = n.x = cx;
      n.fy = n.y = y + n.__h / 2;
      delete n.fz;
      y += n.__h + ROW_GAP;
    }
    const cluster = {
      title: col.title, x, y: y0, w: col.w + PAD_X * 2, h: col.h,
      color: col.reach ? THEME.muted : LAYER[id].color,
    };
    x += cluster.w + COL_GAP;
    return cluster;
  });
}

function fit(filter, ms = 700) {
  if (!graph) return;
  if (S.view === 'layer' && S.mode !== '3d') {
    const ns = graph.graphData().nodes.filter(n => n.x !== undefined);
    if (!ns.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const n of ns) {
      const box = nodeBox(n), w = box.w / 2, h = box.h / 2;
      x0 = Math.min(x0, n.x - w); x1 = Math.max(x1, n.x + w);
      y0 = Math.min(y0, n.y - h); y1 = Math.max(y1, n.y + h);
    }
    for (const c of CLUSTERS) {
      x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x + c.w);
      y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y + c.h);
    }
    x0 -= 16; x1 += 16; y0 -= 12; y1 += 12;
    const W = el.clientWidth, H = el.clientHeight;
    const fitK = Math.min((W - 32) / (x1 - x0 || 1), (H - 28) / (y1 - y0 || 1));
    // A short layer stays at most 1.45. Below 0.56 the names get hard to read, so show the
    // start of the map at that size and let the rest be panned into view.
    const readable = 0.56;
    const zoom = Math.min(1.45, Math.max(fitK, readable));
    const cy = (y0 + y1) / 2;
    const cx = fitK < readable ? x0 + (W / 2 - 28) / zoom : (x0 + x1) / 2;
    graph.centerAt(cx, cy);
    graph.zoom(zoom, ms);
    return;
  }
  if (S.mode === '3d') { graph.zoomToFit(ms, 30, filter); return; }
  const ns = graph.graphData().nodes.filter(n => n.x !== undefined && (!filter || filter(n)));
  if (!ns.length) return;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const n of ns) {
    const box = nodeBox(n), w = box.w / 2, h = box.h / 2;
    x0 = Math.min(x0, n.x - w); x1 = Math.max(x1, n.x + w);
    y0 = Math.min(y0, n.y - h); y1 = Math.max(y1, n.y + h);
  }
  if (!filter) {
    const top = BANDS[LAYERS[0].id], bottom = BANDS[LAYERS[LAYERS.length - 1].id];
    y0 = Math.min(y0, top.y - top.h / 2); y1 = Math.max(y1, bottom.y + bottom.h / 2);
  }
  const W = el.clientWidth, H = el.clientHeight;
  const k = Math.min((W - 64) / (x1 - x0), (H - 32) / (y1 - y0), 3);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // zoom() keeps the current center, so place the center first, then scale.
  graph.centerAt(cx, cy);
  graph.zoom(k, ms);
}

function switchMode(mode) {
  if (mode === S.mode || (S.view === 'layer' && mode === '3d')) return;
  S.mode = mode;
  const fresh = new Map();
  for (const [id, n] of nodeCache) {
    fresh.set(id, { id, label: n.label, sub: n.sub, layer: n.layer, super: n.super, x: n.x, y: S.mode === '3d' ? undefined : n.y, z: n.z });
  }
  nodeCache = fresh;
  $('b2d').classList.toggle('on', mode === '2d');
  $('b3d').classList.toggle('on', mode === '3d');
  createGraph();
}

/* ================= walker ================= */

function walk(route) {
  const fwd = new Set(route.follow_forward || []), back = new Set(route.follow_backward || []);
  const concerns = route.concerns || [];
  const maxH = Math.max(1, Math.min(route.max_hops || 4, 6));
  const ok = e => !concerns.length || !(e.concerns || []).length || e.concerns.some(c => concerns.includes(c));
  const seen = new Set(), edgeSeen = new Set(), traversed = [];
  const queue = route.entry_nodes.map(id => ({ id, mode: 'both', d: 0 }));
  queue.forEach(x => seen.add(x.id + '|both'));
  while (queue.length) {
    const { id, mode, d } = queue.shift();
    if (d >= maxH) continue;
    for (const e of EDGES) {
      let other, m;
      if (mode !== 'back' && e.from === id && fwd.has(e.verb)) { other = e.to; m = 'fwd'; }
      else if (mode !== 'fwd' && e.to === id && back.has(e.verb)) { other = e.from; m = 'back'; }
      else continue;
      if (!ok(e)) continue;
      if (!edgeSeen.has(e.id)) { edgeSeen.add(e.id); traversed.push({ e, a: id, b: other, d: d + 1 }); }
      const k = other + '|' + m;
      if (!seen.has(k)) { seen.add(k); queue.push({ id: other, mode: m, d: d + 1 }); }
    }
  }
  const reached = new Set(route.entry_nodes);
  traversed.forEach(h => reached.add(h.b));
  let live = new Set(traversed.map(h => h.e.id));
  if ((route.targets || []).length) {
    const reach = new Set(route.targets);
    let grew = true;
    while (grew) {
      grew = false;
      for (const h of traversed) if (reach.has(h.b) && !reach.has(h.a)) { reach.add(h.a); grew = true; }
    }
    live = new Set(traversed.filter(h => reach.has(h.b)).map(h => h.e.id));
  }
  return { traversed, live, reached };
}

function findGaps(route, res, dropped) {
  const gaps = [];
  if (dropped.length) gaps.push(`The route was adjusted: ${dropped.join('; ')}.`);
  if (!res.traversed.length) gaps.push('The walk found no links to follow from the entry nodes with these rules.');
  for (const c of route.concerns || []) {
    const cid = CONCEPT_FOR_CONCERN[c];
    if (!cid || !D.concept_registry.some(x => x.id === cid)) {
      gaps.push(`No concept for “${pretty(c)}” in concept_registry. The walk relied on edge tags alone; nothing in the ontology defines what “${pretty(c)}” covers.`);
    }
  }
  const scoped = new Set(D.concept_registry.flatMap(c => c.scope.edges.map(s => `${s.from}|${s.verb}|${s.to}`)));
  const live = res.traversed.filter(h => res.live.has(h.e.id));
  const outside = live.filter(h => !scoped.has(`${h.e.from}|${h.e.verb}|${h.e.to}`)).length;
  if (live.length && outside) gaps.push(`${outside} of ${live.length} useful hops are outside every concept scope in concept_registry, so a router driven by concepts alone would miss them.`);
  const missed = (route.targets || []).filter(t => !res.reached.has(t));
  if (missed.length) {
    const allVerbs = D.verb_registry.map(v => v.verb).filter(v => v !== 'subtype_of');
    const wide = walk({ ...route, follow_forward: allVerbs, follow_backward: route.follow_backward, concerns: [], max_hops: 6, targets: missed });
    const reachable = missed.filter(t => wide.reached.has(t));
    const unreachable = missed.filter(t => !wide.reached.has(t));
    if (reachable.length) {
      const extra = [...new Set(wide.traversed.filter(h => wide.live.has(h.e.id)).map(h => h.e.verb))]
        .filter(v => !(route.follow_forward || []).includes(v));
      const why = extra.length ? `also follows ${extra.map(v => `${v} (${VERB_SHORT[v] || v})`).join(', ')}` : 'drops the concern filter';
      gaps.push(`The route never reached ${reachable.join(', ')}, but the ontology does connect them: the walk gets there if it ${why}. This is a routing miss, not an ontology gap.`);
    }
    if (unreachable.length) gaps.push(`${unreachable.join(', ')} cannot be reached from the entry nodes by any forward link. That is a real gap in the ontology.`);
  }
  const dead = res.traversed.length - res.live.size;
  if (dead > 0) gaps.push(`${dead} hop${dead > 1 ? 's were dead ends' : ' was a dead end'} (never leading to a target).`);
  return gaps;
}

/* ================= trace playback ================= */

function stopTimer() { clearInterval(S.timer); S.timer = null; $('cPlay').innerHTML = '&#9654;'; }

function setStep(k) {
  const T = S.trace;
  T.step = Math.max(0, Math.min(k, T.traversed.length));
  refresh();
  const N = T.traversed.length;
  if (T.step === 0) {
    $('capStep').textContent = `Start · ${N} hops`;
    $('capHop').innerHTML = T.route.entry_nodes.map(id => `<b>${esc(id)}</b>`).join(', ');
    $('capNote').textContent = T.route.why || '';
  } else {
    const h = T.traversed[T.step - 1];
    $('capStep').textContent = `Step ${T.step} of ${N}`;
    $('capHop').innerHTML = sentenceHtml(h.e) + (h.a === h.e.from ? '' : ' <span class="v">(walked backwards)</span>');
    $('capNote').textContent = [concernText(h.e).trim(), h.e.note, T.live.has(h.e.id) ? '' : 'Dead end: leads nowhere the question needs.']
      .filter(Boolean).join(' — ');
  }
  document.querySelectorAll('#panel ol.hops li').forEach((li, i) => li.classList.toggle('cur', i + 1 === T.step));
  renderLayerList();
}

function play() {
  stopTimer();
  const T = S.trace;
  if (T.step >= T.traversed.length) setStep(0);
  $('cPlay').innerHTML = '&#10074;&#10074;';
  S.timer = setInterval(() => {
    if (!S.trace || S.trace.step >= S.trace.traversed.length) { stopTimer(); return; }
    setStep(S.trace.step + 1);
  }, 1500);
}

function goToHop(k) {
  if (!S.trace) return;
  stopTimer();
  setStep(k);
  const h = S.trace.traversed[k - 1];
  if (!h) return;
  const n = nodeCache.get(h.e.to);
  if (!n || n.x === undefined) return;
  if (S.mode === '2d') graph.centerAt(n.x, n.y, 700);
  else {
    const cam = graph.camera().position, dx = cam.x - n.x, dy = cam.y - n.y, dz = cam.z - n.z;
    const r = Math.hypot(dx, dy, dz) || 1, dist = 260;
    graph.controls().autoRotate = false;
    graph.cameraPosition({ x: n.x + dx / r * dist, y: n.y + dy / r * dist, z: n.z + dz / r * dist }, n, 900);
  }
}

function startTrace(route, ctx) {
  stopTimer();
  if (S.view !== 'overview') {
    S.view = 'overview';
    updateViewChrome();
  }
  const res = walk(route);
  S.selected = null;
  S.trace = { route, ...res, step: 0, ctx };
  const ids = new Set(route.entry_nodes);
  res.traversed.forEach(h => { ids.add(h.e.from); ids.add(h.e.to); });
  ids.forEach(id => S.expanded.add(layerOf[id]));
  if (S.mode === '3d') graph.controls().autoRotate = false;
  rebuild();
  $('caption').style.display = 'block';
  setStep(0);
  setTimeout(() => fit(n => ids.has(n.id)), 700);
  setTimeout(play, 1400);
  if (S.dataOn) renderDataPanel();
  return res;
}

function clearTrace() {
  stopTimer();
  S.trace = null;
  $('caption').style.display = 'none';
}

/* ================= panel ================= */

function renderAnswer(text) {
  const lines = esc(text).split('\n');
  let html = '', inList = false;
  for (let line of lines) {
    line = line.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[(\d+(?:\s*[,–-]\s*\d+)*)\]/g, (_, nums) =>
        nums.split(/\s*,\s*/).map(n => `<span class="cite" data-hop="${parseInt(n, 10)}">${esc(n)}</span>`).join(''));
    const m = line.match(/^\s*[-*•]\s+(.*)/);
    if (m) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${m[1]}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    html += line.trim() ? `<p>${line}</p>` : '';
  }
  return html + (inList ? '</ul>' : '');
}

function layoutGraph() {
  if (graph) graph.width(el.clientWidth).height(el.clientHeight);
}

function renderLayerChips() {
  const was = document.body.classList.contains('has-layers');
  const now = S.expanded.size > 0;
  document.body.classList.toggle('has-layers', now);
  $('openLayers').innerHTML = [...S.expanded].map(id => {
    const L = LAYER[id];
    return `<button class="chip" type="button" data-collapse="${esc(id)}" style="border-color:${L.color};color:${L.color}">${esc(L.label)} ×</button>`;
  }).join('');
  layoutGraph();
  if (was !== now && graph) requestAnimationFrame(() => fit(undefined, 0));
}

function collapseLayer(id) {
  if (!S.expanded.delete(id)) return;
  rebuild();
  setTimeout(() => fit(undefined, 0), 50);
}

function collapseHit(ev) {
  const rect = el.getBoundingClientRect();
  const p = graph.screen2GraphCoords(ev.clientX - rect.left, ev.clientY - rect.top);
  const hit = S.collapseHits.find(h => p.x >= h.x0 && p.x <= h.x1 && p.y >= h.y0 && p.y <= h.y1);
  if (!hit) return false;
  collapseLayer(hit.layer);
  return true;
}

function applyTheme(name) {
  const next = THEMES[name] ? name : 'dark';
  Object.assign(THEME, THEMES[next]);
  ACCENT = THEME.accent; WARN = THEME.warn; INK = THEME.ink;
  BG = parseInt(THEME.bg.slice(1), 16);
  document.documentElement.dataset.theme = next;
  localStorage.setItem('harness.theme', next);
  const btn = $('bTheme');
  if (btn) { btn.textContent = next === 'dark' ? 'Light' : 'Dark'; btn.title = next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'; }
  if (graph) { graph.backgroundColor(THEME.bg); refresh(); }
  if (D) buildLegend();
}

function sheetsOnHop(sheets, edge) {
  if (!sheets || !edge) return '';
  const names = [];
  for (const s of sheets) {
    const types = s.types || [];
    if (!types.includes(edge.from) && !types.includes(edge.to)) continue;
    const label = s.title || s.sheet;
    if (!names.includes(label)) names.push(label);
  }
  return names.length ? ` · ${names.join(', ')}` : '';
}

function messageBody(p, interactive) {
  const r = p.route || { entry_nodes: [], why: '' };
  const chip = id => {
    const L = byId[id] ? LAYER[layerOf[id]] : null;
    return `<span class="chip" data-node="${esc(id)}" style="border-color:${L ? L.color : '#ccc'};color:${L ? L.color : '#999'}">${esc(id)}</span>`;
  };
  const verbs = [...(r.follow_forward || []).map(v => `${VERB_SHORT[v] || v} →`), ...(r.follow_backward || []).map(v => `← ${VERB_SHORT[v] || v}`)];
  const modeLabel = p.askMode === 'data' ? 'Path + data' : 'Path';
  let body = `<h3>${esc(p.question)}</h3><div class="where">${esc(modeLabel)}</div>`;
  if (r.why || (r.entry_nodes || []).length) {
    body += `<h5>How it was routed${p.demo ? ' (demo, no model)' : ''}</h5><div>${esc(r.why || '')}</div>
      <div style="margin-top:6px">Start at ${(r.entry_nodes || []).map(chip).join('') || '<i>nothing</i>'}</div>
      <div>Follows: ${verbs.map(v => `<span class="chip plain">${esc(v)}</span>`).join('') || '<i>none</i>'}</div>
      ${(r.concerns || []).length ? `<div>Only links tagged: ${r.concerns.map(c => `<span class="chip plain">${esc(pretty(c))}</span>`).join('')}</div>` : ''}
      ${(r.targets || []).length ? `<div>Aiming for ${r.targets.map(chip).join('')}</div>` : ''}`;
  }
  if ((p.gaps || []).length) body += `<h5>Where the ontology is thin</h5>${p.gaps.map(g => `<div class="gap">${esc(g)}</div>`).join('')}`;
  body += '<h5>Answer</h5>';
  if (p.loading) body += `<div><span class="spinner"></span>${esc(p.loading)}</div>`;
  else if (p.error) body += `<div class="err">${esc(p.error)}</div>`;
  else if (p.answer) body += `<div class="answer">${renderAnswer(p.answer)}</div>`;
  if ((p.sheets || []).length) {
    body += `<h5>Tables on this path</h5>${p.sheets.map(s =>
      `<div class="where">${esc(s.title)} · ${esc(String(s.file).split('/').pop())} · ${esc(s.sheet)} · ${s.shown} of ${s.row_count} rows</div>`).join('')}`;
  }
  if (p.dataNote) body += `<div class="gap">${esc(p.dataNote)}</div>`;
  if (interactive && S.trace) {
    const T = S.trace;
    body += `<h5>Path · ${T.traversed.length} hops</h5><ol class="hops">${T.traversed.map((h, i) =>
      `<li data-hop="${i + 1}" class="${T.live.has(h.e.id) ? '' : 'dead'}"><span class="n">${i + 1}</span><span>${sentenceHtml(h.e)}${esc(concernText(h.e))}${esc(sheetsOnHop(p.sheets, h.e))}${T.live.has(h.e.id) ? '' : ' · dead end'}</span></li>`).join('')}</ol>`;
  }
  if (p.raw) body += `<details><summary>Raw route from the model</summary><pre>${esc(p.raw)}</pre></details>`;
  return body;
}

function renderThread() {
  const thread = $('thread');
  if (!S.messages.length) {
    thread.innerHTML = `<p class="lead">Click a layer to open it. On an open layer, click “collapse” by its name, or the chip above the graph, to close just that one.</p>
      <div class="starters">${DEMOS.map((d, i) => `<button class="btn" type="button" data-demo="${i}">${esc(d.label)}</button>`).join('')}</div>`;
    return;
  }
  thread.innerHTML = S.messages.map(p =>
    `<article class="msg">${messageBody(p, !!(S.trace && S.trace.ctx.msgId === p.id))}</article>`).join('');
  thread.scrollTop = thread.scrollHeight;
}

const nodeInflight = {};

function previewValues(sheet) {
  const cols = sheet.columns.map((c, i) => ({ c, i })).filter(x => x.c);
  const vals = [];
  for (const row of sheet.rows) {
    for (const col of cols) {
      const v = row[col.i];
      if (v && vals.length < 3) vals.push(v);
    }
    if (vals.length >= 3) break;
  }
  return vals;
}

function dataHoverHtml(id) {
  const hit = S.dataCache[id];
  if (!hit) {
    fetchNode(id);
    return '<div class="datahover"><div class="k">Data</div><div class="more">Loading sheets…</div></div>';
  }
  if (hit.error) return `<div class="datahover"><div class="k">Data</div><div class="issue">${esc(hit.error)}</div></div>`;
  if (!hit.sheets.length) return '<div class="datahover"><div class="k">Data</div><div class="more">No sheet is mapped to this type.</div></div>';
  const blocks = hit.sheets.slice(0, 2).map(s => {
    const names = s.columns.filter(Boolean);
    const shown = names.slice(0, 6).join(', ') + (names.length > 6 ? ` +${names.length - 6}` : '');
    const vals = previewValues(s);
    return `<div class="k">${esc(s.sheet)}</div><div class="attrs">${esc(shown)}</div><div>${vals.length ? vals.map(esc).join(' · ') : '—'}</div>`;
  }).join('');
  const extra = hit.sheets.length > 2 ? `<div class="more">${hit.sheets.length - 2} more sheets in the sidebar.</div>` : '';
  return `<div class="datahover"><div class="k">Data</div>${blocks}${extra}</div>`;
}

function paintHover(id) {
  const tip = document.querySelector('.float-tooltip-kap, .scene-tooltip');
  if (!tip || !S.hoverNode || S.hoverNode.id !== id || !S.dataOn) return;
  tip.innerHTML = nodeCard(S.hoverNode);
}

async function fetchNode(id) {
  if (S.dataCache[id]) return S.dataCache[id];
  if (nodeInflight[id]) return nodeInflight[id];
  nodeInflight[id] = fetch('/api/data/node?id=' + encodeURIComponent(id) + '&limit=8')
    .then(r => r.json().then(d => {
      if (!r.ok) throw new Error(d.error || 'Could not read the sheets.');
      return d;
    }))
    .then(d => {
      S.dataCache[id] = d;
      delete nodeInflight[id];
      paintHover(id);
      return d;
    })
    .catch(e => {
      delete nodeInflight[id];
      S.dataCache[id] = { id, sheets: [], error: e.message };
      paintHover(id);
      return S.dataCache[id];
    });
  return nodeInflight[id];
}

function sheetTableHtml(s, open) {
  const cols = s.columns.map((c, i) => ({ c, i })).filter(x => x.c);
  const head = cols.map(x => `<th>${esc(x.c)}</th>`).join('');
  const body = s.rows.map(r => `<tr>${cols.map(x => `<td>${esc(r[x.i] || '')}</td>`).join('')}</tr>`).join('');
  const empty = s.row_count ? '' : '<div class="more">No rows for this type.</div>';
  return `<details ${open ? 'open' : ''}><summary>${esc(s.title || s.sheet)} <span class="where">${esc(s.file.split('/').pop())} · ${s.shown} of ${s.row_count}</span></summary>
    ${s.note ? `<div class="more">${esc(s.note)}</div>` : ''}${empty}
    ${s.rows.length ? `<div class="data-scroll"><table class="data-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>` : ''}
  </details>`;
}

async function renderDataPanel() {
  const box = $('dataView');
  if (!box) return;
  if (!S.dataOn || S.tab === 'questions') { box.hidden = true; return; }
  box.hidden = false;
  const token = ++S.dataToken;
  const sel = S.selected && !S.selected.super && !S.selected.reach ? S.selected.id : '';
  box.innerHTML = `<h3>Data</h3><p class="lead">${sel ? esc(sel) : 'Select a type. The sheets mapped to it are listed here.'}</p><div id="dataNode"></div><h5>Context</h5><div id="dataCtx">Loading…</div>`;
  if (sel) {
    $('dataNode').innerHTML = '<p class="lead">Loading sheets…</p>';
    const data = await fetchNode(sel);
    if (token !== S.dataToken) return;
    const node = $('dataNode');
    if (!node) return;
    if (data.error) node.innerHTML = `<p class="err">${esc(data.error)}</p>`;
    else if (!data.sheets.length) node.innerHTML = '<p class="lead">No sheet is mapped to this type.</p>';
    else node.innerHTML = data.sheets.map((s, i) => sheetTableHtml(s, i < 2)).join('');
  }
  try {
    if (!S.dataContext) {
      const r = await fetch('/api/data/context?limit=5');
      S.dataContext = await r.json();
      if (!r.ok) throw new Error(S.dataContext.error || 'Could not read the context packs.');
    }
  } catch (e) {
    if (token !== S.dataToken) return;
    const ctx = $('dataCtx');
    if (ctx) ctx.innerHTML = `<p class="err">${esc(e.message)}</p>`;
    return;
  }
  if (token !== S.dataToken) return;
  const ctx = $('dataCtx');
  if (!ctx) return;
  const packs = (S.dataContext && S.dataContext.packs) || [];
  ctx.innerHTML = packs.map(p => `<h5>${esc(p.title)}</h5>${p.sheets.map(s => sheetTableHtml(s, false)).join('')}`).join('')
    || '<p class="lead">No context packs in the mapping.</p>';
}

function setData(on) {
  S.dataOn = !!on;
  $('bDataView').classList.toggle('on', S.dataOn);
  if (S.dataOn) renderDataPanel();
  else {
    $('dataView').hidden = true;
  }
}

const QGROUPS = [
  ['answerable', 'Answerable'],
  ['proxy', 'Answerable with proxy'],
  ['guardrail', 'Guardrail'],
];

function questionBadge(q) {
  if (q.kind === 'guardrail') return 'Decline';
  if (q.kind === 'proxy') return 'One baseline';
  return '';
}

function questionRowsHtml() {
  const list = S.questions || [];
  const needle = (S.qFilter || '').trim().toLowerCase();
  let html = '';
  for (const [kind, label] of QGROUPS) {
    const rows = list.filter(q => q.kind === kind && (!needle || `${q.id} ${q.module} ${q.human}`.toLowerCase().includes(needle)));
    if (!rows.length) continue;
    html += `<h5>${esc(label)} · ${rows.length}</h5>`;
    html += rows.map(q => {
      const badge = questionBadge(q);
      return `<button type="button" class="qrow" data-q="${esc(q.id)}"><b>${esc(q.id)}</b> <span class="where">${esc(q.module)}${badge ? ' · ' + esc(badge) : ''}</span><div>${esc(q.human)}</div></button>`;
    }).join('');
  }
  return html || '<p class="lead">No question matches that filter.</p>';
}

function renderQuestions() {
  const box = $('questionsView');
  if (!box) return;
  document.body.classList.toggle('q-open', S.tab === 'questions' && !!S.qRun);
  if (!S.questions) {
    box.innerHTML = '<p class="lead">Loading the question bank…</p>';
    return;
  }
  if (S.qRun) {
    box.innerHTML = questionResultHtml(S.qRun);
    return;
  }
  const counts = QGROUPS.map(([kind, label]) => `${listCount(kind)} ${label.toLowerCase()}`).join(' · ');
  box.innerHTML = `<h3>Questions</h3><p class="lead">Each one runs twice: with the ontology walk and the rows it reaches, and from the named sheets alone. ${esc(counts)}.</p>
    <input id="qFilter" placeholder="Filter by id, module, or wording" value="${esc(S.qFilter || '')}">
    <div id="qRows">${questionRowsHtml()}</div>`;
}

function listCount(kind) {
  return (S.questions || []).filter(q => q.kind === kind).length;
}

function tokenLine(part) {
  const usage = part && part.usage;
  if (!usage || usage.total_tokens == null) return '';
  const num = value => Number(value || 0).toLocaleString('en-US');
  let text = `Tokens: prompt ${num(usage.prompt_tokens)}, completion ${num(usage.completion_tokens)}, total ${num(usage.total_tokens)}.`;
  if (part.routeUsage && part.routeUsage.total_tokens != null) {
    text += ` Route call ${num(part.routeUsage.total_tokens)}`;
    if (part.answerUsage && part.answerUsage.total_tokens != null) text += `, answer call ${num(part.answerUsage.total_tokens)}`;
    text += '.';
  }
  return `<div class="where">${esc(text)}</div>`;
}

function questionResultHtml(run) {
  const q = run.q;
  const badge = questionBadge(q) || 'Answer';
  const col = (title, part) => {
    let body = '<p class="lead"><span class="spinner"></span>Asking…</p>';
    if (part.error) body = `<p class="err">${esc(part.error)}</p>`;
    else if (part.text) body = `<div class="answer">${renderAnswer(part.text)}</div>`;
    const hops = part.hops != null ? `<div class="where">${part.hops} hops on the graph</div>` : '';
    return `<div><h5>${title}</h5>${hops}${body}${tokenLine(part)}</div>`;
  };
  return `<button class="btn" type="button" data-q-back>Back</button>
    <div class="where">${esc(q.id)} · ${esc(q.module)} · ${esc(badge)}</div>
    <h3>${esc(q.human)}</h3>
    ${q.files_text ? `<div class="where">${esc(q.files_text)}</div>` : ''}
    ${q.kind === 'proxy' ? '<div class="gap">Comparison. Only one baseline is in the repository.</div>' : ''}
    ${q.kind === 'guardrail' ? `<div class="gap">Guardrail. The expected answer is a decline. ${esc(q.behavior || '')}</div>` : ''}
    <div class="qcols">${col('With ontology', run.ontology)}${col('Data only', run.data)}</div>`;
}

async function loadQuestions() {
  if (S.questions) return;
  try {
    const r = await fetch('/api/questions');
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Could not read the question bank.');
    S.questions = d.questions || [];
  } catch (e) {
    S.questions = [];
    $('questionsView').innerHTML = `<p class="err">${esc(e.message)}</p>`;
    return;
  }
  if (S.tab === 'questions') renderQuestions();
}

function sheetsText(pack) {
  const sheets = (pack && pack.sheets) || [];
  const summaries = [];
  const samples = [];
  for (const s of sheets) {
    const cols = s.columns.map((c, i) => ({ c, i })).filter(x => x.c);
    if (s.summary) {
      summaries.push(`FULL POPULATION for ${s.file} · ${s.sheet} — ${s.row_count} rows. Quote these figures for any total, rank, or share.\n${s.summary}\n`);
    }
    let sample = `Sample of ${s.file} · ${s.sheet} — ${s.shown} of ${s.row_count} rows. These lines are examples, not the population. Do not add them up.\n`;
    sample += cols.map(x => x.c).join(' | ') + '\n';
    for (const row of s.rows) sample += cols.map(x => String(row[x.i] ?? '').replace(/\|/g, '/')).join(' | ') + '\n';
    sample += '\n';
    samples.push(sample);
  }
  let out = summaries.join('\n');
  for (const sample of samples) {
    if (out.length + sample.length > 32000) {
      out += '(further sample rows omitted; the full-population figures above still cover every matching row)\n';
      break;
    }
    out += sample;
  }
  if (pack && pack.omitted) out += `(${pack.omitted} more tables matched and were left out)\n`;
  return out || '(no matching rows in the repository)';
}

function questionExtra(q) {
  if (q.kind === 'guardrail') {
    return `This is a guardrail. Decline, clarify, or redirect. Expected behaviour: ${q.behavior || q.expected || 'refuse'}. Do not answer with another tenant's figures.`;
  }
  if (q.kind === 'proxy') {
    return 'Only one baseline is in this repository (A_clean_base). If the question needs a second scenario, say that scenario is not in the repo.';
  }
  return '';
}

async function sheetsFor(body) {
  const r = await fetch('/api/data/slice', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'Could not read the sheets.');
  return d;
}

async function answerDataOnly(q) {
  const pack = await sheetsFor({ mode: 'data', files: q.files, sheets: q.sheets, limit: 6 });
  return chat([
    { role: 'system', content: `Answer using only the tables below. Quote the FULL POPULATION figures for any total, rank, or share. The sample rows are examples, not the population; do not add them up. Do not invent a path through an ontology, and do not name types, layers, or hops. If a figure is not in the tables, say it is not in the repository. Be concise: a short paragraph or a few bullets. ${questionExtra(q)}` },
    { role: 'user', content: `Question: ${q.human}\n\nTables:\n${sheetsText(pack)}` },
  ], false);
}

async function answerWithOntology(q) {
  const routed = await chat([{ role: 'system', content: routePrompt() }, { role: 'user', content: q.human }], false);
  let route, dropped;
  try {
    ({ route, dropped } = validateRoute(parseJSON(routed.text)));
  } catch (e) {
    return { error: e.message, usage: routed.usage, routeUsage: routed.usage };
  }
  if (!route.entry_nodes.length) {
    return { error: 'The model picked no valid entry node, so there is nothing to walk.', raw: routed.text, usage: routed.usage, routeUsage: routed.usage };
  }
  const res = startTrace(route, { question: q.human, source: 'questions' });
  const gaps = findGaps(route, res, dropped);
  const ids = new Set(route.entry_nodes);
  res.traversed.forEach(h => { ids.add(h.e.from); ids.add(h.e.to); });
  let pack;
  try {
    pack = await sheetsFor({ mode: 'ontology', types: [...ids], files: q.files, sheets: q.sheets, limit: 6 });
  } catch (e) {
    return { error: e.message, usage: routed.usage, routeUsage: routed.usage };
  }
  const hops = res.traversed.map((h, i) => `[${i + 1}] ${sentence(h.e)}`).join('\n');
  let answered;
  try {
    answered = await chat([
    { role: 'system', content: `You are the Ask ISSAC harness. Answer using the walked subgraph and the tables. Cite hops as [n]. Quote the FULL POPULATION figures for any total, rank, or share. The sample rows are examples, not the population; do not add them up. Do not invent numbers that are not in the full-population figures or the sample. Be concise. ${questionExtra(q)}` },
    { role: 'user', content: `Question: ${q.human}\n\nRoute: ${route.why}\nHops:\n${hops || '(none)'}\n\nGaps:\n${(gaps || []).join('\n') || '(none)'}\n\nTables:\n${sheetsText(pack)}` },
  ], false);
  } catch (e) {
    return { error: e.message, usage: routed.usage, routeUsage: routed.usage };
  }
  return {
    text: answered.text,
    hops: res.traversed.length,
    usage: addUsage(routed.usage, answered.usage),
    routeUsage: routed.usage,
    answerUsage: answered.usage,
  };
}

function sameQuestion(id) {
  return S.qRun && S.qRun.q.id === id;
}

async function runQuestion(q) {
  S.qRun = { q, ontology: { loading: true }, data: { loading: true } };
  document.body.classList.add('q-open');
  layoutGraph();
  renderQuestions();
  try { S.config = await (await fetch('/api/config')).json(); updateKeyState(); } catch { /* static server */ }
  if (!S.config.has_key) {
    const error = 'No OpenRouter key. Put OPENROUTER_API_KEY in .env next to server.py, then ask again.';
    if (!sameQuestion(q.id)) return;
    S.qRun.ontology = { error };
    S.qRun.data = { error };
    renderQuestions();
    return;
  }
  if (!$('model').value.trim() && !S.config.default_model) {
    const error = 'Type an OpenRouter model id on the Chat tab, or set OPENROUTER_MODEL in .env.';
    if (!sameQuestion(q.id)) return;
    S.qRun.ontology = { error };
    S.qRun.data = { error };
    renderQuestions();
    return;
  }
  answerDataOnly(q).then(res => {
    if (!sameQuestion(q.id)) return;
    S.qRun.data = { text: res.text, usage: res.usage };
    renderQuestions();
  }).catch(e => {
    if (!sameQuestion(q.id)) return;
    S.qRun.data = { error: e.message };
    renderQuestions();
  });
  answerWithOntology(q).then(res => {
    if (!sameQuestion(q.id)) return;
    S.qRun.ontology = {
      error: res.error, text: res.text, hops: res.hops,
      usage: res.usage, routeUsage: res.routeUsage, answerUsage: res.answerUsage,
    };
    renderQuestions();
  }).catch(e => {
    if (!sameQuestion(q.id)) return;
    S.qRun.ontology = { error: e.message };
    renderQuestions();
  });
}

function showTab(tab) {
  S.tab = tab;
  const marks = tab === 'improvements';
  const marksChanged = S.problems !== marks;
  S.problems = marks;
  $('tabChat').classList.toggle('on', tab === 'chat');
  $('tabQuestions').classList.toggle('on', tab === 'questions');
  $('tabImprove').classList.toggle('on', tab === 'improvements');
  $('chatView').hidden = tab !== 'chat';
  $('questionsView').hidden = tab !== 'questions';
  $('improveView').hidden = tab !== 'improvements';
  document.body.classList.toggle('q-open', tab === 'questions' && !!S.qRun);
  if (tab === 'chat') renderThread();
  else if (tab === 'questions') { loadQuestions(); renderQuestions(); }
  else renderProblems();
  if (S.dataOn) renderDataPanel();
  else if ($('dataView')) $('dataView').hidden = true;
  layoutGraph();
  if (marksChanged && graph) refresh();
}

function renderProblems() {
  const nodes = Object.entries(NODE_ISSUES);
  const groups = new Map();
  for (const e of EDGES) {
    const issue = edgeIssue(e);
    if (!issue) continue;
    if (!groups.has(issue)) groups.set(issue, []);
    groups.get(issue).push(e);
  }
  let body = `<h3>Improvements</h3><p class="lead">Audit findings in this ontology. Click a type to open its layer.</p>`;
  body += `<h5>Types · ${nodes.length}</h5><ul class="findings">`;
  for (const [id, issue] of nodes) {
    const L = LAYER[layerOf[id]];
    body += `<li data-problem="${esc(id)}"><div class="who"><span class="chip" style="border-color:${L.color};color:${L.color}">${esc(id)}</span><span class="where">${esc(L.label)}</span></div><div>${esc(issue)}</div></li>`;
  }
  body += `</ul><h5>Links</h5>`;
  for (const [issue, edges] of groups) {
    body += `<div class="gap"><b>${edges.length}</b> link${edges.length === 1 ? '' : 's'}: ${esc(issue)}</div>`;
  }
  $('improveBody').innerHTML = body;
}

function focusNode(id) {
  const L = layerOf[id];
  if (L && !S.expanded.has(L)) { S.expanded.add(L); rebuild(); }
  const n = nodeCache.get(id);
  S.selected = n || null;
  refresh();
  if (S.dataOn) renderDataPanel();
  setTimeout(() => fit(x => x.id === id), 500);
}

$('panel').addEventListener('click', ev => {
  const demo = ev.target.closest('[data-demo]');
  if (demo) { runDemo(DEMOS[+demo.dataset.demo]); return; }
  const problem = ev.target.closest('[data-problem]');
  if (problem) { focusNode(problem.dataset.problem); return; }
  const hop = ev.target.closest('[data-hop]');
  if (hop) { goToHop(parseInt(hop.dataset.hop, 10)); return; }
  const node = ev.target.closest('[data-node]');
  if (node) {
    const n = nodeCache.get(node.dataset.node);
    if (n && n.x !== undefined) {
      if (S.mode === '2d') graph.centerAt(n.x, n.y, 700);
      else graph.cameraPosition({ x: n.x, y: n.y + 120, z: n.z + 240 }, n, 900);
    }
  }
});

/* ================= model calls ================= */

async function chat(messages, json) {
  const model = $('model').value.trim() || undefined;
  const send = async useJson => {
    const r = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0.1, ...(useJson ? { response_format: { type: 'json_object' } } : {}) }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      let msg = (d.error && (d.error.message || d.error)) || `HTTP ${r.status}`;
      if (/:batch|batch/i.test(String(msg))) msg += ' Batch model ids only work with the batch API; use the same id without “:batch”.';
      throw new Error(msg);
    }
    const c = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
    if (!c) throw new Error('The model returned no text.');
    return { text: c, usage: normalizeUsage(d.usage) };
  };
  if (!json) return send(false);
  try { return await send(true); }
  catch (e) { if (/response_format|json/i.test(e.message)) return send(false); throw e; }
}

function normalizeUsage(usage) {
  if (!usage) return null;
  const prompt = usage.prompt_tokens ?? usage.input_tokens ?? 0;
  const completion = usage.completion_tokens ?? usage.output_tokens ?? 0;
  return {
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: usage.total_tokens ?? (prompt + completion),
  };
}

function addUsage(left, right) {
  if (!left) return right || null;
  if (!right) return left;
  return {
    prompt_tokens: left.prompt_tokens + right.prompt_tokens,
    completion_tokens: left.completion_tokens + right.completion_tokens,
    total_tokens: left.total_tokens + right.total_tokens,
  };
}

function routePrompt() {
  const nodes = D.entities.map(e => `${e.id} [${LAYER[layerOf[e.id]].label}, ${typeBadge(e)}]: ${(e.description || '').slice(0, 110)}`).join('\n');
  const verbs = D.verb_registry.filter(v => v.verb !== 'subtype_of').map(v => `${v.verb}: ${v.description}`).join('\n');
  const kpiIds = D.entities.filter(e => (e.groups || [e.group]).includes('kpi')).map(e => e.id).join(', ');
  return `You route questions into a typed ontology graph for apparel sourcing. It is a schema: types and relations, no instance data or numbers.
Decide where a graph walk should start and which links it may follow. Reply with JSON only, no prose:
{"entry_nodes": [ids], "follow_forward": [verbs], "follow_backward": [verbs], "concerns": [concerns], "targets": [ids], "max_hops": 1-6, "why": "one sentence"}

Rules:
- Use only the node ids and verbs listed below, spelled exactly.
- entry_nodes: 1-3 nodes where the question starts (an event, a driver, a tier, a cost).
- follow_forward follows links in their stated direction (cause to effect, child rolls up into parent, upstream supplies downstream).
- follow_backward walks against the direction, e.g. "what drives X" means follow_backward ["impacts","part_of"] from X.
- concerns filters only links that carry concern tags; untagged links always pass. Leave empty unless the question is about one of: cost, lead_time, capacity, continuity, quality.
- targets: for a question with a concern, every target MUST be a KPI measure (${kpiIds}). Do not target Market, a tier, or a supplier when the question is about cost, lead time, capacity, quality, or continuity. Leaf defaults if unsure: cost→DDP, lead_time→ProductLeadTime and ShippingLeadTime, capacity→UsableCapacity, quality→Quality, continuity→SupplyContinuity. Questions with no concern (who supplies this, where does a cost sit) may leave targets empty.
- Costs roll up through part_of (CommodityCost -> YarnCost -> FabricCost -> FOB -> DDP; Logistics, Tariffs, Duties -> DDP). If a target is on that rollup, include part_of in follow_forward.
- Delays flow down the tiers through supplies_to, and tiers reach their KPIs through maps_to. Market is where goods go, not a measure.

Verbs:
${verbs}

Nodes (id [layer, type]: description):
${nodes}`;
}

function parseJSON(text) {
  const s = text.replace(/```(?:json)?/g, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('The model did not return JSON.');
  return JSON.parse(s.slice(a, b + 1));
}

function validateRoute(raw) {
  const verbs = new Set(D.verb_registry.map(v => v.verb));
  const concerns = new Set(['cost', 'lead_time', 'capacity', 'continuity', 'quality']);
  const dropped = [];
  const keep = (xs, ok) => (Array.isArray(xs) ? xs : []).filter(x => (ok(x) ? true : (dropped.push(String(x)), false)));
  const route = {
    entry_nodes: keep(raw.entry_nodes, x => byId[x]),
    follow_forward: keep(raw.follow_forward, x => verbs.has(x)),
    follow_backward: keep(raw.follow_backward, x => verbs.has(x)),
    concerns: keep(raw.concerns, x => concerns.has(x)),
    targets: keep(raw.targets, x => byId[x]),
    max_hops: Number.isFinite(+raw.max_hops) ? +raw.max_hops : 4,
    why: String(raw.why || ''),
  };
  if (route.concerns.length) {
    const kept = [];
    for (const t of route.targets) {
      if (isKpi(t)) kept.push(t);
      else dropped.push(`${t} (not a KPI; concern questions must stop on a measure)`);
    }
    if (!kept.length) {
      const filled = [...new Set(route.concerns.flatMap(c => LEAF_FOR_CONCERN[c] || []))];
      kept.push(...filled);
      if (filled.length) {
        dropped.push(`(no KPI target named; filled ${filled.join(', ')})`);
      }
    }
    route.targets = kept;
    if (route.targets.some(t => COST_ROLLUP.has(t)) && !route.follow_forward.includes('part_of')) {
      route.follow_forward.push('part_of');
    }
  }
  return { route, dropped };
}

const NO_PACK_NOTE = 'A_clean_base is not in this repository, so this answer uses the schema path only.';
const NO_ROWS_NOTE = 'No sheet in A_clean_base is mapped to the types on this path.';

function walkTypeIds(route, res) {
  const ids = new Set(route.entry_nodes);
  res.traversed.forEach(h => { ids.add(h.e.from); ids.add(h.e.to); });
  (route.targets || []).forEach(id => ids.add(id));
  return [...ids];
}

function answerMessages(question, route, res, gaps, askMode, pack) {
  const hops = res.traversed.map((h, i) =>
    `[${i + 1}] ${sentence(h.e)} (verb ${h.e.verb}${(h.e.concerns || []).length ? `; concerns ${h.e.concerns.join(', ')}` : ''})` +
    `${h.e.note ? ` — note: ${h.e.note}` : ''}${sheetsOnHop(pack && pack.sheets, h.e)}${res.live.has(h.e.id) ? '' : ' — DEAD END'}`).join('\n');
  const ids = walkTypeIds(route, res);
  const nodes = ids.map(id => `${id} (${typeBadge(byId[id])}): ${byId[id].description}`).join('\n');
  const attached = askMode === 'data' && pack && (pack.sheets || []).length;
  const numbers = askMode !== 'data'
    ? 'This is Path mode: schema only. Do not invent numbers, units, or calculations.'
    : attached
      ? 'Path + data: the tables below are the A_clean_base rows behind the types this walk reached. Quote the FULL POPULATION figures for any total, rank, or share, and cite the hop they hang on as [n]. The sample rows are examples, not the population; do not add them up. If a figure is not in the tables, say it is not in the repository. Do not invent numbers.'
      : 'Path + data was requested, but no A_clean_base rows are attached to this walk. Do not invent numbers, units, or calculations.';
  const tables = attached ? `\n\nTables from A_clean_base:\n${sheetsText(pack)}` : '';
  return [
    { role: 'system', content: `You are the Ask ISSAC harness. Answer the question using the walked subgraph below.
Cite hops as [n]. Be concise: 3-7 short sentences or bullets, plain language for a sourcing director.
If the walk cannot answer part of the question, say what is missing. Use the harness gaps to tell apart a routing miss (the ontology has the link, the walk did not follow it) from a real ontology gap. Do not invent nodes or relations. ${numbers}` },
    { role: 'user', content: `Question: ${question}

Route: ${route.why}
Walked hops:
${hops || '(none)'}

Nodes:
${nodes}

Gaps the harness detected:
${gaps.join('\n') || '(none)'}${tables}` },
  ];
}

function paintMessage(msg) {
  if (S.tab !== 'chat') showTab('chat');
  else renderThread();
  if (S.trace && S.trace.ctx.msgId === msg.id) setStep(S.trace.step);
}

async function dataStatus() {
  try {
    const r = await fetch('/api/data/status');
    if (!r.ok) return { has_pack: false };
    return await r.json();
  } catch {
    return { has_pack: false };
  }
}

function setAskMode(mode) {
  S.askMode = mode === 'data' ? 'data' : 'path';
  localStorage.setItem('harness.askMode', S.askMode);
  $('bPath').classList.toggle('on', S.askMode === 'path');
  $('bData').classList.toggle('on', S.askMode === 'data');
  $('askModeHint').textContent = S.askMode === 'data' ? 'Path, then the numbers' : 'Schema walk only';
}

async function ask(question) {
  clearTrace();
  const askMode = S.askMode;
  const msg = { id: ++S.msgSeq, question, askMode, route: { entry_nodes: [], why: '' }, gaps: [], loading: 'Asking the model where to enter the graph…' };
  S.messages.push(msg);
  showTab('chat');
  try { S.config = await (await fetch('/api/config')).json(); updateKeyState(); } catch { /* plain static server */ }
  if (!S.config.has_key) {
    Object.assign(msg, { loading: null, error: 'No OpenRouter key. Put OPENROUTER_API_KEY=... in .env next to server.py (see .env.example), then ask again. No restart needed.' });
    paintMessage(msg);
    return;
  }
  if (!$('model').value.trim() && !S.config.default_model) {
    Object.assign(msg, { loading: null, error: 'Type an OpenRouter model id under the question, or set OPENROUTER_MODEL in .env.' });
    paintMessage(msg);
    return;
  }
  let raw, route, dropped;
  try {
    raw = (await chat([{ role: 'system', content: routePrompt() }, { role: 'user', content: question }], true)).text;
    ({ route, dropped } = validateRoute(parseJSON(raw)));
  } catch (e) {
    Object.assign(msg, { loading: null, raw, error: `Routing failed: ${e.message}` });
    paintMessage(msg);
    return;
  }
  const res = startTrace(route, { question, msgId: msg.id });
  const gaps = findGaps(route, res, dropped);
  if (!route.entry_nodes.length) {
    Object.assign(msg, { route, gaps, raw, loading: null, error: 'The model picked no valid entry node, so there is nothing to walk.' });
    paintMessage(msg);
    return;
  }
  Object.assign(msg, { route, gaps, raw, loading: 'Walking the graph and writing the answer…' });
  paintMessage(msg);
  try {
    let pack = null;
    if (askMode === 'data') {
      const status = await dataStatus();
      if (!status.has_pack) msg.dataNote = NO_PACK_NOTE;
      else {
        msg.loading = 'Reading the sheets behind this path…';
        paintMessage(msg);
        pack = await sheetsFor({
          mode: 'ontology',
          types: walkTypeIds(route, res),
          prefer: [...(route.targets || []), ...route.entry_nodes],
          limit: 6,
        });
        msg.sheets = (pack.sheets || []).map(s => ({
          title: s.title, file: s.file, sheet: s.sheet, types: s.types || [],
          shown: s.shown, row_count: s.row_count,
        }));
        if (!msg.sheets.length) msg.dataNote = NO_ROWS_NOTE;
      }
    }
    const answer = (await chat(answerMessages(question, route, res, gaps, askMode, pack), false)).text;
    if (S.trace && S.trace.ctx.msgId === msg.id) {
      Object.assign(msg, { answer, loading: null });
      paintMessage(msg);
    }
  } catch (e) {
    Object.assign(msg, { loading: null, error: `Answer failed: ${e.message}` });
    paintMessage(msg);
  }
}

function runDemo(d) {
  clearTrace();
  const msg = { id: ++S.msgSeq, question: d.label, demo: true, askMode: 'path' };
  S.messages.push(msg);
  const res = startTrace(d.route, { question: d.label, msgId: msg.id });
  Object.assign(msg, { route: d.route, gaps: findGaps(d.route, res, []), answer: d.answer, loading: null });
  paintMessage(msg);
}

/* ================= chrome ================= */

function buildLegend() {
  const lines = [
    ['changes', VERB_COLOR.impacts, false, 'impacts'],
    ['rolls up into', VERB_COLOR.part_of, false, 'part_of'],
    ['supplies / produces / becomes', VERB_COLOR.supplies_to, false, 'flow'],
    ['is run by / costed as / measured by', VERB_COLOR.maps_to, true, 'maps_to'],
    ['is a kind of', VERB_COLOR.type_of, false, 'type_of'],
    ['question path', ACCENT, false, ''],
  ];
  $('legend').innerHTML = `<div class="lh">Legend</div><div class="cols"><div><h4>Layers</h4>${LAYERS.map(L =>
    `<div class="row"><span class="sw" style="border-color:${L.color};background:${rgba(L.color, 0.12)}"></span>${esc(L.label)}</div>`).join('')}</div>
    <div><h4>Links</h4>${lines.map(([w, c, dash, v]) =>
      `<div class="row"><span class="ln${dash ? ' dash' : ''}" style="border-color:${c}"></span>${esc(w)} ${v ? `<code>${v}</code>` : ''}</div>`).join('')}
    <div class="row note">dashed = bridge or multi-parent</div></div></div>`;
}

function updateKeyState() {
  const k = $('keyState');
  k.textContent = S.config.has_key ? 'key loaded' : 'no key in .env';
  k.classList.toggle('bad', !S.config.has_key);
  if (S.config.default_model) $('model').placeholder = `default: ${S.config.default_model}`;
}

function layerLinkHtml(entId, layerId) {
  const edges = EDGES.filter(e => e.from === entId || e.to === entId);
  if (!edges.length) return 'No links';
  return edges.map(e => {
    const other = e.from === entId ? e.to : e.from;
    const outside = layerOf[other] !== layerId;
    return sentenceHtml(e) + (outside ? ` <span class="out">· ${esc(LAYER[layerOf[other]].label)}</span>` : '');
  }).join(' <span class="out">·</span> ');
}

function currentHopIds() {
  if (!S.trace || S.trace.step < 1) return new Set();
  const h = S.trace.traversed[S.trace.step - 1];
  return new Set([h.e.from, h.e.to]);
}

function renderLayerTabs() {
  const box = $('layerTabs');
  if (!box || typeof D === 'undefined' || !D) return;
  box.innerHTML = LAYERS.map(L => {
    const on = L.id === S.layerId;
    const tint = on ? '' : ` style="color:${L.color};border-color:${L.color}"`;
    return `<button type="button" class="btn${on ? ' on' : ''}" data-layer="${L.id}"${tint}>${esc(L.label)}</button>`;
  }).join('');
}

function renderLayerList() {
  const box = $('layerList');
  if (!box) return;
  if (S.view !== 'layer' || !D) { box.innerHTML = ''; box.dataset.layer = ''; return; }
  const id = S.layerId;
  const hops = currentHopIds();
  const sel = S.selected && S.selected.id;
  const switched = box.dataset.layer !== id;
  box.dataset.layer = id;
  box.innerHTML = layerEntities(id).map(e => {
    const cls = [e.id === sel ? 'sel' : '', hops.has(e.id) ? 'hop' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="lrow ${cls}" data-layer-node="${esc(e.id)}"><span class="nm">${esc(e.id)}</span><span class="bd">${esc(typeBadge(e))}</span><span class="ln">${layerLinkHtml(e.id, id)}</span></button>`;
  }).join('');
  if (switched) box.scrollTop = 0;
  const mark = box.querySelector('.lrow.sel') || box.querySelector('.lrow.hop');
  if (mark) {
    const h = box.clientHeight;
    if (mark.offsetTop < box.scrollTop) box.scrollTop = mark.offsetTop;
    else if (mark.offsetTop + mark.offsetHeight > box.scrollTop + h) box.scrollTop = mark.offsetTop + mark.offsetHeight - h;
  }
}

function updateViewChrome() {
  document.body.classList.toggle('layer-mode', S.view === 'layer');
  $('bOverview').classList.toggle('on', S.view !== 'layer');
  $('bLayer').classList.toggle('on', S.view === 'layer');
  $('b2d').disabled = S.view === 'layer';
  $('b3d').disabled = S.view === 'layer';
  $('bExpand').disabled = S.view === 'layer';
  renderLayerTabs();
  renderLayerList();
  layoutGraph();
}

function setView(view) {
  if (view === S.view) return;
  S.view = view;
  S.selected = null;
  updateViewChrome();
  if (view === 'layer' && S.mode === '3d') { switchMode('2d'); return; }
  rebuild();
  setTimeout(() => fit(undefined, 0), 40);
}

function showLayer(id) {
  S.layerId = id;
  S.selected = null;
  if (S.view !== 'layer') setView('layer');
  else {
    renderLayerTabs();
    rebuild();
    renderLayerList();
    setTimeout(() => fit(undefined, 0), 40);
  }
}

function reset() {
  clearTrace();
  S.selected = null;
  S.messages = [];
  S.qRun = null;
  S.expanded.clear();
  S.view = 'overview';
  showTab('chat');
  updateViewChrome();
  rebuild();
  setTimeout(() => fit(undefined, 0), 60);
}

function wire() {
  applyTheme(localStorage.getItem('harness.theme') || 'dark');
  renderThread();
  $('ask').addEventListener('submit', ev => {
    ev.preventDefault();
    const q = $('q').value.trim();
    if (!q) return;
    $('q').value = '';
    ask(q);
  });
  $('q').addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); $('ask').requestSubmit(); }
  });
  setAskMode(localStorage.getItem('harness.askMode') || 'path');
  $('bPath').onclick = () => setAskMode('path');
  $('bData').onclick = () => setAskMode('data');
  $('bDataView').onclick = () => setData(!S.dataOn);
  $('model').value = localStorage.getItem('harness.model') || '';
  $('model').addEventListener('change', () => localStorage.setItem('harness.model', $('model').value.trim()));
  $('bTheme').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  $('bOverview').onclick = () => setView('overview');
  $('bLayer').onclick = () => setView('layer');
  $('b2d').onclick = () => switchMode('2d');
  $('b3d').onclick = () => switchMode('3d');
  $('bExpand').onclick = () => {
    if (S.view === 'layer') return;
    LAYERS.forEach(L => S.expanded.add(L.id));
    rebuild();
    setTimeout(fit, 900);
  };
  $('layerTabs').addEventListener('click', ev => {
    const b = ev.target.closest('[data-layer]');
    if (b) showLayer(b.dataset.layer);
  });
  $('layerList').addEventListener('click', ev => {
    const row = ev.target.closest('[data-layer-node]');
    if (!row || !graph) return;
    const n = nodeCache.get(row.dataset.layerNode);
    if (!n) return;
    S.selected = n;
    refresh();
    renderLayerList();
    if (S.dataOn) renderDataPanel();
  });
  $('tabChat').onclick = () => showTab('chat');
  $('tabQuestions').onclick = () => showTab('questions');
  $('tabImprove').onclick = () => showTab('improvements');
  $('questionsView').addEventListener('input', ev => {
    if (ev.target.id !== 'qFilter') return;
    S.qFilter = ev.target.value;
    const rows = $('qRows');
    if (rows) rows.innerHTML = questionRowsHtml();
  });
  $('questionsView').addEventListener('click', ev => {
    if (ev.target.closest('[data-q-back]')) {
      S.qRun = null;
      document.body.classList.remove('q-open');
      layoutGraph();
      renderQuestions();
      return;
    }
    const row = ev.target.closest('[data-q]');
    if (!row || !S.questions) return;
    const q = S.questions.find(item => item.id === row.dataset.q);
    if (q) runQuestion(q);
  });
  $('openLayers').addEventListener('click', ev => {
    const b = ev.target.closest('[data-collapse]');
    if (b) collapseLayer(b.dataset.collapse);
  });
  $('bReset').onclick = reset;
  $('legend').addEventListener('click', ev => { if (ev.target.closest('.lh')) $('legend').classList.toggle('mini'); });
  $('cPrev').onclick = () => S.trace && (stopTimer(), setStep(S.trace.step - 1));
  $('cNext').onclick = () => S.trace && (stopTimer(), setStep(S.trace.step + 1));
  $('cPlay').onclick = () => { if (!S.trace) return; if (S.timer) stopTimer(); else play(); };
  window.addEventListener('resize', () => layoutGraph());
}

async function main() {
  D = await (await fetch('ontology_med.json')).json();
  byId = Object.fromEntries(D.entities.map(e => [e.id, e]));
  layerOf = Object.fromEntries(D.entities.map(e => [e.id, layerOfEntity(e)]));
  verbInfo = Object.fromEntries(D.verb_registry.map(v => [v.verb, v]));
  EDGES = D.edges.map((e, i) => ({ ...e, id: 'e' + i }));
  indexProblems();
  $('meta').textContent = `${D.entities.length} types · ${EDGES.length} links · ${D.meta.version.split(' ')[0]}`;
  buildLegend();
  wire();
  try { S.config = await (await fetch('/api/config')).json(); } catch { S.config = { has_key: false, default_model: '' }; }
  updateKeyState();
  createGraph();
}

main().catch(e => { $('meta').textContent = `Failed to load: ${e.message}`; console.error(e); });
