"""AgentLens LangGraph adapter module."""

from ._loader import load_root_adapter

_mod = load_root_adapter("langgraph_adapter.py")

TracedGraph = _mod.TracedGraph
LangGraphCallbackHandler = _mod.LangGraphCallbackHandler

__all__ = ["TracedGraph", "LangGraphCallbackHandler"]
