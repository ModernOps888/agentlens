"""AgentLens CrewAI adapter module."""

from ._loader import load_root_adapter

_mod = load_root_adapter("crewai_adapter.py")

TracedCrew = _mod.TracedCrew
CrewAIStepCallback = _mod.CrewAIStepCallback

__all__ = ["TracedCrew", "CrewAIStepCallback"]
