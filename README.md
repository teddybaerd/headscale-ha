# Headscale Monitor for Home Assistant

Experimental, read-only custom integration for a self-hosted Headscale control server. It is a separate integration; it does not replace the official Tailscale integration. The REST model is based on Headscale 0.29.4. Basic polling and entity creation have been checked against a live Headscale installation; further testing is needed.

## Installation

### Requirements

- Home Assistant 2026.7 or later
- A Headscale server reachable via HTTPS, and a Headscale API key
- A GitHub account: the Home Assistant Marketplace needs it to add custom repositories

### 1. Add the repository

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=teddybaerd&repository=headscale-ha&category=integration)

Click the button, choose your Home Assistant instance and confirm. Or add it manually:

- **Home Assistant 2026.11 or later:** open **Settings → Marketplace**, select **Add from link**, enter `https://github.com/teddybaerd/headscale-ha` and select **Add**. Connect GitHub if asked.
- **Home Assistant 2026.10 or earlier (HACS):** open **HACS → ⋮ → Custom repositories**, enter the same URL, choose the type **Integration** and select **Add**.

### 2. Install and restart

Open **Headscale Monitor** in the Marketplace (or HACS), install it (HACS: **Download**) and restart Home Assistant.

### 3. Create an API key

On the Headscale host (adjust the container name if yours differs):

```bash
sudo docker exec headscale headscale apikeys create
```

Copy the key right away; Headscale shows it only once. Keys expire after 90 days by default (change it with `--expiration`, for example `--expiration 365d`; shorter is safer), so note the date. When authentication fails, Home Assistant starts a reauthentication flow. Do not paste keys into GitHub issues or chats.

### 4. Set up the integration

[![Open your Home Assistant instance and start setting up Headscale Monitor.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=headscale_monitor)

Click the button, or open **Settings → Devices & services → Add integration** and search for **Headscale Monitor**. Enter the origin URL without a path (for example `https://headscale.example.com`) and the API key.

### 5. Add the dashboard card (optional)

Reload the browser (companion app: reload or reset the frontend cache). Edit a dashboard, choose **Add card** and pick **Headscale Monitor**. See [Dashboard card](#dashboard-card) for the options.

### Manual installation

Instead of steps 1 and 2, copy `custom_components/headscale_monitor` into the `custom_components` folder of your Home Assistant configuration directory and restart. Updates are then manual too.

## Devices and entities

For each node: connection to control server, IP address, last seen, key expiry, and counts of advertised, approved and subnet/exit routes. The subnet/exit routes list includes default routes (0.0.0.0/0 and ::/0). The route lists and additional IP addresses are entity attributes. New nodes are discovered during polling; removed nodes become unavailable and can be deleted manually together with their entities. A connection to the control server does not establish peer-to-peer reachability. Approved routes are not necessarily currently advertised or working. The node's expiry field is displayed as a timestamp; if Headscale supplies no usable timestamp it is unknown. This is the node expiry, not the API key expiry. Last seen is supplied by Headscale and may remain old while a node is online; it is not a live heartbeat. Tailscale cloud-specific update and network diagnostics are not available.

## Dashboard card

> **Companion card:** [Headscale Tunnel Card](https://github.com/teddybaerd/ha-headscale-card) draws the active connections as an illustrated plan. It is installed separately from its own repository.

The integration ships its own card, no extra HACS download or resource entry needed. After installing or updating, restart Home Assistant and reload the browser (in the companion app: reload or reset the frontend cache). Then edit a dashboard, choose **Add card** and pick **Headscale Monitor**. Nothing is added to your dashboards automatically.

```yaml
type: custom:headscale-monitor-card
```

The card finds all nodes itself, groups those with routes as routers/exit nodes, and warns about advertised but unapproved routes and keys that expire soon. Everything can be set in the visual editor:

| Option | Default | Meaning |
| --- | --- | --- |
| `title` | `Headscale` | Card title |
| `config_entry` | all | Restrict to one Headscale server |
| `only_devices` | all | Show only these nodes; new nodes then do not appear automatically |
| `hidden_devices` | none | Hide these nodes |
| `router_devices` | automatic | Treat exactly these nodes as routers |
| `device_order` | by name | Show these nodes first |
| `expiry_warning_days` | `14` | Warn this many days before a node key expires |
| `animation` | `true` | Animated header (off with reduced motion) |
| `show_note` | `true` | Explanation below the nodes |

The header status reflects only the nodes shown on the card (the routers, if any). Node names follow the device names in Home Assistant. Disabled devices and disabled entities are not shown or read. Automatic router detection and the unapproved-route warning need both route sensors (advertised and approved); without them set `router_devices` manually. If a node without a known role is not online, the header reports an incomplete status. Labels are available in German and English.

## Removing old devices

After removing an old node in Headscale/Headplane, open its device page in Home Assistant and choose **Delete** in the device menu. Home Assistant removes the local device and its associated entities. Before deletion, the integration makes a fresh, read-only request to Headscale to confirm that the node ID is absent. Nodes still registered in Headscale (including offline nodes), the Headscale hub, and devices whose absence cannot be verified because of an API/authentication error cannot be deleted. Nothing is deleted from Headscale by this action. No automatic cleanup is performed.

After updating, restart Home Assistant to load the removal support and bundled brand images. If the old placeholder persists, refresh the browser.

## Security

The integration sends only GET requests to `/api/v1/node`; it does not provide write actions. Nevertheless, a Headscale API key can administer Headscale and is not limited to read access merely because this integration only reads. Protect backups and configuration; restrict API exposure where practical, use TLS, use a separate key, and revoke it if compromised. Redirects are disabled for authenticated requests.

## Scope and limitations

Polling interval: 60 seconds. This is community software and may need changes for future Home Assistant or Headscale versions. The integration stores API credentials in the Home Assistant config entry, not in the repository. Node data may contain sensitive information; diagnostics or logs should be sanitized before sharing.

API reference: https://github.com/juanfont/headscale/blob/v0.29.4/proto/headscale/v1/node.proto

## License, origin and AI assistance

This project is licensed under the [Apache License 2.0](LICENSE).

The implementation was developed for a self-hosted Headscale server and was informed by Home Assistant Core's [Tailscale integration](https://github.com/home-assistant/core/tree/2026.7.4/homeassistant/components/tailscale), which is licensed under Apache 2.0. Its config flow and entity/coordinator patterns were consulted and adapted for Headscale's different REST API. This repository is an independently maintained custom integration; it is not an official Home Assistant integration or a GitHub fork of the Home Assistant repository. See [NOTICE](NOTICE) for attribution.

This project was created by Markus (teddybaerd) with the assistance of OpenAI's ChatGPT (Codex), which helped research, generate, and document the code. It remains experimental; basic live Home Assistant and Headscale testing has been performed, but broader testing is still required.

## Brand artwork

The bundled icon adapts the dots, colors and brackets of the [Headscale artwork](https://github.com/juanfont/headscale/tree/main/docs/assets/logo) into a square layout. The wider logo retains the upstream layout. Attribution, source details and the upstream BSD-3-Clause license are included in `custom_components/headscale_monitor/brand/`. Headscale Monitor is an independent community integration, not endorsed by Headscale or Tailscale. No Tailscale logo or Home Assistant logo is included.
