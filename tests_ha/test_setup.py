"""Load and set up the integration in a real Home Assistant test instance."""
from unittest.mock import patch

from homeassistant.config_entries import ConfigEntryState
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from custom_components.headscale_monitor.const import CONF_API_KEY, CONF_URL, DOMAIN

NODES = {
    "1": {
        "id": "1", "name": "node-a", "givenName": "node-a", "online": True,
        "lastSeen": "2026-01-01T00:00:00Z", "expiry": "2030-01-01T00:00:00Z",
        "ipAddresses": ["100.64.0.1"], "user": {"name": "demo"},
        "approvedRoutes": [], "availableRoutes": [],
    }
}


async def test_setup_entities_and_unload(hass):
    """Cover the whole path from the config flow to unloading the entry."""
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

        assert await hass.config_entries.async_unload(entry.entry_id)
        await hass.async_block_till_done()
        assert entry.state is ConfigEntryState.NOT_LOADED
