"""Manage entity IDs independently of display names."""

import logging

from homeassistant.core import callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er

from . import editor, frontend
from .const import DOMAIN
from .manager import Manager

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
_LOGGER = logging.getLogger(__name__)


@callback
def _remove_legacy_segment_entities(hass, entry):
    """Remove only this entry's obsolete text mirrors, leaving saved options intact."""
    registry = er.async_get(hass)
    prefixes = tuple(f"{entry.entry_id}_{kind}_" for kind in ("areas", "devices", "entities"))
    removed = 0
    for entity in er.async_entries_for_config_entry(registry, entry.entry_id):
        if (
            entity.platform != DOMAIN
            or entity.domain != "text"
            or not entity.unique_id.startswith(prefixes)
        ):
            continue
        registry.async_remove(entity.entity_id)
        # Also clear restored states that have no live platform entity to remove them.
        hass.states.async_remove(entity.entity_id)
        removed += 1
    if removed:
        _LOGGER.info(
            "Removed %s obsolete ID segment text entities; saved mappings retained", removed
        )


async def async_setup_entry(hass, entry):
    manager = Manager(hass, entry)
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = manager
    manager.start()
    try:
        editor.register(hass)
        await frontend.async_register(hass)
        _remove_legacy_segment_entities(hass, entry)
    except Exception:
        manager.stop()
        hass.data[DOMAIN].pop(entry.entry_id, None)
        frontend.unregister(hass)
        raise
    return True


async def async_unload_entry(hass, entry):
    hass.data[DOMAIN].pop(entry.entry_id).stop()
    frontend.unregister(hass)
    return True
