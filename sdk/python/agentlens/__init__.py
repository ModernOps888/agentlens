"""AgentLens Python SDK package entrypoint.

Re-exports the standalone sdk/python/agentlens.py client while exposing the
agentlens.adapters subpackage cleanly when installed via pip install -e sdk/python.
"""

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

_STANDALONE_PATH = Path(__file__).resolve().parent.parent / "agentlens.py"


def _load_standalone_client():
    module_name = "_agentlens_standalone_client"
    existing = sys.modules.get(module_name)
    if existing is not None:
        return existing

    if not _STANDALONE_PATH.is_file():
        raise ImportError(
            f"AgentLens standalone module not found at {_STANDALONE_PATH}. "
            "Install in editable mode from sdk/python (pip install -e sdk/python)."
        )

    spec = spec_from_file_location(module_name, _STANDALONE_PATH)
    if spec is None or spec.loader is None:
        raise ImportError(f"Unable to load AgentLens module from {_STANDALONE_PATH}")

    module = module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


_client_module = _load_standalone_client()

AGENTLENS_DEFAULT_URL = _client_module.AGENTLENS_DEFAULT_URL
AgentLens = _client_module.AgentLens
logger = _client_module.logger
_detect_provider = _client_module._detect_provider
_is_coroutine_function = _client_module._is_coroutine_function

__version__ = "1.4.2"
__all__ = [
    "AGENTLENS_DEFAULT_URL",
    "AgentLens",
    "logger",
    "__version__",
]
