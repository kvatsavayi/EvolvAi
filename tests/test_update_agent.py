from __future__ import annotations

from src.update_agent import _deployment_description, _package_requirements


def test_package_requirements_include_install_source(monkeypatch) -> None:
    monkeypatch.setenv("INSTALL_SOURCE", "git+https://github.com/kvatsavayi/EvolvAi.git@main")
    requirements = _package_requirements()
    assert "abacusai" in requirements
    assert "git+https://github.com/kvatsavayi/EvolvAi.git@main" in requirements


def test_deployment_description_uses_runtime_env(monkeypatch) -> None:
    monkeypatch.setenv("DEPLOYMENT_NAME", "evolvai-runtime")
    monkeypatch.setenv("DEPLOYMENT_EXPOSURE", "both")
    monkeypatch.setenv("MODEL_PROVIDER", "abacus")
    monkeypatch.setenv("MODEL_NAME", "route-llm")
    description = _deployment_description()
    assert "evolvai-runtime" in description
    assert "Exposure=both" in description
    assert "Provider=abacus" in description
