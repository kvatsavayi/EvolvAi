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
        f"{deployment_name}: local-model runtime wrapper over the agent-pods runtime. "
        f"Exposure={exposure}. Provider={provider}. Model={model_name}."
    )


def _package_requirements() -> list[str]:
    requirements = ["pydantic>=2.8.0", "fastapi>=0.116.0", "uvicorn>=0.30.0"]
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

        os.environ.setdefault("MODEL_PROVIDER", os.environ.get("MODEL_PROVIDER", "ollama"))
        os.environ.setdefault("MODEL_NAME", os.environ.get("MODEL_NAME", "llama3.1:8b"))
        os.environ.setdefault("MODEL_BASE_URL", os.environ.get("MODEL_BASE_URL", "http://127.0.0.1:11434"))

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
    raise RuntimeError("Hosted deployment automation was removed. Use the local runtime and your CI/CD pipeline instead.")


def main() -> None:
    agent = deploy_agent()
    print(agent)


if __name__ == "__main__":
    main()
