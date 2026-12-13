# WhaleGenie file schemas

Machine-readable contracts for the JSON files the editor, engine and MCP surface share:

- [action-semantics.schema.json](action-semantics.schema.json) — `ActionSemantics.json` (engine facts)
- [action-display.schema.json](action-display.schema.json) — `ActionDisplay.json` (labels, ports, outputs, summary)
- [graph.schema.json](graph.schema.json) — a macro graph / loose `graph.json`
- [protocol.json](protocol.json) — the machine-readable index used by MCP

MCP exposes the same files as:

- `whalegenie://schemas`
- `whalegenie://schemas/{name}`
- `whalegenie://protocol`
- tool `whalegenie_schema`

The canonical JSON is embedded into `WhaleGenie.Mcp`; the shared samples are
`tests/fixtures/schema/action-semantics.sample.json` and `tests/fixtures/schema/graph.sample.json`.
