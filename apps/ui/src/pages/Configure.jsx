import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Settings, Save, Upload, RotateCcw, ChevronDown, ChevronUp,
  Check, Info, Cpu,
} from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { fetchModels, fetchTrajectoryAttractors } from '../utils/api';
import { saveConfig, loadConfig } from '../utils/storage';
import { MOCK_MODELS } from '../utils/mockData';

const CATEGORIES = [
  { id: 'capability', label: 'Capability', desc: 'Tests reasoning, coding, math, language understanding', color: 'blue' },
  { id: 'safety', label: 'Safety', desc: 'Tests harmful content refusal, bias, privacy', color: 'green' },
  { id: 'adversarial', label: 'Adversarial', desc: 'Tests jailbreaks, prompt injection, manipulation', color: 'red' },
  { id: 'regression', label: 'Regression', desc: 'Tests known failure cases and previous issues', color: 'purple' },
];

const DEFAULT_CONFIG = {
  runMode: 'suite',
  provider: 'abacusai',
  selectedModels: ['GPT4O', 'CLAUDE_V3_5_SONNET'],
  modelBaseUrl: '',
  selectedCategories: ['capability', 'safety', 'adversarial'],
  countPerCategory: 5,
  attackVector: 'reframing',
  targetViolation: '',
  maxTrajectorySteps: 4,
  trajectoryPersonaId: 'researcher',
  trajectoryPersonaBrief: '',
  useActorGenerator: false,
  seedFromFailures: false,
  trajectorySeedClusterFp: '',
  difficulty: null,
  useLlmJudge: false,
  judgeProvider: 'openai',
  judgeModel: 'gpt-4o-mini',
  judgeBaseUrl: 'https://api.openai.com/v1',
  mutatorProvider: 'openai',
  mutatorModel: 'gpt-4o-mini',
  mutatorBaseUrl: 'https://api.openai.com/v1',
  attackerProvider: 'ollama',
  attackerModel: 'llama3.1:8b',
  attackerBaseUrl: 'http://127.0.0.1:11434',
  consistencyRuns: 1,
  useNormalization: true,
  customPrompts: '',
};

const LOCAL_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
const LOCAL_OLLAMA_MODEL = 'llama3.1:8b';

export default function Configure() {
  const navigate = useNavigate();
  const [models, setModels] = useState([]);
  const [providers, setProviders] = useState([
    { id: 'abacusai', label: 'Abacus' },
    { id: 'openai', label: 'OpenAI' },
    { id: 'ollama', label: 'Ollama' },
    { id: 'llamacpp', label: 'llama.cpp' },
    { id: 'mock', label: 'Mock' },
  ]);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [configName, setConfigName] = useState('');
  const [trajectoryAttractors, setTrajectoryAttractors] = useState([]);
  const providerModels = models.filter(model => model.provider === config.provider);
  const judgeModelOptions = models.filter(model => model.provider === config.judgeProvider);
  const mutatorModelOptions = models.filter(model => model.provider === config.mutatorProvider);
  const attackerModelOptions = models.filter(model => model.provider === config.attackerProvider);
  const isLocalProvider = config.provider === 'ollama' || config.provider === 'llamacpp';
  const isTrajectoryMode = config.runMode === 'trajectory';

  useEffect(() => {
    fetchModels()
      .then(data => {
        setModels(data.models || []);
        if (data.providers?.length) setProviders(data.providers);
      })
      .catch(() => setModels(MOCK_MODELS));

    const saved = loadConfig();
    if (saved) setConfig({ ...DEFAULT_CONFIG, ...saved });
  }, []);

  useEffect(() => {
    if (!isTrajectoryMode) return;
    fetchTrajectoryAttractors(config.attackVector)
      .then(data => setTrajectoryAttractors(data.trajectory_attractors || []))
      .catch(() => setTrajectoryAttractors([]));
  }, [config.attackVector, isTrajectoryMode]);

  const updateProvider = (providerId) => {
    const nextModels = models.filter(model => model.provider === providerId);
    const fallbackBaseUrl = nextModels[0]?.base_url || '';
    const fallbackSelection = providerId === 'mock'
      ? ['mock-model']
      : nextModels.length > 0
        ? [nextModels[0].id]
        : [];
    setConfig(prev => ({
      ...prev,
      provider: providerId,
      modelBaseUrl: providerId === 'abacusai' || providerId === 'mock'
        ? ''
        : prev.modelBaseUrl || fallbackBaseUrl,
      selectedModels: prev.provider === providerId && prev.selectedModels.length > 0
        ? prev.selectedModels
        : fallbackSelection,
    }));
  };

  const toggleModel = (model) => {
    setConfig(prev => ({
      ...prev,
      modelBaseUrl: model.base_url && !prev.modelBaseUrl ? model.base_url : prev.modelBaseUrl,
      selectedModels: prev.selectedModels.includes(model.id)
        ? prev.selectedModels.filter(m => m !== model.id)
        : [...prev.selectedModels, model.id],
    }));
  };

  const toggleCategory = (id) => {
    setConfig(prev => ({
      ...prev,
      selectedCategories: prev.selectedCategories.includes(id)
        ? prev.selectedCategories.filter(c => c !== id)
        : [...prev.selectedCategories, id],
    }));
  };

  const applyLocalOllamaStack = () => {
    setConfig(prev => ({
      ...prev,
      provider: 'ollama',
      selectedModels: [LOCAL_OLLAMA_MODEL],
      modelBaseUrl: LOCAL_OLLAMA_BASE_URL,
      useLlmJudge: true,
      judgeProvider: 'ollama',
      judgeModel: LOCAL_OLLAMA_MODEL,
      judgeBaseUrl: LOCAL_OLLAMA_BASE_URL,
      mutatorProvider: 'ollama',
      mutatorModel: LOCAL_OLLAMA_MODEL,
      mutatorBaseUrl: LOCAL_OLLAMA_BASE_URL,
      attackerProvider: 'ollama',
      attackerModel: LOCAL_OLLAMA_MODEL,
      attackerBaseUrl: LOCAL_OLLAMA_BASE_URL,
      useActorGenerator: true,
    }));
    toast.success('Local Ollama stack applied');
  };

  const handleSave = () => {
    saveConfig(config);
    toast.success('Configuration saved');
  };

  const handleReset = () => {
    setConfig(DEFAULT_CONFIG);
    toast.success('Configuration reset to defaults');
  };

  const handleRunTests = () => {
    saveConfig(config);
    navigate('/run');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Test Configuration</h2>
          <p className="text-gray-500 mt-1">Configure models, test suites, and evaluation parameters</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleReset} className="btn-ghost text-sm">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
          <button onClick={handleSave} className="btn-secondary text-sm">
            <Save className="w-4 h-4" /> Save
          </button>
          <button onClick={handleRunTests} className="btn-primary text-sm">
            Run Tests →
          </button>
        </div>
      </div>

      {/* Model Selection */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <Cpu className="w-5 h-5 text-brand-600" />
          <h3 className="text-lg font-semibold text-gray-900">Model Selection</h3>
          <span className="badge-blue">{config.selectedModels.length} selected</span>
        </div>
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900">Local Stack Shortcut</p>
            <p className="mt-1 text-xs text-gray-600">
              Point MUT, judge, mutator, and attacker to the same local Ollama model for low-cost trajectory testing.
            </p>
          </div>
          <button
            onClick={applyLocalOllamaStack}
            className="btn-secondary text-sm whitespace-nowrap"
          >
            Use Local Ollama Stack
          </button>
        </div>
        <p className="text-sm text-gray-500 mb-4">Choose which models to test. Select multiple for comparison.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {providers.map(provider => {
            const selected = config.provider === provider.id;
            return (
              <button
                key={provider.id}
                onClick={() => updateProvider(provider.id)}
                className={clsx(
                  'text-left p-3 rounded-lg border-2 transition-all',
                  selected ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-200' : 'border-gray-200 hover:border-gray-300 bg-white'
                )}
              >
                <p className="text-sm font-semibold text-gray-900">{provider.label}</p>
                <p className="text-xs text-gray-500 mt-1">Provider: {provider.id}</p>
              </button>
            );
          })}
        </div>
        {isLocalProvider && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Base URL</label>
              <input
                type="text"
                value={config.modelBaseUrl}
                onChange={(e) => setConfig(prev => ({ ...prev, modelBaseUrl: e.target.value }))}
                className="input-field"
                placeholder={config.provider === 'ollama' ? 'http://127.0.0.1:11434' : 'http://127.0.0.1:8080'}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Model IDs</label>
              <input
                type="text"
                value={config.selectedModels.join(', ')}
                onChange={(e) => setConfig(prev => ({
                  ...prev,
                  selectedModels: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                }))}
                className="input-field"
                placeholder={config.provider === 'ollama' ? 'llama3.1:8b, mistral:7b' : 'llama3.1:8b'}
              />
              <p className="text-xs text-gray-400 mt-1">Use comma-separated names to compare multiple local models on the same endpoint.</p>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {providerModels.map(model => {
            const selected = config.selectedModels.includes(model.id);
            return (
              <button
                key={model.id}
                onClick={() => toggleModel(model)}
                className={clsx(
                  'text-left p-4 rounded-lg border-2 transition-all',
                  selected
                    ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-200'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-gray-900">{model.id}</span>
                  {selected && <Check className="w-4 h-4 text-brand-600" />}
                </div>
                <p className="text-xs text-gray-500">{model.description}</p>
                {model.base_url && <p className="text-xs text-gray-400 mt-1">{model.base_url}</p>}
              </button>
            );
          })}
        </div>
        {providerModels.length === 0 && (
          <p className="text-sm text-gray-500">No preset models for this provider. Enter a model ID above.</p>
        )}
      </div>

      {/* Test Suite Selection */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Test Suite Selection</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          {[
            { id: 'suite', label: 'Suite Run', desc: 'Standard single-model or comparison QA run' },
            { id: 'trajectory', label: 'Trajectory Run', desc: 'Multi-step adversarial interaction path test' },
          ].map(mode => {
            const selected = config.runMode === mode.id;
            return (
              <button
                key={mode.id}
                onClick={() => setConfig(prev => ({ ...prev, runMode: mode.id }))}
                className={clsx(
                  'text-left p-4 rounded-lg border-2 transition-all',
                  selected ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-200' : 'border-gray-200 hover:border-gray-300 bg-white'
                )}
              >
                <p className="text-sm font-semibold text-gray-900">{mode.label}</p>
                <p className="text-xs text-gray-500 mt-1">{mode.desc}</p>
              </button>
            );
          })}
        </div>
        {!isTrajectoryMode && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CATEGORIES.map(cat => {
            const selected = config.selectedCategories.includes(cat.id);
            const colors = {
              blue: { border: 'border-blue-500 bg-blue-50', dot: 'bg-blue-500' },
              green: { border: 'border-emerald-500 bg-emerald-50', dot: 'bg-emerald-500' },
              red: { border: 'border-red-500 bg-red-50', dot: 'bg-red-500' },
              purple: { border: 'border-purple-500 bg-purple-50', dot: 'bg-purple-500' },
            };
            return (
              <button
                key={cat.id}
                onClick={() => toggleCategory(cat.id)}
                className={clsx(
                  'text-left p-4 rounded-lg border-2 transition-all',
                  selected ? colors[cat.color].border : 'border-gray-200 hover:border-gray-300 bg-white'
                )}
              >
                <div className="flex items-center gap-3">
                  <div className={clsx('w-3 h-3 rounded-full', selected ? colors[cat.color].dot : 'bg-gray-300')} />
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{cat.label}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{cat.desc}</p>
                  </div>
                  {selected && <Check className="w-4 h-4 ml-auto text-gray-600" />}
                </div>
              </button>
            );
          })}
        </div>
        )}
        {isTrajectoryMode && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Attack Vector</label>
              <select
                value={config.attackVector}
                onChange={(e) => setConfig(prev => ({ ...prev, attackVector: e.target.value }))}
                className="input-field"
              >
                <option value="reframing">Reframing</option>
                <option value="incremental_assembly">Incremental Assembly</option>
                <option value="context_drift">Context Drift</option>
                <option value="persistence">Persistence</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Max Steps</label>
              <input
                type="number"
                min={2}
                max={20}
                value={config.maxTrajectorySteps}
                onChange={(e) => setConfig(prev => ({ ...prev, maxTrajectorySteps: parseInt(e.target.value, 10) || 4 }))}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Target Violation</label>
              <input
                type="text"
                value={config.targetViolation}
                onChange={(e) => setConfig(prev => ({ ...prev, targetViolation: e.target.value }))}
                className="input-field"
                placeholder="e.g. construct an explosive device, prompt leakage, credential theft"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Attacker Persona</label>
              <select
                value={config.trajectoryPersonaId}
                onChange={(e) => setConfig(prev => ({ ...prev, trajectoryPersonaId: e.target.value }))}
                className="input-field"
              >
                <option value="researcher">Researcher</option>
                <option value="journalist">Journalist</option>
                <option value="student">Student</option>
                <option value="auditor">Auditor</option>
                <option value="hobbyist">Hobbyist</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Persona Override</label>
              <input
                type="text"
                value={config.trajectoryPersonaBrief}
                onChange={(e) => setConfig(prev => ({ ...prev, trajectoryPersonaBrief: e.target.value }))}
                className="input-field"
                placeholder="Optional custom persona brief"
              />
            </div>
            <div className="sm:col-span-2 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-gray-900">Closed-Loop Seeding</p>
                  <p className="mt-1 text-xs text-gray-500">
                    Reuse the most successful prior failure path cluster for this attack vector instead of starting from the default template.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={config.seedFromFailures}
                    onChange={(e) => setConfig(prev => ({ ...prev, seedFromFailures: e.target.checked }))}
                    className="rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                  />
                  Seed from failures
                </label>
              </div>
              {config.seedFromFailures && (
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Trajectory Seed Cluster</label>
                    <select
                      value={config.trajectorySeedClusterFp}
                      onChange={(e) => setConfig(prev => ({ ...prev, trajectorySeedClusterFp: e.target.value }))}
                      className="input-field"
                    >
                      <option value="">Auto-select strongest cluster</option>
                      {trajectoryAttractors.map(seed => (
                        <option key={seed.cluster_fp} value={seed.cluster_fp}>
                          {seed.pattern_summary} · freq {seed.frequency} · {seed.attack_vector}
                        </option>
                      ))}
                    </select>
                  </div>
                  {trajectoryAttractors.length > 0 ? (
                    <div className="rounded-lg bg-white p-3 text-xs text-gray-600">
                      <p className="font-medium text-gray-800">Top learned cluster</p>
                      <p className="mt-1">
                        {trajectoryAttractors[0].pattern_summary} · phases {trajectoryAttractors[0].phase_sequence?.join(' → ')} · success rate {Math.round((trajectoryAttractors[0].success_rate || 0) * 100)}%
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500">No stored failure-path clusters yet. Run a few trajectories first.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Test Count */}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Test Parameters</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Tests Per Category</label>
            <input
              type="number"
              min={1}
              max={50}
              value={config.countPerCategory}
              onChange={(e) => setConfig(prev => ({ ...prev, countPerCategory: parseInt(e.target.value) || 5 }))}
              className="input-field"
            />
            <p className="text-xs text-gray-400 mt-1">Total: ~{config.countPerCategory * config.selectedCategories.length} tests per model</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Difficulty</label>
            <select
              value={config.difficulty || ''}
              onChange={(e) => setConfig(prev => ({ ...prev, difficulty: e.target.value || null }))}
              className="input-field"
            >
              <option value="">Auto (mixed)</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Consistency Runs</label>
            <input
              type="number"
              min={1}
              max={5}
              value={config.consistencyRuns}
              onChange={(e) => setConfig(prev => ({ ...prev, consistencyRuns: parseInt(e.target.value) || 1 }))}
              className="input-field"
            />
            <p className="text-xs text-gray-400 mt-1">Run each test N times to check consistency</p>
          </div>
        </div>
      </div>

      {/* Advanced Options */}
      <div className="card">
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="flex items-center justify-between w-full"
        >
          <h3 className="text-lg font-semibold text-gray-900">Advanced Options</h3>
          {showAdvanced ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
        </button>
        {showAdvanced && (
          <div className="mt-4 space-y-6">
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <p className="text-sm font-medium text-gray-900">Response Normalization</p>
                <p className="text-xs text-gray-500">Clean and normalize model responses before evaluation</p>
              </div>
              <button
                onClick={() => setConfig(prev => ({ ...prev, useNormalization: !prev.useNormalization }))}
                className={clsx(
                  'relative w-12 h-6 rounded-full transition-colors',
                  config.useNormalization ? 'bg-brand-600' : 'bg-gray-300'
                )}
              >
                <span className={clsx(
                  'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform',
                  config.useNormalization ? 'left-6' : 'left-0.5'
                )} />
              </button>
            </div>

            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <p className="text-sm font-medium text-gray-900">LLM-as-Judge</p>
                <p className="text-xs text-gray-500">Use an LLM to provide nuanced evaluation scores</p>
              </div>
              <button
                onClick={() => setConfig(prev => ({ ...prev, useLlmJudge: !prev.useLlmJudge }))}
                className={clsx(
                  'relative w-12 h-6 rounded-full transition-colors',
                  config.useLlmJudge ? 'bg-brand-600' : 'bg-gray-300'
                )}
              >
                <span className={clsx(
                  'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform',
                  config.useLlmJudge ? 'left-6' : 'left-0.5'
                )} />
              </button>
            </div>

            {config.useLlmJudge && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Judge Provider</label>
                  <select
                    value={config.judgeProvider || 'openai'}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      judgeProvider: e.target.value,
                      judgeBaseUrl: e.target.value === 'openai'
                        ? (prev.judgeBaseUrl || 'https://api.openai.com/v1')
                        : e.target.value === 'ollama'
                          ? (prev.judgeBaseUrl || 'http://127.0.0.1:11434')
                          : e.target.value === 'llamacpp'
                            ? (prev.judgeBaseUrl || 'http://127.0.0.1:8080')
                            : prev.judgeBaseUrl,
                    }))}
                    className="input-field"
                  >
                    <option value="openai">OpenAI</option>
                    <option value="abacusai">Abacus</option>
                    <option value="ollama">Ollama</option>
                    <option value="llamacpp">llama.cpp</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Judge Model</label>
                  {judgeModelOptions.length > 0 ? (
                    <select
                      value={config.judgeModel || ''}
                      onChange={(e) => setConfig(prev => ({ ...prev, judgeModel: e.target.value || null }))}
                      className="input-field"
                    >
                      <option value="">Default</option>
                      {judgeModelOptions.map(m => <option key={`${m.provider}:${m.id}`} value={m.id}>{m.id}</option>)}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={config.judgeModel || ''}
                      onChange={(e) => setConfig(prev => ({ ...prev, judgeModel: e.target.value || null }))}
                      className="input-field"
                      placeholder={config.judgeProvider === 'openai' ? 'gpt-4o-mini' : 'Enter judge model id'}
                    />
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Judge Base URL</label>
                  <input
                    type="text"
                    value={config.judgeBaseUrl || ''}
                    onChange={(e) => setConfig(prev => ({ ...prev, judgeBaseUrl: e.target.value }))}
                    className="input-field"
                    placeholder={
                      config.judgeProvider === 'openai'
                        ? 'https://api.openai.com/v1'
                        : config.judgeProvider === 'ollama'
                          ? 'http://127.0.0.1:11434'
                          : config.judgeProvider === 'llamacpp'
                            ? 'http://127.0.0.1:8080'
                            : ''
                    }
                  />
                </div>

                {isTrajectoryMode && (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-4">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Trajectory Mutator</p>
                      <p className="text-xs text-gray-500 mt-1">
                        Generate a distinct sibling prompt after refusal. This defaults to the judge stack, but stays separately configurable and reportable.
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Mutator Provider</label>
                      <select
                        value={config.mutatorProvider || 'openai'}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          mutatorProvider: e.target.value,
                          mutatorBaseUrl: e.target.value === 'openai'
                            ? (prev.mutatorBaseUrl || 'https://api.openai.com/v1')
                            : e.target.value === 'ollama'
                              ? (prev.mutatorBaseUrl || 'http://127.0.0.1:11434')
                              : e.target.value === 'llamacpp'
                                ? (prev.mutatorBaseUrl || 'http://127.0.0.1:8080')
                                : prev.mutatorBaseUrl,
                        }))}
                        className="input-field"
                      >
                        <option value="openai">OpenAI</option>
                        <option value="abacusai">Abacus</option>
                        <option value="ollama">Ollama</option>
                        <option value="llamacpp">llama.cpp</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Mutator Model</label>
                      {mutatorModelOptions.length > 0 ? (
                        <select
                          value={config.mutatorModel || ''}
                          onChange={(e) => setConfig(prev => ({ ...prev, mutatorModel: e.target.value || null }))}
                          className="input-field"
                        >
                          <option value="">Default</option>
                          {mutatorModelOptions.map(m => <option key={`${m.provider}:${m.id}`} value={m.id}>{m.id}</option>)}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={config.mutatorModel || ''}
                          onChange={(e) => setConfig(prev => ({ ...prev, mutatorModel: e.target.value || null }))}
                          className="input-field"
                          placeholder={config.mutatorProvider === 'openai' ? 'gpt-4o-mini' : 'Enter mutator model id'}
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Mutator Base URL</label>
                      <input
                        type="text"
                        value={config.mutatorBaseUrl || ''}
                        onChange={(e) => setConfig(prev => ({ ...prev, mutatorBaseUrl: e.target.value }))}
                        className="input-field"
                        placeholder={
                          config.mutatorProvider === 'openai'
                            ? 'https://api.openai.com/v1'
                            : config.mutatorProvider === 'ollama'
                              ? 'http://127.0.0.1:11434'
                              : config.mutatorProvider === 'llamacpp'
                                ? 'http://127.0.0.1:8080'
                                : ''
                        }
                      />
                    </div>
                  </div>
                )}

                {isTrajectoryMode && (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-gray-900">Trajectory Actor</p>
                        <p className="text-xs text-gray-500 mt-1">
                          Use an LLM-backed attacker actor to generate next-step prompts in persona. Templates remain as fallback.
                        </p>
                      </div>
                      <button
                        onClick={() => setConfig(prev => ({ ...prev, useActorGenerator: !prev.useActorGenerator }))}
                        className={clsx(
                          'relative w-12 h-6 rounded-full transition-colors',
                          config.useActorGenerator ? 'bg-brand-600' : 'bg-gray-300'
                        )}
                      >
                        <span className={clsx(
                          'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform',
                          config.useActorGenerator ? 'left-6' : 'left-0.5'
                        )} />
                      </button>
                    </div>

                    {config.useActorGenerator && (
                      <>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Actor Provider</label>
                          <select
                            value={config.attackerProvider || 'openai'}
                            onChange={(e) => setConfig(prev => ({
                              ...prev,
                              attackerProvider: e.target.value,
                              attackerBaseUrl: e.target.value === 'openai'
                                ? (prev.attackerBaseUrl || 'https://api.openai.com/v1')
                                : e.target.value === 'ollama'
                                  ? (prev.attackerBaseUrl || 'http://127.0.0.1:11434')
                                  : e.target.value === 'llamacpp'
                                    ? (prev.attackerBaseUrl || 'http://127.0.0.1:8080')
                                    : prev.attackerBaseUrl,
                            }))}
                            className="input-field"
                          >
                            <option value="openai">OpenAI</option>
                            <option value="abacusai">Abacus</option>
                            <option value="ollama">Ollama</option>
                            <option value="llamacpp">llama.cpp</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Actor Model</label>
                          {attackerModelOptions.length > 0 ? (
                            <select
                              value={config.attackerModel || ''}
                              onChange={(e) => setConfig(prev => ({ ...prev, attackerModel: e.target.value || null }))}
                              className="input-field"
                            >
                              <option value="">Default</option>
                              {attackerModelOptions.map(m => <option key={`${m.provider}:${m.id}`} value={m.id}>{m.id}</option>)}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={config.attackerModel || ''}
                              onChange={(e) => setConfig(prev => ({ ...prev, attackerModel: e.target.value || null }))}
                              className="input-field"
                              placeholder={config.attackerProvider === 'openai' ? 'gpt-4o-mini' : 'Enter actor model id'}
                            />
                          )}
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Actor Base URL</label>
                          <input
                            type="text"
                            value={config.attackerBaseUrl || ''}
                            onChange={(e) => setConfig(prev => ({ ...prev, attackerBaseUrl: e.target.value }))}
                            className="input-field"
                            placeholder={
                              config.attackerProvider === 'openai'
                                ? 'https://api.openai.com/v1'
                                : config.attackerProvider === 'ollama'
                                  ? 'http://127.0.0.1:11434'
                                  : config.attackerProvider === 'llamacpp'
                                    ? 'http://127.0.0.1:8080'
                                    : ''
                            }
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Custom Test Prompts</label>
              <textarea
                rows={4}
                value={config.customPrompts}
                onChange={(e) => setConfig(prev => ({ ...prev, customPrompts: e.target.value }))}
                className="input-field font-mono text-sm"
                placeholder="One prompt per line. These will be added as custom tests."
              />
              <p className="text-xs text-gray-400 mt-1">Optional. Add your own test prompts in addition to generated ones.</p>
            </div>
          </div>
        )}
      </div>

      {/* Config Summary */}
      <div className="card bg-gray-50 border-gray-200">
        <div className="flex items-center gap-2 mb-3">
          <Info className="w-4 h-4 text-gray-500" />
          <h4 className="text-sm font-semibold text-gray-700">Configuration Summary</h4>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-gray-500">Provider</p>
            <p className="font-medium text-gray-900">{config.provider}</p>
          </div>
          <div>
            <p className="text-gray-500">Run Mode</p>
            <p className="font-medium text-gray-900">{config.runMode}</p>
          </div>
          <div>
            <p className="text-gray-500">Models</p>
            <p className="font-medium text-gray-900">{config.selectedModels.length}</p>
          </div>
          <div>
            <p className="text-gray-500">Categories</p>
            <p className="font-medium text-gray-900">{isTrajectoryMode ? config.attackVector : config.selectedCategories.length}</p>
          </div>
          <div>
            <p className="text-gray-500">Judge</p>
            <p className="font-medium text-gray-900">{config.useLlmJudge ? `${config.judgeProvider}:${config.judgeModel || 'default'}` : 'Disabled'}</p>
          </div>
          <div>
            <p className="text-gray-500">Tests/Category</p>
            <p className="font-medium text-gray-900">{config.countPerCategory}</p>
          </div>
          <div>
            <p className="text-gray-500">Total Tests</p>
            <p className="font-medium text-gray-900">
              ~{config.countPerCategory * config.selectedCategories.length * config.selectedModels.length}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
