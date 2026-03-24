from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def _require_env(name: str) -> str:
    value = str(os.environ.get(name, "")).strip()
    if not value:
        raise RuntimeError(f"{name} environment variable is required")
    return value


def _optional_env(name: str) -> str | None:
    value = str(os.environ.get(name, "")).strip()
    return value or None


def _deployment_description() -> str:
    deployment_name = _require_env("DEPLOYMENT_NAME")
    exposure = _optional_env("DEPLOYMENT_EXPOSURE") or "both"
    provider = _optional_env("MODEL_PROVIDER") or "unknown"
    model_name = _optional_env("MODEL_NAME") or "unknown"
    return (
        f"{deployment_name}: thin Abacus wrapper over the agent-pods runtime. "
        f"Exposure={exposure}. Provider={provider}. Model={model_name}."
    )


def _package_requirements() -> list[str]:
    requirements = ["abacusai", "pydantic>=2.8.0", "fastapi>=0.116.0", "uvicorn>=0.30.0"]
    install_source = _require_env("INSTALL_SOURCE")
    requirements.append(install_source)
    return requirements


def _workflow_function():
    def run_runtime(user_input: str, request_type: str = "general", max_steps: int = 4) -> dict[str, Any]:
        import os
        import sys
        from pathlib import Path

        root = Path.cwd()
        if str(root) not in sys.path:
            sys.path.insert(0, str(root))

        os.environ.setdefault("MODEL_PROVIDER", os.environ.get("MODEL_PROVIDER", "abacus"))
        os.environ.setdefault("MODEL_NAME", os.environ.get("MODEL_NAME", "route-llm"))
        os.environ.setdefault("MODEL_BASE_URL", os.environ.get("MODEL_BASE_URL", "https://routellm.abacus.ai/v1"))

        from core_runtime.execute import execute_request
        from core_runtime.state import build_runtime_state

        state = build_runtime_state()
        return execute_request(
            {
                "user_input": user_input,
                "request_type": request_type,
                "max_steps": max_steps,
                "retry_same_persona_once": False,
            },
            state=state,
        )

    return run_runtime


def deploy_agent() -> Any:
    from abacusai import ApiClient, AgentInterface, WorkflowGraph, WorkflowGraphNode

    api_key = _require_env("ABACUS_API_KEY")
    project_id = _require_env("ABACUS_PROJECT_ID")
    model_id = _optional_env("ABACUS_MODEL_ID")
    deployment_name = _require_env("DEPLOYMENT_NAME")

    client = ApiClient(api_key=api_key)
    runtime_node = WorkflowGraphNode(
        "Runtime",
        _workflow_function(),
        output_mappings=["workflow_result"],
    )
    workflow_graph = WorkflowGraph(
        nodes=[runtime_node],
        specification_type="data_flow",
    )

    kwargs = dict(
        name=deployment_name,
        workflow_graph=workflow_graph,
        agent_interface=AgentInterface.DEFAULT,
        description=_deployment_description(),
        package_requirements=_package_requirements(),
        included_modules=[],
    )

    if model_id:
        agent = client.update_agent(model_id=model_id, **kwargs)
    else:
        agent = client.create_agent(project_id=project_id, **kwargs)
    agent.wait_for_publish()
    return agent


def main() -> None:
    agent = deploy_agent()
    print(agent)


if __name__ == "__main__":
    main()
