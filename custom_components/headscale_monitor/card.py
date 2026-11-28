"""Serve and load the bundled dashboard card."""
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.loader import async_get_integration

from .const import DOMAIN

URL_BASE = f"/{DOMAIN}_static"
CARD_FILE = "headscale-monitor-card.js"


async def async_register_card(hass):
    """Expose only the card directory and load the module in the frontend.

    The file is public like every frontend asset: it contains no secrets or data.
    The version query makes browsers fetch the new file after an update.
    """
    integration = await async_get_integration(hass, DOMAIN)
    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_BASE, str(Path(__file__).parent / "www"), False)]
    )
    add_extra_js_url(hass, f"{URL_BASE}/{CARD_FILE}?v={integration.version}")
