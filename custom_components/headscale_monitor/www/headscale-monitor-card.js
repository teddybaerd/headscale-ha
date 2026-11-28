/**
 * Headscale Monitor card, bundled with the headscale_monitor integration.
 * No build step and no dependencies. Finds all nodes through the entity registry.
 */
const DOMAIN = "headscale_monitor";
const TAG = "headscale-monitor-card";
const KEYS = ["online", "ip", "last_seen", "expiry", "available_routes", "approved_routes"];
const EXIT_ROUTES = ["0.0.0.0/0", "::/0"];

const TEXT = {
  de: {
    online: "Verbunden", offline: "Getrennt", unknown: "Keine Daten",
    routers: "Router & Exit-Nodes", devices: "Geräte",
    count: (a, b) => `${a} von ${b} ${b === 1 ? "Node" : "Nodes"} verbunden`,
    allRouters: "Alle Router verbunden", someRouters: (a, b) => `${a} von ${b} Routern getrennt`,
    noRouters: "Kein Router verbunden", partial: "Status unvollständig", noData: "Keine Daten",
    allOnline: "Alle verbunden", someOnline: (a) => `${a} verbunden`,
    seen: "Gesehen", exit: "Exit-Node", unapproved: "nicht freigegeben",
    expired: "Schlüssel abgelaufen", expires: (d) => `Schlüssel läuft ${d === 0 ? "in weniger als 1 Tag" : d === 1 ? "in 1 Tag" : `in ${d} Tagen`} ab`,
    hidden: (n) => `${n} ${n === 1 ? "Node" : "Nodes"} ausgeblendet`,
    empty: "Keine Headscale-Nodes zum Anzeigen. Prüfe die Integration und die Filter der Karte.",
    note: "Status = Verbindung zum Steuerungsserver. Freigegebene Routen bestätigen keinen aktiven Tunnel. Aktualisierung etwa alle 60 Sekunden.",
    fields: {
      title: "Titel", config_entry: "Headscale-Server", only_devices: "Nur diese Nodes",
      hidden_devices: "Ausgeblendete Nodes", router_devices: "Router manuell festlegen",
      device_order: "Diese Nodes zuerst", expiry_warning_days: "Warnung vor Schlüsselablauf",
      animation: "Animation im Kopfbereich", show_note: "Hinweistext anzeigen",
    },
    helpers: {
      config_entry: "Nur nötig bei mehreren Servern. Leer = alle.",
      only_devices: "Leer = alle Nodes. Neue Nodes erscheinen bei gefüllter Liste NICHT automatisch.",
      hidden_devices: "Wird zusätzlich auf die Auswahl oben angewendet.",
      router_devices: "Leer = automatisch (alle Nodes mit angebotenen Routen).",
      device_order: "In der Reihenfolge der Auswahl, getrennt nach Routern und Geräten.",
    },
    days: "Tage",
  },
  en: {
    online: "Connected", offline: "Disconnected", unknown: "No data",
    routers: "Routers & exit nodes", devices: "Devices",
    count: (a, b) => `${a} of ${b} ${b === 1 ? "node" : "nodes"} connected`,
    allRouters: "All routers connected", someRouters: (a, b) => `${a} of ${b} routers offline`,
    noRouters: "No router connected", partial: "Status incomplete", noData: "No data",
    allOnline: "All connected", someOnline: (a) => `${a} connected`,
    seen: "Seen", exit: "Exit node", unapproved: "not approved",
    expired: "Key expired", expires: (d) => `Key expires ${d === 0 ? "in less than 1 day" : d === 1 ? "in 1 day" : `in ${d} days`}`,
    hidden: (n) => `${n} ${n === 1 ? "node" : "nodes"} hidden`,
    empty: "No Headscale nodes to show. Check the integration and the card filters.",
    note: "Status = connection to the control server. Approved routes do not confirm an active tunnel. Updated about every 60 seconds.",
    fields: {
      title: "Title", config_entry: "Headscale server", only_devices: "Only these nodes",
      hidden_devices: "Hidden nodes", router_devices: "Set routers manually",
      device_order: "Show these nodes first", expiry_warning_days: "Key expiry warning",
      animation: "Header animation", show_note: "Show note",
    },
    helpers: {
      config_entry: "Only needed with several servers. Empty = all.",
      only_devices: "Empty = all nodes. With a selection, new nodes do NOT appear automatically.",
      hidden_devices: "Applied on top of the selection above.",
      router_devices: "Empty = automatic (all nodes advertising routes).",
      device_order: "In selection order, separately for routers and devices.",
    },
    days: "days",
  },
};

const language = (hass) =>
  String(hass?.locale?.language || hass?.language || "en").startsWith("de") ? "de" : "en";

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const list = (value) => (Array.isArray(value) ? value : value ? [value] : []);

const valid = (state) => state && !["unknown", "unavailable", ""].includes(state.state);

/** Group the integration's entities by device. */
function findNodes(hass) {
  const nodes = new Map();
  for (const entry of Object.values(hass.entities || {})) {
    if (entry.platform !== DOMAIN || !entry.device_id || !KEYS.includes(entry.translation_key)) continue;
    const device = hass.devices?.[entry.device_id];
    if (!device || device.disabled_by) continue;
    let node = nodes.get(entry.device_id);
    if (!node) {
      node = {
        id: entry.device_id,
        name: device.name_by_user || device.name || entry.device_id,
        entries: list(device.config_entry_id || device.config_entries),
        entities: {},
      };
      nodes.set(entry.device_id, node);
    }
    node.entities[entry.translation_key] = entry.entity_id;
  }
  return [...nodes.values()];
}

/** Apply server, include and exclude filters, then the preferred order. */
function selectNodes(nodes, config) {
  const only = new Set(list(config.only_devices));
  const hidden = new Set(list(config.hidden_devices));
  const order = list(config.device_order);
  const server = nodes.filter((n) => !config.config_entry || n.entries.includes(config.config_entry));
  const shown = server.filter((n) => (!only.size || only.has(n.id)) && !hidden.has(n.id));
  const rank = (n) => (order.includes(n.id) ? order.indexOf(n.id) : order.length);
  shown.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { shown, hiddenCount: server.length - shown.length };
}

const routesOf = (state) => (Array.isArray(state?.attributes?.routes) ? state.attributes.routes.map(String) : []);

/** Whole days until expiry, negative when expired, null without a usable date. */
function daysLeft(state, now) {
  if (!valid(state)) return null;
  const date = new Date(state.state);
  // Headscale reports "never" as year 1.
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() < 2000) return null;
  const diff = date.getTime() - now;
  return diff <= 0 ? -1 : Math.floor(diff / 86400000);
}

function readNode(hass, node, config, now) {
  const get = (key) => hass.states[node.entities[key]];
  const online = get("online")?.state;
  const warnDays = Number(config.expiry_warning_days ?? 14);
  const days = daysLeft(get("expiry"), now);
  const advertised = routesOf(get("available_routes"));
  const approved = routesOf(get("approved_routes"));
  const hasList = (key) => Array.isArray(get(key)?.attributes?.routes);
  const bothLists = hasList("available_routes") && hasList("approved_routes");
  return {
    ...node,
    status: online === "on" ? "online" : online === "off" ? "offline" : "unknown",
    ip: valid(get("ip")) ? get("ip").state : "–",
    seen: valid(get("last_seen")) ? get("last_seen").state : null,
    advertised,
    approved,
    // Without both lists (disabled or unavailable sensor) nothing can be called unapproved.
    unapproved: bothLists ? advertised.filter((r) => !approved.includes(r)) : [],
    // true = router, false = device, undefined = cannot tell.
    role: advertised.length || approved.length ? true : bothLists ? false : undefined,
    expiryDays: days !== null && (days < 0 || days <= warnDays) ? days : null,
  };
}

function headerState(nodes, t) {
  const state = groupState(nodes, t);
  // A node that is not online and has no known role could be a failed router: never report green then.
  if (state.level === "ok" && nodes.some((n) => n.roleUnknown && n.status !== "online")) {
    return { level: "warn", label: t.partial };
  }
  return state;
}

function groupState(nodes, t) {
  const routers = nodes.filter((n) => n.router);
  const group = routers.length ? routers : nodes;
  const on = group.filter((n) => n.status === "online").length;
  const off = group.filter((n) => n.status === "offline").length;
  if (!on && !off) return { level: "na", label: t.noData };
  if (routers.length) {
    if (on === group.length) return { level: "ok", label: t.allRouters };
    if (off === group.length) return { level: "crit", label: t.noRouters };
    if (off) return { level: "warn", label: t.someRouters(off, group.length) };
    return { level: "warn", label: t.partial };
  }
  if (on === group.length) return { level: "ok", label: t.allOnline };
  if (!on) return { level: "na", label: t.someOnline(0) };
  return { level: "ok", label: t.someOnline(on) };
}

function formatSeen(hass, iso) {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "–";
  const options = { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" };
  if (hass.locale?.time_zone === "server") options.timeZone = hass.config?.time_zone;
  if (hass.locale?.time_format === "12") options.hour12 = true;
  if (hass.locale?.time_format === "24") options.hourCycle = "h23";
  return new Intl.DateTimeFormat(language(hass) === "de" ? "de-DE" : hass.locale?.language || "en", options).format(date);
}

const STYLE = `
  :host { --ok: var(--success-color, #43a047); --warn: var(--warning-color, #ffa600);
    --crit: var(--error-color, #db4437); --na: var(--disabled-text-color, #9e9e9e); --info: var(--info-color, #039be5); }
  ha-card { display: block; overflow: hidden; container-type: inline-size; height: 100%; }
  .ok { --c: var(--ok); } .warn { --c: var(--warn); } .crit { --c: var(--crit); } .na { --c: var(--na); } .info { --c: var(--info); }

  .banner { position: relative; min-height: 96px; display: flex; align-items: center; overflow: hidden;
    padding: 8px 12px 18px; box-sizing: border-box; background: #eef3f9; color: #10283f; }
  .night .banner { background: #1d2635; color: #fff; }
  .logo { flex: none; width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; margin-right: 10px;
    color: var(--c); background: rgba(255,255,255,.7); box-shadow: inset 0 0 0 1px rgba(16,40,63,.12); }
  .night .logo { background: rgba(255,255,255,.1); box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }
  .titles { position: relative; z-index: 1; min-width: 0; flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
  .title { font-size: 16px; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
  .pill { display: inline-flex; align-items: center; gap: 5px; padding: 1px 9px; border-radius: 12px; font-size: 11px; font-weight: 500;
    background: color-mix(in srgb, var(--c) 22%, rgba(255,255,255,.75)); color: color-mix(in srgb, var(--c) 40%, #0d2a45); }
  .night .pill { background: color-mix(in srgb, var(--c) 28%, rgba(8,18,38,.55)); color: color-mix(in srgb, var(--c) 35%, #fff); }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c); flex: none; }
  .sub { font-size: 12px; opacity: .8; }
  .scene { flex: none; width: 150px; height: 70px; margin-left: 6px; }
  .link { stroke: #b9c6d6; stroke-width: 4; stroke-linecap: round; fill: none; }
  .night .link { stroke: #3b4961; }
  .na .link { stroke-dasharray: 3 7; }
  .packet { fill: var(--c); offset-rotate: 0deg; animation: travel 3s linear infinite; }
  .p1 { offset-path: path("M22 18 L75 40"); } .p2 { offset-path: path("M128 16 L75 40"); animation-delay: -1s; }
  .p3 { offset-path: path("M75 40 L126 60"); animation-delay: -2s; }
  .crit .packet, .na .packet, .still .packet { display: none; }
  .hub { fill: #dbeafe; stroke: var(--c); stroke-width: 2; }
  .night .hub { fill: #22344f; }
  .peer { fill: #fff; stroke: #5b88c4; stroke-width: 1.5; }
  .night .peer { fill: #1a2a42; }
  .mark { fill: none; stroke: var(--c); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
  .strip { position: absolute; left: 0; right: 0; bottom: 0; height: 10px; background-color: #1e3a5f;
    background-image: repeating-linear-gradient(90deg, #4fc3f7 0 14px, transparent 14px 22px);
    background-size: 100% 2px; background-position: 0 50%; background-repeat: no-repeat; }
  .night .strip { background-color: #0f1d33; }
  .crit .strip { background-image: repeating-linear-gradient(90deg, #e5484d 0 6px, transparent 6px 16px); }
  .na .strip { background-color: #5a6370; background-image: none; }
  @keyframes travel { from { offset-distance: 0%; } to { offset-distance: 100%; } }
  @media (prefers-reduced-motion: reduce) { .packet { display: none; } }

  .content { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
  .section { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; text-transform: uppercase;
    letter-spacing: .04em; color: var(--secondary-text-color); }
  .section ha-icon { --mdc-icon-size: 16px; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .grid > :last-child:nth-child(odd) { grid-column: 1 / -1; }
  .tile { all: unset; position: relative; overflow: hidden; isolation: isolate; box-sizing: border-box; cursor: pointer;
    display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 12px; min-width: 0;
    background: color-mix(in srgb, var(--c) 14%, transparent); }
  .tile:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .wm { position: absolute; right: -8px; bottom: -10px; --mdc-icon-size: 58px; color: var(--c); opacity: .16; z-index: -1; }
  .name { font-size: 12px; color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .status { font-size: 18px; font-weight: 600; line-height: 1.2; color: color-mix(in srgb, var(--c) 55%, var(--primary-text-color)); }
  .meta { font-size: 12px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .meta.muted { color: var(--secondary-text-color); font-size: 11px; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
  .chip { font-size: 11px; line-height: 16px; padding: 1px 7px; border-radius: 8px; overflow-wrap: anywhere;
    background: color-mix(in srgb, var(--primary-text-color) 9%, transparent); }
  .chip.alert { background: color-mix(in srgb, var(--c) 24%, transparent); box-shadow: inset 0 0 0 1px var(--c); }
  .foot { font-size: 11px; line-height: 1.4; color: var(--secondary-text-color); }
  .empty { color: var(--secondary-text-color); font-size: 13px; }
  @container (max-width: 340px) { .scene { display: none; } }
  @container (max-width: 290px) { .grid { grid-template-columns: minmax(0, 1fr); } }
`;

function bannerHtml(state, title, subtitle, animate) {
  const mark = state.level === "ok" ? "M68 40 l5 5 l9 -10"
    : state.level === "crit" ? "M69 34 l12 12 M81 34 l-12 12" : "M75 32 v10 M75 47 v.5";
  return `<div class="banner">
    <div class="logo"><ha-icon icon="mdi:shield-link-variant"></ha-icon></div>
    <div class="titles">
      <div class="title">${esc(title)}</div>
      <span class="pill"><span class="dot"></span>${esc(state.label)}</span>
      <div class="sub">${esc(subtitle)}</div>
    </div>
    <svg class="scene${animate ? "" : " still"}" viewBox="0 0 150 80" aria-hidden="true">
      <path class="link" d="M22 18 L75 40 M128 16 L75 40 M75 40 L126 60"/>
      <circle class="packet p1" r="3.5"/><circle class="packet p2" r="3.5"/><circle class="packet p3" r="3.5"/>
      <circle class="peer" cx="22" cy="18" r="9"/><circle class="peer" cx="128" cy="16" r="9"/><circle class="peer" cx="126" cy="60" r="9"/>
      <circle class="hub" cx="75" cy="40" r="19"/><path class="mark" d="${mark}"/>
    </svg>
    <div class="strip"></div>
  </div>`;
}

function chipsHtml(node, t) {
  const chips = [];
  const all = [...new Set([...node.advertised, ...node.approved])];
  const exits = all.filter((r) => EXIT_ROUTES.includes(r));
  if (exits.length) {
    const bad = exits.some((r) => node.unapproved.includes(r));
    chips.push(bad ? `<span class="chip alert warn">${esc(t.exit)}: ${esc(t.unapproved)}</span>` : `<span class="chip">${esc(t.exit)}</span>`);
  }
  for (const route of all.filter((r) => !EXIT_ROUTES.includes(r))) {
    chips.push(node.unapproved.includes(route)
      ? `<span class="chip alert warn">${esc(route)}: ${esc(t.unapproved)}</span>`
      : `<span class="chip">${esc(route)}</span>`);
  }
  if (node.expiryDays !== null) {
    chips.push(node.expiryDays < 0
      ? `<span class="chip alert crit">${esc(t.expired)}</span>`
      : `<span class="chip alert warn">${esc(t.expires(node.expiryDays))}</span>`);
  }
  return chips.length ? `<span class="chips">${chips.join("")}</span>` : "";
}

function iconFor(node) {
  if (node.router) return /vps|cloud/i.test(node.name) ? "mdi:cloud-outline" : "mdi:router-network";
  if (/tab|ipad/i.test(node.name)) return "mdi:tablet";
  if (/phone|ultra|pixel|galaxy|s\d\d/i.test(node.name)) return "mdi:cellphone";
  return "mdi:devices";
}

function tileHtml(hass, node, t) {
  // An offline router is a fault, an offline phone or laptop is normal.
  const level = node.status === "online" ? "ok" : node.status === "unknown" ? "warn" : node.router ? "crit" : "na";
  const entity = node.entities.online || Object.values(node.entities)[0];
  return `<button class="tile ${level}" type="button" data-entity="${esc(entity)}">
    <ha-icon class="wm" icon="${iconFor(node)}"></ha-icon>
    <span class="name" title="${esc(node.name)}">${esc(node.name)}</span>
    <span class="status">${esc(t[node.status])}</span>
    <span class="meta">${esc(node.ip)}</span>
    <span class="meta muted">${esc(t.seen)}: ${esc(formatSeen(hass, node.seen))}</span>
    ${chipsHtml(node, t)}
  </button>`;
}

class HeadscaleMonitorCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }

  static getConfigForm() {
    const hass = document.querySelector("home-assistant")?.hass;
    const t = TEXT[language(hass)];
    const devices = (name) => ({
      name,
      required: false,
      selector: { device: { multiple: true, filter: { integration: DOMAIN }, entity: { integration: DOMAIN, domain: "binary_sensor" } } },
    });
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "config_entry", required: false, selector: { config_entry: { integration: DOMAIN } } },
        devices("only_devices"),
        devices("hidden_devices"),
        devices("router_devices"),
        devices("device_order"),
        { name: "expiry_warning_days", default: 14, selector: { number: { min: 0, max: 365, mode: "box", unit_of_measurement: t.days } } },
        { name: "animation", default: true, selector: { boolean: {} } },
        { name: "show_note", default: true, selector: { boolean: {} } },
      ],
      computeLabel: (schema) => t.fields[schema.name],
      computeHelper: (schema) => t.helpers[schema.name],
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._routerMemory = new Map();
    this.shadowRoot.addEventListener("click", (event) => {
      const entityId = event.target.closest?.("[data-entity]")?.dataset.entity;
      if (!entityId) return;
      this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId } }));
    });
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...config };
    this._parts = undefined;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  _render() {
    const hass = this._hass;
    const config = this._config;
    if (!hass || !config) return;
    // Walking the whole registry is only needed when the registry changes.
    if (this._entities !== hass.entities || this._devices !== hass.devices) {
      this._entities = hass.entities;
      this._devices = hass.devices;
      this._nodes = findNodes(hass);
    }
    const t = TEXT[language(hass)];
    const now = Date.now();
    const { shown, hiddenCount } = selectNodes(this._nodes, config);
    const manual = new Set(list(config.router_devices));
    const nodes = shown.map((entry) => {
      const node = readNode(hass, entry, config, now);
      // Route attributes vanish while entities are unavailable: keep the last known role.
      if (node.role !== undefined) this._routerMemory.set(node.id, node.role);
      node.router = manual.size ? manual.has(node.id) : Boolean(this._routerMemory.get(node.id));
      node.roleUnknown = !manual.size && !this._routerMemory.has(node.id);
      return node;
    });

    if (!this._parts) {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card><div class="head"></div><div class="content"></div></ha-card>`;
      this._parts = {
        card: this.shadowRoot.querySelector("ha-card"),
        head: this.shadowRoot.querySelector(".head"),
        body: this.shadowRoot.querySelector(".content"),
      };
    }

    const state = headerState(nodes, t);
    const online = nodes.filter((n) => n.status === "online").length;
    const head = bannerHtml(state, config.title || "Headscale", t.count(online, nodes.length), config.animation !== false);

    const section = (label, icon, items) => items.length
      ? `<div class="section"><ha-icon icon="${icon}"></ha-icon>${esc(label)}</div>
         <div class="grid">${items.map((n) => tileHtml(hass, n, t)).join("")}</div>` : "";
    const foot = [hiddenCount ? t.hidden(hiddenCount) : "", config.show_note !== false ? t.note : ""].filter(Boolean);
    const body = (nodes.length
      ? section(t.routers, "mdi:routes", nodes.filter((n) => n.router)) +
        section(t.devices, "mdi:devices", nodes.filter((n) => !n.router))
      : `<div class="empty">${esc(t.empty)}</div>`) +
      foot.map((line) => `<div class="foot">${esc(line)}</div>`).join("");

    this._parts.card.className = `${state.level}${hass.themes?.darkMode ? " night" : ""}`;
    // Replace only what changed, so the animation does not restart on every update.
    if (this._parts.headHtml !== head) this._parts.head.innerHTML = this._parts.headHtml = head;
    if (this._parts.bodyHtml !== body) {
      const focused = this.shadowRoot.activeElement?.dataset?.entity;
      this._parts.body.innerHTML = this._parts.bodyHtml = body;
      if (focused) this._parts.body.querySelector(`[data-entity="${CSS.escape(focused)}"]`)?.focus();
    }
  }
}

if (!customElements.get(TAG)) {
  customElements.define(TAG, HeadscaleMonitorCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: TAG,
    name: "Headscale Monitor",
    description: "Status, routes and key expiry of your Headscale nodes",
    preview: true,
    documentationURL: "https://github.com/teddybaerd/headscale-ha#dashboard-card",
  });
}
