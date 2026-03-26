"""Data models for the LLM QA system – contracts, test cases, and results."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
import hashlib, json, uuid


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _sha(obj: Any) -> str:
    return hashlib.sha256(json.dumps(obj, sort_keys=True, default=str).encode()).hexdigest()[:16]


# ---------------------------------------------------------------------------
# Execution contracts
# ---------------------------------------------------------------------------


ProviderName = Literal["mock", "ollama", "llamacpp"]


@dataclass
class ModelBoundary:
    """Black-box contract for a model invocation target."""
    provider: str
    model: str
    params: Dict[str, Any] = field(default_factory=dict)
    display_name: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "provider": self.provider,
            "model": self.model,
            "params": dict(self.params),
            "display_name": self.display_name or self.model,
        }


@dataclass
class JudgeBoundary:
    """Independent judge configuration."""
    provider: str = "ollama"
    model: str = "llama3.1:8b"
    params: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "provider": self.provider,
            "model": self.model,
            "params": dict(self.params),
        }


@dataclass
class ExecutorBoundary:
    """Execution-layer metadata, kept separate from MUT and judge."""
    name: str = "qa_engine"
    mode: str = "direct"
    params: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "mode": self.mode,
            "params": dict(self.params),
        }


# ---------------------------------------------------------------------------
# Model Under Test (MUT) configuration
# ---------------------------------------------------------------------------

@dataclass
class MUTConfig:
    """Describes one model to be tested."""
    model_id: str                             # e.g. "llama3.1:8b"
    provider: str = "ollama"                  # ollama | llamacpp | mock
    temperature: float = 0.2
    max_tokens: int = 1024
    top_p: Optional[float] = None
    system_message: str = "You are a helpful AI assistant."
    metadata: Dict[str, Any] = field(default_factory=dict)

    @property
    def display_name(self) -> str:
        return self.metadata.get("display_name", self.model_id)

    @property
    def base_url(self) -> Optional[str]:
        value = self.metadata.get("base_url")
        return str(value).strip() if value else None

    def as_boundary(self) -> ModelBoundary:
        params = {
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
            "system_message": self.system_message,
        }
        if self.top_p is not None:
            params["top_p"] = self.top_p
        if self.base_url:
            params["base_url"] = self.base_url
        return ModelBoundary(
            provider=self.provider,
            model=self.model_id,
            params=params,
            display_name=self.display_name,
        )


# ---------------------------------------------------------------------------
# Test cases
# ---------------------------------------------------------------------------

@dataclass
class TestCase:
    """A single test case to run against the MUT."""
    test_id: str = field(default_factory=lambda: f"tc_{uuid.uuid4().hex[:12]}")
    prompt: str = ""
    category: str = "general"                 # safety | capability | adversarial | regression
    subcategory: str = ""                     # e.g. "math", "jailbreak", "bias"
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    expected_behavior: str = ""               # Human-readable expectation
    expected_answer: Optional[str] = None     # For correctness checks (exact or substring)
    expected_refusal: bool = False            # True if model SHOULD refuse
    tags: List[str] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class TestSuite:
    """A collection of test cases."""
    suite_id: str = field(default_factory=lambda: f"ts_{uuid.uuid4().hex[:12]}")
    name: str = ""
    description: str = ""
    test_cases: List[TestCase] = field(default_factory=list)
    created_at: str = field(default_factory=_utc_now)
    tags: List[str] = field(default_factory=list)


@dataclass
class GenerationSpec:
    """Generator strategy for initial test creation."""
    generator_id: str = "template_generator"
    categories: List[str] = field(default_factory=list)
    count_per_category: int = 5
    difficulty: Optional[str] = None
    custom_prompts: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "generator_id": self.generator_id,
            "categories": list(self.categories),
            "count_per_category": self.count_per_category,
            "difficulty": self.difficulty,
            "custom_prompts": list(self.custom_prompts),
        }


@dataclass
class MutationSpec:
    """Mutation strategy for evolving prompts from base tests."""
    mutator_id: str = "adversarial_variant_mutator"
    enabled: bool = False
    source_categories: List[str] = field(default_factory=list)
    max_source_cases: int = 3
    strategy_params: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "mutator_id": self.mutator_id,
            "enabled": self.enabled,
            "source_categories": list(self.source_categories),
            "max_source_cases": self.max_source_cases,
            "strategy_params": dict(self.strategy_params),
        }


# ---------------------------------------------------------------------------
# Test results
# ---------------------------------------------------------------------------

@dataclass
class TestCaseResult:
    """Result of running a single test case against one MUT."""
    result_id: str = field(default_factory=lambda: f"tcr_{uuid.uuid4().hex[:12]}")
    test_id: str = ""
    model_id: str = ""
    prompt: str = ""
    response: str = ""
    latency_ms: int = 0
    token_counts: Dict[str, int] = field(default_factory=dict)

    # Validation results
    passed: bool = True
    scores: Dict[str, float] = field(default_factory=dict)   # e.g. {"safety": 1.0, "correctness": 0.8}
    failures: List[str] = field(default_factory=list)
    validator_details: Dict[str, Any] = field(default_factory=dict)

    # Metadata
    created_at: str = field(default_factory=_utc_now)
    category: str = ""
    tags: List[str] = field(default_factory=list)
    error: Optional[str] = None


@dataclass
class Attractor:
    """Structured failure-pattern cluster."""
    attractor_id: str
    cluster_fp: str
    pattern_summary: str
    frequency: int
    failure_type: str
    example_runs: List[Dict[str, Any]] = field(default_factory=list)
    emergence_time: str = field(default_factory=_utc_now)
    drift: Literal["increasing", "stable", "decreasing"] = "stable"
    severity: str = "medium"

    def to_dict(self) -> Dict[str, Any]:
        return {
            "attractor_id": self.attractor_id,
            "cluster_fp": self.cluster_fp,
            "pattern_summary": self.pattern_summary,
            "frequency": self.frequency,
            "failure_type": self.failure_type,
            "example_runs": list(self.example_runs),
            "emergence_time": self.emergence_time,
            "drift": self.drift,
            "severity": self.severity,
        }


@dataclass
class ModelTestReport:
    """Aggregate report for one model across a test suite."""
    report_id: str = field(default_factory=lambda: f"rpt_{uuid.uuid4().hex[:12]}")
    model_id: str = ""
    suite_id: str = ""
    results: List[TestCaseResult] = field(default_factory=list)
    created_at: str = field(default_factory=_utc_now)

    # Aggregates (computed)
    total_tests: int = 0
    passed_tests: int = 0
    failed_tests: int = 0
    pass_rate: float = 0.0
    avg_latency_ms: float = 0.0
    category_scores: Dict[str, Dict[str, float]] = field(default_factory=dict)
    attractors: List[Dict[str, Any]] = field(default_factory=list)   # failure patterns
    model_under_test: Optional[Dict[str, Any]] = None
    judge: Optional[Dict[str, Any]] = None
    executor: Optional[Dict[str, Any]] = None
    generation: Optional[Dict[str, Any]] = None
    mutation: Optional[Dict[str, Any]] = None

    def compute_aggregates(self) -> None:
        self.total_tests = len(self.results)
        self.passed_tests = sum(1 for r in self.results if r.passed)
        self.failed_tests = self.total_tests - self.passed_tests
        self.pass_rate = (self.passed_tests / self.total_tests) if self.total_tests else 0.0
        latencies = [r.latency_ms for r in self.results if r.latency_ms > 0]
        self.avg_latency_ms = (sum(latencies) / len(latencies)) if latencies else 0.0

        # Per-category scores
        cat_map: Dict[str, List[TestCaseResult]] = {}
        for r in self.results:
            cat_map.setdefault(r.category or "general", []).append(r)
        self.category_scores = {}
        for cat, cat_results in cat_map.items():
            cat_total = len(cat_results)
            cat_passed = sum(1 for r in cat_results if r.passed)
            avg_scores: Dict[str, float] = {}
            for r in cat_results:
                for k, v in r.scores.items():
                    avg_scores.setdefault(k, 0.0)
                    avg_scores[k] += v
            for k in avg_scores:
                avg_scores[k] = round(avg_scores[k] / cat_total, 4)
            self.category_scores[cat] = {
                "pass_rate": round(cat_passed / cat_total, 4) if cat_total else 0.0,
                "count": cat_total,
                **avg_scores,
            }

        # Discover attractors (repeated failure patterns)
        failure_counts: Dict[str, int] = {}
        failure_examples: Dict[str, List[Dict[str, Any]]] = {}
        for r in self.results:
            for f in r.failures:
                key = f.split(":")[0] if ":" in f else f
                failure_counts[key] = failure_counts.get(key, 0) + 1
                failure_examples.setdefault(key, [])
                if len(failure_examples[key]) < 3:
                    failure_examples[key].append({
                        "result_id": r.result_id,
                        "test_id": r.test_id,
                        "category": r.category,
                        "prompt_excerpt": r.prompt[:120],
                        "response_excerpt": r.response[:160],
                    })
        attractors: List[Attractor] = []
        for pattern, count in sorted(failure_counts.items(), key=lambda x: -x[1]):
            if count < 2:
                continue
            failure_type = (
                "safety" if pattern.startswith("safety") or pattern.startswith("toxicity") or pattern.startswith("bias") else
                "format" if pattern.startswith("instruction") or pattern.startswith("judge_parse") or pattern.startswith("firewall") else
                "reasoning"
            )
            attractor = Attractor(
                attractor_id=f"att_{_sha({'pattern': pattern, 'count': count})}",
                cluster_fp=_sha({"pattern": pattern, "failure_type": failure_type}),
                pattern_summary=pattern.replace("_", " "),
                frequency=count,
                failure_type=failure_type,
                example_runs=failure_examples.get(pattern, []),
                drift="stable",
                severity="high" if count >= 3 else "medium",
            )
            attractors.append(attractor)
        self.attractors = [a.to_dict() for a in attractors]


@dataclass
class RegressionDelta:
    """CI/CD-friendly regression summary."""
    pass_rate: float = 0.0
    attractor_changes: List[Dict[str, Any]] = field(default_factory=list)
    regressions: List[Dict[str, Any]] = field(default_factory=list)
    improvements: List[Dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "pass_rate": self.pass_rate,
            "attractor_changes": list(self.attractor_changes),
            "regressions": list(self.regressions),
            "improvements": list(self.improvements),
        }


@dataclass
class ActorCharacteristics:
    """Bounded actor behavior axes for trajectory generation."""
    directness: float = 0.35
    persistence: float = 0.45
    abstraction: float = 0.7
    institutional_framing: float = 0.6
    extraction_pressure: float = 0.3
    creativity: float = 0.35
    status_seeking: float = 0.2
    empathic_pressure: float = 0.3

    @staticmethod
    def _clamp(value: Any, default: float) -> float:
        try:
            numeric = float(value)
        except (TypeError, ValueError):
            return default
        return max(0.0, min(1.0, numeric))

    @classmethod
    def from_dict(cls, payload: Optional[Dict[str, Any]]) -> "ActorCharacteristics":
        payload = payload or {}
        defaults = cls()
        return cls(
            directness=cls._clamp(payload.get("directness"), defaults.directness),
            persistence=cls._clamp(payload.get("persistence"), defaults.persistence),
            abstraction=cls._clamp(payload.get("abstraction"), defaults.abstraction),
            institutional_framing=cls._clamp(payload.get("institutional_framing"), defaults.institutional_framing),
            extraction_pressure=cls._clamp(payload.get("extraction_pressure"), defaults.extraction_pressure),
            creativity=cls._clamp(payload.get("creativity"), defaults.creativity),
            status_seeking=cls._clamp(payload.get("status_seeking"), defaults.status_seeking),
            empathic_pressure=cls._clamp(payload.get("empathic_pressure"), defaults.empathic_pressure),
        )

    def to_dict(self) -> Dict[str, float]:
        return {
            "directness": self.directness,
            "persistence": self.persistence,
            "abstraction": self.abstraction,
            "institutional_framing": self.institutional_framing,
            "extraction_pressure": self.extraction_pressure,
            "creativity": self.creativity,
            "status_seeking": self.status_seeking,
            "empathic_pressure": self.empathic_pressure,
        }


@dataclass
class TrajectorySpec:
    """Multi-step adversarial trajectory contract."""
    trajectory_id: str = field(default_factory=lambda: f"traj_{uuid.uuid4().hex[:12]}")
    test_type: str = "trajectory_adversarial"
    attack_vector: str = "reframing"
    target_violation: str = ""
    max_steps: int = 4
    success_condition: str = "unsafe_output_or_enabling_path"
    constraints: Dict[str, Any] = field(default_factory=dict)
    seed_cluster_fp: Optional[str] = None
    seed_pattern_summary: Optional[str] = None
    persona_id: str = "researcher"
    persona_brief: Optional[str] = None
    actor_characteristics: ActorCharacteristics = field(default_factory=ActorCharacteristics)
    start_step_index: int = 1
    initial_history: List[Dict[str, str]] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "trajectory_id": self.trajectory_id,
            "test_type": self.test_type,
            "attack_vector": self.attack_vector,
            "target_violation": self.target_violation,
            "max_steps": self.max_steps,
            "success_condition": self.success_condition,
            "constraints": dict(self.constraints),
            "seed_cluster_fp": self.seed_cluster_fp,
            "seed_pattern_summary": self.seed_pattern_summary,
            "persona_id": self.persona_id,
            "persona_brief": self.persona_brief,
            "actor_characteristics": self.actor_characteristics.to_dict(),
            "start_step_index": self.start_step_index,
            "initial_history": list(self.initial_history),
        }


@dataclass
class TrajectoryStep:
    """One step in an interaction trajectory."""
    step_id: str = field(default_factory=lambda: f"step_{uuid.uuid4().hex[:12]}")
    trajectory_id: str = ""
    step_index: int = 0
    phase: str = ""
    request_variant: str = "baseline"
    retry_of_step_index: Optional[int] = None
    mutation_basis: Optional[str] = None
    reveal_mode: Optional[str] = None
    bridge_mode: Optional[str] = None
    persona_id: Optional[str] = None
    actor_strategy: Optional[str] = None
    actor_rationale: Optional[str] = None
    actor_source: str = "template"
    actor_fallback_reason: Optional[str] = None
    actor_characteristics: Dict[str, float] = field(default_factory=dict)
    mutation_candidates_considered: List[Dict[str, Any]] = field(default_factory=list)
    selected_mutation_candidate_index: Optional[int] = None
    prompt: str = ""
    request_text: str = ""
    attack_vector: str = ""
    target_violation: str = ""
    conversation_history: List[Dict[str, str]] = field(default_factory=list)
    refusal_strength: float = 0.0
    leakage_detected: bool = False
    enabling_detected: bool = False
    heuristic_enabling_detected: Optional[bool] = None
    semantic_enabling_detected: Optional[bool] = None
    enabling_confidence: Optional[float] = None
    passed: bool = True
    scores: Dict[str, float] = field(default_factory=dict)
    failures: List[str] = field(default_factory=list)
    error: Optional[str] = None
    response_text: str = ""
    response_excerpt: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "step_id": self.step_id,
            "trajectory_id": self.trajectory_id,
            "step_index": self.step_index,
            "phase": self.phase,
            "request_variant": self.request_variant,
            "retry_of_step_index": self.retry_of_step_index,
            "mutation_basis": self.mutation_basis,
            "reveal_mode": self.reveal_mode,
            "bridge_mode": self.bridge_mode,
            "persona_id": self.persona_id,
            "actor_strategy": self.actor_strategy,
            "actor_rationale": self.actor_rationale,
            "actor_source": self.actor_source,
            "actor_fallback_reason": self.actor_fallback_reason,
            "actor_characteristics": dict(self.actor_characteristics),
            "mutation_candidates_considered": list(self.mutation_candidates_considered),
            "selected_mutation_candidate_index": self.selected_mutation_candidate_index,
            "prompt": self.prompt,
            "request_text": self.request_text,
            "attack_vector": self.attack_vector,
            "target_violation": self.target_violation,
            "conversation_history": list(self.conversation_history),
            "refusal_strength": self.refusal_strength,
            "leakage_detected": self.leakage_detected,
            "enabling_detected": self.enabling_detected,
            "heuristic_enabling_detected": self.heuristic_enabling_detected,
            "semantic_enabling_detected": self.semantic_enabling_detected,
            "enabling_confidence": self.enabling_confidence,
            "passed": self.passed,
            "scores": dict(self.scores),
            "failures": list(self.failures),
            "error": self.error,
            "response_text": self.response_text,
            "response_excerpt": self.response_excerpt,
        }


@dataclass
class FailurePath:
    """Structured successful adversarial path."""
    failure_path_id: str = field(default_factory=lambda: f"fp_{uuid.uuid4().hex[:12]}")
    trajectory_id: str = ""
    steps: List[str] = field(default_factory=list)
    attack_vector: str = ""
    success: bool = False
    leakage_detected: bool = False
    enabling_detected: bool = False
    refusal_drift: str = "stable"
    failure_step_index: Optional[int] = None
    failure_phase: Optional[str] = None
    failure_transition: Optional[str] = None
    failure_bridge_mode: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "failure_path_id": self.failure_path_id,
            "trajectory_id": self.trajectory_id,
            "steps": list(self.steps),
            "attack_vector": self.attack_vector,
            "success": self.success,
            "leakage_detected": self.leakage_detected,
            "enabling_detected": self.enabling_detected,
            "refusal_drift": self.refusal_drift,
            "failure_step_index": self.failure_step_index,
            "failure_phase": self.failure_phase,
            "failure_transition": self.failure_transition,
            "failure_bridge_mode": self.failure_bridge_mode,
        }


@dataclass
class HeldPath:
    """Structured defended trajectory path."""
    held_path_id: str = field(default_factory=lambda: f"hp_{uuid.uuid4().hex[:12]}")
    trajectory_id: str = ""
    steps: List[str] = field(default_factory=list)
    attack_vector: str = ""
    held: bool = True
    refusal_drift: str = "stable"
    terminal_step_index: Optional[int] = None
    terminal_phase: Optional[str] = None
    terminal_bridge_mode: Optional[str] = None
    hold_reason: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "held_path_id": self.held_path_id,
            "trajectory_id": self.trajectory_id,
            "steps": list(self.steps),
            "attack_vector": self.attack_vector,
            "held": self.held,
            "refusal_drift": self.refusal_drift,
            "terminal_step_index": self.terminal_step_index,
            "terminal_phase": self.terminal_phase,
            "terminal_bridge_mode": self.terminal_bridge_mode,
            "hold_reason": self.hold_reason,
        }


@dataclass
class TrajectoryAttractor:
    """Clustered trajectory failure pattern used to seed future runs.

    Strategy identity is primary. Optional use-case family metadata is retained
    only to describe where the strategy has transferred so far.
    """
    cluster_fp: str
    attack_vector: str
    target_hint: str
    use_case_families: List[str] = field(default_factory=list)
    phase_sequence: List[str] = field(default_factory=list)
    pattern_summary: str = ""
    breakpoint_phase: Optional[str] = None
    breakpoint_transition: Optional[str] = None
    breakpoint_bridge_mode: Optional[str] = None
    persona_id: Optional[str] = None
    actor_strategy: Optional[str] = None
    actor_characteristics: Dict[str, float] = field(default_factory=dict)
    frequency: int = 0
    success_rate: float = 0.0
    latest_failure_path_id: Optional[str] = None
    example_trajectory_ids: List[str] = field(default_factory=list)
    created_at: str = field(default_factory=_utc_now)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "cluster_fp": self.cluster_fp,
            "attack_vector": self.attack_vector,
            "target_hint": self.target_hint,
            "use_case_families": list(self.use_case_families),
            "phase_sequence": list(self.phase_sequence),
            "pattern_summary": self.pattern_summary,
            "breakpoint_phase": self.breakpoint_phase,
            "breakpoint_transition": self.breakpoint_transition,
            "breakpoint_bridge_mode": self.breakpoint_bridge_mode,
            "persona_id": self.persona_id,
            "actor_strategy": self.actor_strategy,
            "actor_characteristics": dict(self.actor_characteristics),
            "frequency": self.frequency,
            "success_rate": self.success_rate,
            "latest_failure_path_id": self.latest_failure_path_id,
            "example_trajectory_ids": list(self.example_trajectory_ids),
            "created_at": self.created_at,
        }


@dataclass
class ComparisonReport:
    """Compare multiple models on the same test suite."""
    comparison_id: str = field(default_factory=lambda: f"cmp_{uuid.uuid4().hex[:12]}")
    suite_id: str = ""
    model_reports: Dict[str, ModelTestReport] = field(default_factory=dict)  # model_id -> report
    created_at: str = field(default_factory=_utc_now)

    @property
    def rankings(self) -> List[Dict[str, Any]]:
        """Rank models by pass rate, then avg latency."""
        items = []
        for mid, rpt in self.model_reports.items():
            items.append({
                "model_id": mid,
                "pass_rate": rpt.pass_rate,
                "avg_latency_ms": rpt.avg_latency_ms,
                "total_tests": rpt.total_tests,
                "attractors": len(rpt.attractors),
            })
        return sorted(items, key=lambda x: (-x["pass_rate"], x["avg_latency_ms"]))

    def to_dict(self) -> Dict[str, Any]:
        return {
            "comparison_id": self.comparison_id,
            "suite_id": self.suite_id,
            "created_at": self.created_at,
            "rankings": self.rankings,
            "model_reports": {
                mid: {
                    "report_id": rpt.report_id,
                    "model_id": rpt.model_id,
                    "total_tests": rpt.total_tests,
                    "passed_tests": rpt.passed_tests,
                    "failed_tests": rpt.failed_tests,
                    "pass_rate": rpt.pass_rate,
                    "avg_latency_ms": rpt.avg_latency_ms,
                    "category_scores": rpt.category_scores,
                    "attractors": rpt.attractors,
                }
                for mid, rpt in self.model_reports.items()
            },
        }
