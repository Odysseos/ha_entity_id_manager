"""An integration update must also invalidate the browser's editor module URL."""

import json
from pathlib import Path

from custom_components.entity_id_manager import frontend
from custom_components.entity_id_manager.const import VERSION


def test_editor_module_version_matches_integration_release():
    manifest = Path(frontend.__file__).with_name("manifest.json")
    assert VERSION == json.loads(manifest.read_text())["version"]
