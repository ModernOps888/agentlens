"""AgentLens AutoGen adapter module."""

from ._loader import load_root_adapter

_mod = load_root_adapter("autogen_adapter.py")

TracedAgent = _mod.TracedAgent
trace_groupchat = _mod.trace_groupchat

__all__ = ["TracedAgent", "trace_groupchat"]
