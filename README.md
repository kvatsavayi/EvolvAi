# agent-pods

Prototype pod-based agent runtime with lineage tracking and executor reward firewall.

Trajectory QA architecture principles live in [TRAJECTORY_PRINCIPLES.md](/Users/kvatsava/Dev/evol/agent-pods/TRAJECTORY_PRINCIPLES.md). Those invariants define the core loop and role separation for the adversarial evaluation system.

## Quickstart

```bash
cd agent-pods
python -m venv .venv
source .venv/bin/activate
pip install -e .[dev]
pytest -q
uvicorn apps.api.main:app --reload --port 8000
```

## API

- `POST /v1/requests`
- `GET /v1/requests/{id}`
- `GET /v1/pods`
- `POST /v1/replay/{run_id}`
