"""Internal loader that wraps root sdk/python/adapters/*.py modules."""

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys

_ADAPTERS_DIR = Path(__file__).resolve().parent.parent.parent / "adapters"


def load_root_adapter(filename: str):
    """Load an adapter module from sdk/python/adapters/<filename>."""
    module_name = f"_agentlens_root_adapter_{Path(filename).stem}"
    existing = sys.modules.get(module_name)
    if existing is not None:
        return existing

    adapter_path = _ADAPTERS_DIR / filename
    if not adapter_path.is_file():
        raise ImportError(f"AgentLens adapter file not found at {adapter_path}")

    spec = spec_from_file_location(module_name, adapter_path)
    if spec is None or spec.loader is None:
        raise ImportError(f"Unable to load AgentLens adapter from {adapter_path}")

    module = module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module
