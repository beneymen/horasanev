"""Test setup for HorasanEv."""
from pathlib import Path

import custom_components
import pytest

# The test plugin ships its own custom_components package; add ours to its search path.
_OURS = str(Path(__file__).resolve().parent.parent / "custom_components")
if _OURS not in custom_components.__path__:
    custom_components.__path__.append(_OURS)


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Let Home Assistant load custom_components/horasanev."""
    yield
