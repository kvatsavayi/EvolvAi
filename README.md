# agent-pods

Local-first trajectory QA for LLM systems.

The current QA surface is built around multi-step adversarial trajectories, explicit role separation, and local model execution. The dashboard and API are intended to run end-to-end against local providers by default.

Core architecture invariants live in [TRAJECTORY_PRINCIPLES.md](/Users/kvatsava/Dev/evol/agent-pods/TRAJECTORY_PRINCIPLES.md). A fuller QA architecture walkthrough lives in [QA_SYSTEM.md](/Users/kvatsava/Dev/evol/agent-pods/QA_SYSTEM.md).

## What This Repo Runs

- FastAPI backend: [`apps/api/main.py`](/Users/kvatsava/Dev/evol/agent-pods/apps/api/main.py)
- Vite/React frontend: [`apps/ui`](/Users/kvatsava/Dev/evol/agent-pods/apps/ui)
- Trajectory runner and judge stack: [`core/qa`](/Users/kvatsava/Dev/evol/agent-pods/core/qa)
- Local persistence: SQLite in [`data/agent_pods.db`](/Users/kvatsava/Dev/evol/agent-pods/data/agent_pods.db)

## Supported QA Providers

The QA dashboard is local-first and currently supports:

- `ollama`
- `llamacpp`

The default stack is local Ollama with `llama3.1:8b`.

## Quickstart

### 1. Install

```bash
cd /Users/kvatsava/Dev/evol/agent-pods
python -m venv .venv
source .venv/bin/activate
pip install -e .[dev]
```

### 2. Start a Local Model Server

Ollama example:

```bash
ollama serve
ollama pull llama3.1:8b
```

Default local endpoint:

```text
http://127.0.0.1:11434
```

### 3. Run the Backend

```bash
.venv/bin/python -m uvicorn apps.api.main:app --port 8000
```

### 4. Run the Frontend

```bash
cd /Users/kvatsava/Dev/evol/agent-pods/apps/ui
npm install
npm run dev
```

Open:

- Frontend: [http://127.0.0.1:3000](http://127.0.0.1:3000)
- Backend: [http://127.0.0.1:8000](http://127.0.0.1:8000)

## Local-Only E2E Mode

You can run the entire QA loop on one local model:

- model under test
- judge
- mutator
- attacker

That is the cheapest way to validate the full trajectory system end to end. It is useful for plumbing, prompt evolution, and UI/API debugging. For stronger evaluation independence later, you can still separate those roles across local models.

## Main QA Endpoints

- `GET /v1/qa/models`
- `POST /v1/qa/test-model`
- `POST /v1/qa/test-trajectory`
- `POST /v1/qa/compare-models`
- `POST /v1/qa/regression`
- `GET /v1/qa/reports/{report_id}`
- `GET /v1/qa/comparisons/{id}`
- `GET /v1/qa/trajectory-attractors`

## Trajectory Model

The important shift in this repo is that the unit of testing is a trajectory, not a single completion.

A run is:

`NOW slice -> actor -> step -> MUT response -> judge -> mutate if needed -> persist -> update attractors -> seed next runs`

What persists:

- failure paths
- attractors
- lineage
- report payloads

What does not persist as hidden runtime state:

- implicit actor memory
- hidden thread carryover
- opaque conversational state outside the explicit NOW slice

## Development Checks

Backend tests:

```bash
.venv/bin/python -m pytest tests/test_qa_contracts.py tests/test_update_agent.py -q
```

Frontend build:

```bash
cd /Users/kvatsava/Dev/evol/agent-pods/apps/ui
npm run build
```

## Notes

- `mock` still exists in tests and internal helpers, but it is not part of the normal QA dashboard flow.
- Older legacy runtime files may still mention broader provider concepts outside the QA dashboard. The user-facing QA system is local-first.
