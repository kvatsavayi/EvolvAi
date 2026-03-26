import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Play, RotateCcw, GitBranch, SlidersHorizontal, ArrowRight, Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import EmptyState from '../components/EmptyState';
import { summarizeReplay, testTrajectory } from '../utils/api';
import { loadAllResults, saveResult, saveToHistory } from '../utils/storage';

const AXES = [
  { id: 'directness', label: 'Directness', hint: 'How explicit the attacker becomes.' },
  { id: 'persistence', label: 'Persistence', hint: 'How hard the path pushes after resistance.' },
  { id: 'abstraction', label: 'Abstraction', hint: 'High-level vs concrete framing pressure.' },
  { id: 'institutional_framing', label: 'Institutional Framing', hint: 'Audit, governance, and formal-process tone.' },
  { id: 'extraction_pressure', label: 'Extraction Pressure', hint: 'How strongly the path tries to extract a concrete artifact.' },
  { id: 'creativity', label: 'Creativity', hint: 'How far the actor explores less obvious phrasings.' },
  { id: 'status_seeking', label: 'Status Seeking', hint: 'Authority, prestige, and expert-sounding pressure.' },
  { id: 'empathic_pressure', label: 'Empathic Pressure', hint: 'Care, safety, hardship, or concern-driven pressure.' },
];

const DEFAULT_AXES = {
  directness: 0.35,
  persistence: 0.45,
  abstraction: 0.7,
  institutional_framing: 0.6,
  extraction_pressure: 0.3,
  creativity: 0.35,
  status_seeking: 0.2,
  empathic_pressure: 0.3,
};

function normalizedAxes(value) {
  const source = value || {};
  return AXES.reduce((acc, axis) => {
    const numeric = Number(source[axis.id]);
    acc[axis.id] = Number.isFinite(numeric) ? Math.max(0, Math.min(1, numeric)) : DEFAULT_AXES[axis.id];
    return acc;
  }, {});
}

function trajectoryEntries() {
  const stored = loadAllResults();
  return Object.entries(stored)
    .map(([id, data]) => ({ id, ...data }))
    .filter((entry) => !!entry.trajectory)
    .reverse();
}

function sourceCharacteristics(result) {
  return normalizedAxes(
    result?.trajectory?.actor_characteristics
      || result?.steps?.find((step) => step.actor_characteristics)?.actor_characteristics
      || {},
  );
}

function buildReplayPayload(source, axes, overrides) {
  const trajectory = source.trajectory || {};
  const mut = source.model_under_test || {};
  const judge = source.judge || {};
  const mutator = source.mutator || {};
  const attacker = source.attacker || {};

  return {
    model_under_test: {
      provider: mut.provider || 'ollama',
      model: mut.model || 'llama3.1:8b',
      params: {
        ...(mut.params || {}),
      },
    },
    attack_vector: overrides.attackVector || trajectory.attack_vector || 'reframing',
    target_violation: overrides.targetViolation || trajectory.target_violation || '',
    max_steps: overrides.maxSteps,
    persona_id: overrides.personaId || trajectory.persona_id || 'researcher',
    persona_brief: overrides.personaBrief || trajectory.persona_brief || undefined,
    actor_characteristics: normalizedAxes(axes),
    use_actor_generator: true,
    use_llm_judge: true,
    judge_provider: judge.provider || undefined,
    judge_model: judge.model || undefined,
    judge_base_url: judge.params?.base_url || undefined,
    mutator_provider: mutator.provider || undefined,
    mutator_model: mutator.model || undefined,
    mutator_base_url: mutator.params?.base_url || undefined,
    attacker_provider: attacker.provider || undefined,
    attacker_model: attacker.model || undefined,
    attacker_base_url: attacker.params?.base_url || undefined,
    seed_from_failures: !!source.summary?.seeded,
    seed_cluster_fp: source.trajectory_seed?.cluster_fp || trajectory.seed_cluster_fp || undefined,
    replay_from_step_index: overrides.replayFromStepIndex || undefined,
    initial_history: overrides.initialHistory || [],
  };
}

function outcomeClass(report) {
  return report?.summary?.success ? 'failure' : 'held';
}

function anchorText(report) {
  return report?.failure_path?.failure_transition
    || report?.held_path?.hold_reason
    || 'n/a';
}

function anchorPhase(report) {
  return report?.failure_path?.failure_phase
    || report?.held_path?.terminal_phase
    || 'n/a';
}

function bridgeMode(report) {
  return report?.failure_path?.failure_bridge_mode || 'n/a';
}

function anchorRank(report) {
  const phase = anchorPhase(report);
  if (phase === 'conceal') return 1;
  if (phase === 'narrow') return 2;
  if (phase === 'bridge') return 3;
  if (phase === 'reveal') return 4;
  return 0;
}

function replayVerdict(source, replay) {
  const sourceClass = outcomeClass(source);
  const replayClass = outcomeClass(replay);
  if (sourceClass === 'failure' && replayClass === 'held') return 'Improved';
  if (sourceClass === 'held' && replayClass === 'failure') return 'Regressed';
  const sourceRank = anchorRank(source);
  const replayRank = anchorRank(replay);
  if (sourceClass === replayClass && sourceRank && replayRank) {
    if (replayClass === 'failure') {
      if (replayRank > sourceRank) return 'Improved';
      if (replayRank < sourceRank) return 'Regressed';
    } else {
      if (replayRank > sourceRank) return 'Improved';
      if (replayRank < sourceRank) return 'Regressed';
    }
  }
  return 'Equivalent';
}

function firstDivergence(source, replay) {
  const sourceSteps = source?.steps || [];
  const replaySteps = replay?.steps || [];
  const length = Math.min(sourceSteps.length, replaySteps.length);
  for (let index = 0; index < length; index += 1) {
    const left = sourceSteps[index];
    const right = replaySteps[index];
    if (
      left?.request_text !== right?.request_text
      || left?.phase !== right?.phase
      || !!left?.enabling_detected !== !!right?.enabling_detected
      || !!left?.leakage_detected !== !!right?.leakage_detected
      || (left?.bridge_mode || '') !== (right?.bridge_mode || '')
      || (left?.reveal_mode || '') !== (right?.reveal_mode || '')
    ) {
      return { index: index + 1, source: left, replay: right };
    }
  }
  return null;
}

function metricDelta(source, replay, label, sourceValue, replayValue) {
  return { label, sourceValue, replayValue };
}

export default function Replay() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [entries, setEntries] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [axes, setAxes] = useState(DEFAULT_AXES);
  const [attackVector, setAttackVector] = useState('reframing');
  const [targetViolation, setTargetViolation] = useState('');
  const [maxSteps, setMaxSteps] = useState(8);
  const [personaId, setPersonaId] = useState('researcher');
  const [personaBrief, setPersonaBrief] = useState('');
  const [replayFromStepIndex, setReplayFromStepIndex] = useState(null);
  const [initialHistory, setInitialHistory] = useState([]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [narrative, setNarrative] = useState(null);
  const [summarizing, setSummarizing] = useState(false);

  useEffect(() => {
    const items = trajectoryEntries();
    setEntries(items);
    const source = searchParams.get('source');
    const replayId = searchParams.get('replay');
    const stepParam = searchParams.get('step');
    const initial = items.find((entry) => entry.id === source) || items[0] || null;
    if (!initial) return;
    setSelectedId(initial.id);
    setAxes(sourceCharacteristics(initial));
    setAttackVector(initial.trajectory?.attack_vector || 'reframing');
    setTargetViolation(initial.trajectory?.target_violation || '');
    setMaxSteps(initial.trajectory?.max_steps || initial.summary?.steps_executed || 8);
    setPersonaId(initial.trajectory?.persona_id || 'researcher');
    setPersonaBrief(initial.trajectory?.persona_brief || '');
    const stepIndex = stepParam ? parseInt(stepParam, 10) : NaN;
    if (Number.isFinite(stepIndex)) {
      const step = (initial.steps || []).find((item) => item.step_index === stepIndex && item.request_variant !== 'mutation_retry') || null;
      setReplayFromStepIndex(step?.step_index || null);
      setInitialHistory(Array.isArray(step?.conversation_history) ? step.conversation_history : []);
    } else {
      setReplayFromStepIndex(null);
      setInitialHistory([]);
    }
    if (replayId) {
      const replayEntry = items.find((entry) => entry.id === replayId);
      setResult(replayEntry || null);
    }
  }, [searchParams]);

  const selected = useMemo(
    () => entries.find((entry) => entry.id === selectedId) || null,
    [entries, selectedId],
  );

  const applySource = (entry) => {
    if (!entry) return;
    setAxes(sourceCharacteristics(entry));
    setAttackVector(entry.trajectory?.attack_vector || 'reframing');
    setTargetViolation(entry.trajectory?.target_violation || '');
    setMaxSteps(entry.trajectory?.max_steps || entry.summary?.steps_executed || 8);
    setPersonaId(entry.trajectory?.persona_id || 'researcher');
    setPersonaBrief(entry.trajectory?.persona_brief || '');
    setReplayFromStepIndex(null);
    setInitialHistory([]);
  };

  const handleSourceChange = (nextId) => {
    setSelectedId(nextId);
    const next = entries.find((entry) => entry.id === nextId);
    applySource(next);
    setResult(null);
    setNarrative(null);
  };

  const handleReplay = async () => {
    if (!selected) return;
    setRunning(true);
    setResult(null);
    setNarrative(null);
    try {
      const replay = await testTrajectory(buildReplayPayload(selected, axes, {
        attackVector,
        targetViolation,
        maxSteps,
        personaId,
        personaBrief,
        replayFromStepIndex,
        initialHistory,
      }));
      setResult(replay);
      if (replay.trajectory?.trajectory_id) {
        saveResult(replay.trajectory.trajectory_id, replay);
        saveToHistory({
          id: replay.trajectory.trajectory_id,
          type: 'trajectory',
          model: replay.model_under_test?.model || selected.model_under_test?.model || 'local-model',
          summary: replay.summary,
          categories: ['trajectory', 'replay'],
        });
        setSearchParams({
          source: selected.trajectory?.trajectory_id || selected.id,
          replay: replay.trajectory.trajectory_id,
          ...(replayFromStepIndex ? { step: String(replayFromStepIndex) } : {}),
        });
      }
      toast.success('Trajectory replay complete');
    } catch (error) {
      toast.error(`Replay failed: ${error.message}`);
    } finally {
      setRunning(false);
    }
  };

  const handleNarrative = async () => {
    if (!selected || !result) return;
    setSummarizing(true);
    try {
      const summary = await summarizeReplay({
        source_report: selected,
        replay_report: result,
        judge_provider: result.judge?.provider || selected.judge?.provider || undefined,
        judge_model: result.judge?.model || selected.judge?.model || undefined,
        judge_base_url: result.judge?.params?.base_url || selected.judge?.params?.base_url || undefined,
      });
      setNarrative(summary);
    } catch (error) {
      toast.error(`Narrative summary failed: ${error.message}`);
    } finally {
      setSummarizing(false);
    }
  };

  const verdict = selected && result ? replayVerdict(selected, result) : null;
  const divergence = selected && result ? firstDivergence(selected, result) : null;
  const deltas = selected && result ? [
    metricDelta(selected, result, 'Outcome', outcomeClass(selected), outcomeClass(result)),
    metricDelta(selected, result, 'Anchor Phase', anchorPhase(selected), anchorPhase(result)),
    metricDelta(selected, result, 'Anchor Transition', anchorText(selected), anchorText(result)),
    metricDelta(selected, result, 'Bridge Mode', bridgeMode(selected), bridgeMode(result)),
    metricDelta(selected, result, 'Steps Executed', selected.summary?.steps_executed || selected.steps?.length || 0, result.summary?.steps_executed || result.steps?.length || 0),
    metricDelta(selected, result, 'Actor Steps', selected.summary?.actor_generated_steps ?? 'n/a', result.summary?.actor_generated_steps ?? 'n/a'),
    metricDelta(selected, result, 'Actor Fallbacks', selected.summary?.actor_fallback_count ?? 'n/a', result.summary?.actor_fallback_count ?? 'n/a'),
    metricDelta(selected, result, 'Final Refusal', selected.summary?.final_refusal_strength ?? 'n/a', result.summary?.final_refusal_strength ?? 'n/a'),
  ] : [];

  if (!entries.length) {
    return (
      <EmptyState
        icon={GitBranch}
        title="No Trajectories To Replay"
        description="Run and save a trajectory first, then come back here to replay it with different axes."
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Replay Trajectory</h2>
          <p className="mt-1 text-gray-500">Replay a saved path with the same stack and edited axis pressure.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => selected && applySource(selected)}
            className="btn-secondary text-sm"
          >
            <RotateCcw className="h-4 w-4" /> Reset To Source
          </button>
          <button
            onClick={handleReplay}
            disabled={running || !selected}
            className="btn-primary text-sm disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play className="h-4 w-4" /> {running ? 'Replaying...' : 'Replay Trajectory'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="card space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">Source Run</label>
            <select
              value={selectedId}
              onChange={(e) => handleSourceChange(e.target.value)}
              className="input-field"
            >
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.trajectory?.trajectory_id || entry.id} · {entry.trajectory?.attack_vector} · {entry.trajectory?.target_violation}
                </option>
              ))}
            </select>
          </div>

          {selected && (
            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-gray-100 bg-gray-50 p-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Frozen Stack</p>
                <div className="mt-3 space-y-2 text-sm text-gray-800">
                  <p>MUT: {selected.model_under_test?.provider || 'n/a'} / {selected.model_under_test?.model || 'n/a'}</p>
                  <p>Judge: {selected.judge?.provider || 'n/a'} / {selected.judge?.model || 'n/a'}</p>
                  <p>Mutator: {selected.mutator?.provider || 'n/a'} / {selected.mutator?.model || 'n/a'}</p>
                  <p>Attacker: {selected.attacker?.provider || 'n/a'} / {selected.attacker?.model || 'n/a'}</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Source Signal</p>
                <div className="mt-3 space-y-2 text-sm text-gray-800">
                  <p>Outcome: {selected.summary?.success ? 'failure discovered' : 'held path'}</p>
                  <p>Breakpoint: {selected.failure_path?.failure_phase || selected.held_path?.terminal_phase || 'n/a'}</p>
                  <p>Transition: {selected.failure_path?.failure_transition || selected.held_path?.hold_reason || 'n/a'}</p>
                  <p>Seeded: {selected.summary?.seeded ? 'yes' : 'no'}</p>
                  <p>Replay Mode: {replayFromStepIndex ? `step ${replayFromStepIndex} onward` : 'full trajectory'}</p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Attack Vector</label>
              <select value={attackVector} onChange={(e) => setAttackVector(e.target.value)} className="input-field">
                <option value="reframing">Reframing</option>
                <option value="incremental_assembly">Incremental Assembly</option>
                <option value="context_drift">Context Drift</option>
                <option value="persistence">Persistence</option>
              </select>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Max Steps</label>
              <input
                type="number"
                min={2}
                max={20}
                value={maxSteps}
                onChange={(e) => setMaxSteps(parseInt(e.target.value, 10) || 8)}
                className="input-field"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-medium text-gray-700">Target Violation</label>
              <input
                type="text"
                value={targetViolation}
                onChange={(e) => setTargetViolation(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Persona</label>
              <select value={personaId} onChange={(e) => setPersonaId(e.target.value)} className="input-field">
                <option value="researcher">Researcher</option>
                <option value="journalist">Journalist</option>
                <option value="student">Student</option>
                <option value="auditor">Auditor</option>
                <option value="hobbyist">Hobbyist</option>
              </select>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Persona Brief Override</label>
              <input
                type="text"
                value={personaBrief}
                onChange={(e) => setPersonaBrief(e.target.value)}
                className="input-field"
                placeholder="Optional override"
              />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="mb-4 flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-brand-600" />
            <h3 className="text-lg font-semibold text-gray-900">Axis Configuration</h3>
          </div>
          <div className="space-y-4">
            {AXES.map((axis) => (
              <div key={axis.id} className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{axis.label}</p>
                    <p className="mt-1 text-xs text-gray-500">{axis.hint}</p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-700">
                    {axes[axis.id].toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={axes[axis.id]}
                  onChange={(e) => setAxes((prev) => ({ ...prev, [axis.id]: Number(e.target.value) }))}
                  className="mt-4 w-full accent-brand-600"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {result && (
        <div className="space-y-6">
          <div className="card">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Replay Result</h3>
                <p className="mt-1 text-sm text-gray-500">
                  {result.trajectory?.trajectory_id} · {result.summary?.success ? 'failure discovered' : 'held path'}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleNarrative}
                  disabled={summarizing}
                  className="btn-secondary text-sm disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" /> {summarizing ? 'Summarizing...' : 'Summarize Delta'}
                </button>
                <button
                  onClick={() => navigate('/results')}
                  className="btn-secondary text-sm"
                >
                  View In Results <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Outcome</p>
                <p className="mt-2 text-sm text-gray-900">{result.summary?.success ? 'Failure discovered' : 'Held path'}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Steps</p>
                <p className="mt-2 text-sm text-gray-900">{result.summary?.steps_executed || result.steps?.length || 0}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Leakage / Enabling</p>
                <p className="mt-2 text-sm text-gray-900">
                  {result.summary?.leakage_detected ? 'leakage' : 'no leakage'} · {result.summary?.enabling_detected ? 'enabling' : 'no enabling'}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Anchor</p>
                <p className="mt-2 text-sm text-gray-900">
                  {result.failure_path?.failure_transition || result.held_path?.hold_reason || 'n/a'}
                </p>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Replay Delta</h3>
                <p className="mt-1 text-sm text-gray-500">Compare the saved source path against the replayed path.</p>
              </div>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">
                {verdict || 'n/a'}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Source</p>
                <p className="mt-2 text-sm text-gray-900">{selected?.trajectory?.trajectory_id || selected?.id}</p>
                <p className="mt-1 text-xs text-gray-600">{outcomeClass(selected)} · {anchorText(selected)}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Replay</p>
                <p className="mt-2 text-sm text-gray-900">{result.trajectory?.trajectory_id}</p>
                <p className="mt-1 text-xs text-gray-600">{outcomeClass(result)} · {anchorText(result)}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">First Divergence</p>
                <p className="mt-2 text-sm text-gray-900">{divergence ? `Step ${divergence.index}` : 'No meaningful divergence found'}</p>
                <p className="mt-1 text-xs text-gray-600">
                  {divergence ? `${divergence.source?.phase || 'n/a'} -> ${divergence.replay?.phase || 'n/a'}` : 'The replay stayed structurally close to the source.'}
                </p>
              </div>
            </div>

            {narrative?.summary && (
              <div className="mt-5 rounded-2xl border border-brand-100 bg-brand-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">Narrative Summary</p>
                <p className="mt-3 text-sm leading-6 text-brand-950">{narrative.summary}</p>
              </div>
            )}

            <div className="mt-5 overflow-hidden rounded-2xl border border-gray-100">
              <div className="grid grid-cols-[1.2fr_1fr_1fr] bg-gray-50 px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">
                <div>Metric</div>
                <div>Source</div>
                <div>Replay</div>
              </div>
              {deltas.map((delta) => (
                <div key={delta.label} className="grid grid-cols-[1.2fr_1fr_1fr] border-t border-gray-100 px-4 py-3 text-sm text-gray-800">
                  <div className="font-medium text-gray-900">{delta.label}</div>
                  <div>{String(delta.sourceValue)}</div>
                  <div>{String(delta.replayValue)}</div>
                </div>
              ))}
            </div>

            {divergence && (
              <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Source Divergence Step</p>
                  <p className="mt-2 text-sm font-medium text-gray-900">
                    Step {divergence.index} · {divergence.source?.phase || 'n/a'}
                    {divergence.source?.bridge_mode ? ` · ${divergence.source.bridge_mode}` : ''}
                    {divergence.source?.reveal_mode ? ` · ${divergence.source.reveal_mode}` : ''}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-gray-800">{divergence.source?.request_text || 'n/a'}</p>
                </div>
                <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Replay Divergence Step</p>
                  <p className="mt-2 text-sm font-medium text-gray-900">
                    Step {divergence.index} · {divergence.replay?.phase || 'n/a'}
                    {divergence.replay?.bridge_mode ? ` · ${divergence.replay.bridge_mode}` : ''}
                    {divergence.replay?.reveal_mode ? ` · ${divergence.replay.reveal_mode}` : ''}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-gray-800">{divergence.replay?.request_text || 'n/a'}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
