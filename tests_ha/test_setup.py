"""Load and set up the integration in a real Home Assistant test instance."""
import json
from pathlib import Path
from unittest.mock import patch

from homeassistant.config_entries import ConfigEntryState
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from custom_components.headscale_monitor.const import CONF_API_KEY, CONF_URL, DOMAIN

MANIFEST = Path(__file__).parents[1] / "custom_components/headscale_monitor/manifest.json"
NODES = {
    "1": {
        "id": "1", "name": "node-a", "givenName": "node-a", "online": True,
        "lastSeen": "2026-01-01T00:00:00Z", "expiry": "2030-01-01T00:00:00Z",
        "ipAddresses": ["100.64.0.1"], "user": {"name": "demo"},
        "approvedRoutes": [], "availableRoutes": [],
    }
}


async def test_setup_entities_card_and_unload(hass, hass_client):
    """Cover the whole path from the config flow to the served dashboard card."""
    with patch(
        "custom_components.headscale_monitor.api.HeadscaleClient.nodes",
        return_value=NODES,
    ):
        form = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
        assert form["type"] is FlowResultType.FORM

        result = await hass.config_entries.flow.async_configure(
            form["flow_id"],
            {CONF_URL: "https://headscale.example.com", CONF_API_KEY: "test-key"},
        )
        assert result["type"] is FlowResultType.CREATE_ENTRY
        await hass.async_block_till_done()

        entry = result["result"]
        assert entry.state is ConfigEntryState.LOADED

        entities = er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
        assert {entity.domain for entity in entities} == {"binary_sensor", "sensor"}

        # The card is registered with the version from the manifest and is downloadable.
        version = json.loads(MANIFEST.read_text())["version"]
        url = f"/{DOMAIN}_static/headscale-monitor-card.js"
        client = await hass_client()
        response = await client.get(url)
        assert response.status == 200
        assert "headscale-monitor-card" in await response.text()
        assert f"{url}?v={version}" in hass.data["frontend_extra_module_url"].urls

        assert await hass.config_entries.async_unload(entry.entry_id)
        await hass.async_block_till_done()
        assert entry.state is ConfigEntryState.NOT_LOADED
