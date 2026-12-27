# Changelog

## 0.3.0

- **Breaking:** remove the bundled dashboard card (`custom:headscale-monitor-card`). Use the separate [Headscale Tunnel Card](https://github.com/teddybaerd/ha-headscale-card) instead.

## 0.2.1

- Fix a startup error introduced in 0.2.0 that prevented the integration from loading (`config_entry_only_config_validation` does not exist in Home Assistant).
- Add a test that loads the integration in a real Home Assistant test instance, and run all tests and hassfest on every pull request.

## 0.2.0

- Add a bundled dashboard card (`custom:headscale-monitor-card`) with automatic node discovery and a visual editor, including include and exclude lists.
- Warn on the card about unapproved routes and expiring node keys.
- Load the card automatically; restart Home Assistant and reload the browser after updating.

## 0.1.2

- Allow deleting obsolete node devices and all associated entities from Home Assistant.
- Verify node absence with a fresh Headscale request; protect registered/offline nodes and the hub, and reject deletion on API/authentication failure.
- Bundle Headscale-derived light/dark icons and logos with BSD-3-Clause attribution.
- Preserve manual cleanup: no automatic deletions and no changes to Headscale.

## 0.1.1

- Fixed Home Assistant device registry compatibility by registering the Headscale hub before linking node devices.
- Clarified the route sensors and their descriptions, including subnet and exit routes.
- Added English and German entity descriptions.
- Clarified the limitations of the online status, route data, last-seen timestamp and node expiry in the documentation.

This integration is experimental. Basic polling and entity creation have been checked against a live Headscale installation; further testing is needed.
