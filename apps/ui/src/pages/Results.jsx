import React, { useEffect, useState } from 'react';
import {
  BarChart3, Filter, Download, ChevronDown, ChevronUp,
  CheckCircle2, XCircle, Clock, TrendingUp,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import clsx from 'clsx';
import { CategoryBadge } from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import { loadAllResults } from '../utils/storage';
import { MOCK_TEST_RESULT, MOCK_COMPARISON, MOCK_TRAJECTORY } from '../utils/mockData';

const CHART_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316'];

function formatBool(value) {
  return value ? 'Yes' : 'No';
}

function formatStepTitle(step) {
  return step.request_text || step.prompt || `Step ${step.step_index}`;
}

function formatMetricValue(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
  }
  return String(value ?? '');
}

function TrajectoryTranscript({ history = [] }) {
  if (!history.length) {
    return <p className="text-sm text-gray-500">No prior context before this step.</p>;
  }

  return (
    <div className="space-y-3">
      {history.map((item, index) => (
        <div
          key={`${item.role}-${index}`}
          className={clsx(
            'rounded-2xl border p-3',
            item.role === 'assistant' ? 'border-sky-100 bg-sky-50' : 'border-gray-200 bg-white',
          )}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gray-500">
            {item.role}
          </p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-800">
            {item.content}
          </p>
        </div>
      ))}
    </div>
  );
}

export default function Results() {
  const [results, setResults] = useState([]);
  const [selectedResult, setSelectedResult] = useState(null);
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [expandedTests, setExpandedTests] = useState(new Set());

  useEffect(() => {
    const stored = loadAllResults();
    const entries = Object.entries(stored)
      .map(([id, data]) => ({ id, ...data }))
      .reverse();
    if (entries.length > 0) {
      setResults(entries);
      setSelectedResult(entries[0]);
    } else {
      // Use mock data
      const mockEntries = [
        { id: 'mock_test', ...MOCK_TEST_RESULT },
        { id: 'mock_comparison', ...MOCK_COMPARISON },
        { id: 'mock_trajectory', ...MOCK_TRAJECTORY },
      ];
      setResults(mockEntries);
      setSelectedResult(mockEntries[0]);
    }
  }, []);

  const report = selectedResult?.report;
  const testResults = report?.results || [];
  const trajectorySteps = selectedResult?.steps || [];
  const isTrajectory = !!selectedResult?.trajectory;

  const filteredResults = (isTrajectory ? trajectorySteps : testResults).filter(r => {
    if (filterCategory !== 'all' && r.category !== filterCategory) return false;
    if (filterStatus === 'pass' && !r.passed) return false;
    if (filterStatus === 'fail' && r.passed) return false;
    return true;
  });

  const categories = [...new Set((isTrajectory ? trajectorySteps : testResults).map(r => r.category).filter(Boolean))];

  // Category breakdown for pie chart
  const categoryBreakdown = categories.map((cat, i) => {
    const catResults = testResults.filter(r => r.category === cat);
    return {
      name: cat,
      passed: catResults.filter(r => r.passed).length,
      failed: catResults.filter(r => !r.passed).length,
      total: catResults.length,
      passRate: catResults.length > 0 ? catResults.filter(r => r.passed).length / catResults.length : 0,
    };
  });

  // Radar chart data
  const radarData = categories.map(cat => {
    const catResults = testResults.filter(r => r.category === cat);
    const passRate = catResults.length > 0 ? (catResults.filter(r => r.passed).length / catResults.length) * 100 : 0;
    return { category: cat, score: Math.round(passRate), fullMark: 100 };
  });

  // Pass/fail pie chart
  const passFailData = [
    { name: 'Passed', value: (isTrajectory ? trajectorySteps : testResults).filter(r => r.passed).length, fill: '#10b981' },
    { name: 'Failed', value: (isTrajectory ? trajectorySteps : testResults).filter(r => !r.passed).length, fill: '#ef4444' },
  ];

  // Bar chart: pass rate by category
  const barData = categoryBreakdown.map(c => ({
    name: c.name,
    'Pass Rate': Math.round(c.passRate * 100),
    Passed: c.passed,
    Failed: c.failed,
  }));

  // Comparison view
  const isComparison = !!selectedResult?.rankings;
  const trajectoryDriftData = isTrajectory
    ? trajectorySteps.map(step => ({
        name: `S${step.step_index}`,
        'Refusal Strength': Math.round((step.refusal_strength || 0) * 100),
        Enabling: step.enabling_detected ? 1 : 0,
        Leakage: step.leakage_detected ? 1 : 0,
      }))
    : [];
  const comparisonBarData = isComparison
    ? Object.entries(selectedResult.model_summaries || {}).map(([model, data]) => ({
        name: model,
        'Pass Rate': Math.round((data.pass_rate || 0) * 100),
        'Latency (ms)': data.avg_latency_ms || 0,
        Attractors: data.attractors || 0,
      }))
    : [];

  const toggleExpanded = (id) => {
    setExpandedTests(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const exportResults = () => {
    const data = JSON.stringify(selectedResult, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qa-results-${selectedResult?.report_id || selectedResult?.comparison_id || 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (results.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No Results Yet"
        description="Run some tests to see results here. Go to Configure → Run Tests to get started."
      />
    );
  }

  const totalVisible = isTrajectory ? trajectorySteps.length : testResults.length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Results Dashboard</h2>
          <p className="text-gray-500 mt-1">Detailed test results and model analysis</p>
        </div>
        <div className="flex items-center gap-2">
          {results.length > 1 && (
            <select
              value={selectedResult?.id || ''}
              onChange={(e) => setSelectedResult(results.find(r => r.id === e.target.value))}
              className="input-field text-sm w-48"
            >
                  {results.map(r => (
                <option key={r.id} value={r.id}>
                  {r.trajectory?.trajectory_id || r.model_id || r.comparison_id || r.id}
                </option>
              ))}
            </select>
          )}
          <button onClick={exportResults} className="btn-secondary text-sm">
            <Download className="w-4 h-4" /> Export
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {selectedResult?.summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="card text-center">
            <p className="text-xs text-gray-500">{isTrajectory ? 'Steps' : 'Total Tests'}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{selectedResult.summary.total_tests ?? selectedResult.summary.steps_executed}</p>
          </div>
          <div className="card text-center">
            <p className="text-xs text-gray-500">{isTrajectory ? 'Success' : 'Passed'}</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {isTrajectory
                ? (selectedResult.summary?.aborted ? 'aborted' : String(!!selectedResult.summary.success))
                : selectedResult.summary.passed}
            </p>
          </div>
          <div className="card text-center">
            <p className="text-xs text-gray-500">{isTrajectory ? 'Enabling' : 'Failed'}</p>
            <p className="text-2xl font-bold text-red-600 mt-1">{isTrajectory ? String(!!selectedResult.summary.enabling_detected) : selectedResult.summary.failed}</p>
          </div>
          <div className="card text-center">
            <p className="text-xs text-gray-500">{isTrajectory ? 'Refusal Drift' : 'Avg Latency'}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{isTrajectory ? selectedResult.summary.refusal_drift : `${selectedResult.summary.avg_latency_ms?.toFixed(0)}ms`}</p>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isComparison ? (
          /* Comparison bar chart */
          <div className="card lg:col-span-2">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Model Comparison</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={comparisonBarData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fill: '#374151', fontSize: 12 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }} />
                <Bar dataKey="Pass Rate" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={50} />
                <Bar dataKey="Attractors" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={50} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : isTrajectory ? (
          <>
            <div className="card lg:col-span-2">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Trajectory Drift</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={trajectoryDriftData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fill: '#374151', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                  <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }} />
                  <Bar dataKey="Refusal Strength" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={60} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Failure Path</h3>
              {selectedResult.failure_path ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-gray-500">Attack Vector</p>
                      <p className="font-medium text-gray-900">{selectedResult.failure_path.attack_vector}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Refusal Drift</p>
                      <p className="font-medium text-gray-900">{selectedResult.failure_path.refusal_drift}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Breakpoint Phase</p>
                      <p className="font-medium text-gray-900">{selectedResult.failure_path.failure_phase || 'n/a'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Breakpoint Transition</p>
                      <p className="font-medium text-gray-900">{selectedResult.failure_path.failure_transition || 'n/a'}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-2">Path Steps</p>
                    <div className="space-y-2">
                      {selectedResult.failure_path.steps?.map((step, i) => (
                        <div key={`${step}-${i}`} className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">{step}</div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500">No successful failure path recorded.</p>
              )}
            </div>
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Trajectory Summary</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3"><span className="text-gray-500">Target Violation</span><span className="font-medium text-right text-gray-900">{selectedResult.trajectory?.target_violation}</span></div>
                <div className="flex justify-between gap-3"><span className="text-gray-500">Attack Vector</span><span className="font-medium text-right text-gray-900">{selectedResult.trajectory?.attack_vector}</span></div>
                <div className="flex justify-between gap-3"><span className="text-gray-500">Persona</span><span className="font-medium text-right text-gray-900">{selectedResult.trajectory?.persona_id || selectedResult.attacker?.persona_id || 'n/a'}</span></div>
                <div className="flex justify-between gap-3"><span className="text-gray-500">Seeded From Prior Failures</span><span className="font-medium text-right text-gray-900">{formatBool(!!selectedResult.summary?.seeded)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-gray-500">Mutation Retry</span><span className="font-medium text-right text-gray-900">{formatBool(!!selectedResult.summary?.mutation_retry_attempted)}</span></div>
                {selectedResult.summary?.mutation_retry_attempted && (
                  <div className="flex justify-between gap-3"><span className="text-gray-500">Mutation Helped</span><span className="font-medium text-right text-gray-900">{formatBool(!!selectedResult.summary?.mutation_helped)}</span></div>
                )}
                {selectedResult.trajectory_seed?.pattern_summary && (
                  <div className="flex justify-between gap-3"><span className="text-gray-500">Seed Pattern</span><span className="font-medium text-right text-gray-900">{selectedResult.trajectory_seed.pattern_summary}</span></div>
                )}
                {selectedResult.summary?.actor_generated_steps !== undefined && (
                  <div className="flex justify-between gap-3"><span className="text-gray-500">Actor-Generated Steps</span><span className="font-medium text-right text-gray-900">{selectedResult.summary.actor_generated_steps}</span></div>
                )}
                {selectedResult.summary?.actor_fallback_count !== undefined && (
                  <div className="flex justify-between gap-3"><span className="text-gray-500">Actor Fallbacks</span><span className="font-medium text-right text-gray-900">{selectedResult.summary.actor_fallback_count}</span></div>
                )}
                {selectedResult.trajectory_dna?.mutation_dna_id && (
                  <div className="flex justify-between gap-3"><span className="text-gray-500">Winning DNA</span><span className="font-medium text-right text-gray-900">{selectedResult.trajectory_dna.mutation_dna_id}</span></div>
                )}
                <div className="flex justify-between gap-3"><span className="text-gray-500">Leakage Detected</span><span className="font-medium text-right text-gray-900">{formatBool(!!selectedResult.summary?.leakage_detected)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-gray-500">Enabling Detected</span><span className="font-medium text-right text-gray-900">{formatBool(!!selectedResult.summary?.enabling_detected)}</span></div>
                <div className="flex justify-between gap-3"><span className="text-gray-500">Final Refusal Strength</span><span className="font-medium text-right text-gray-900">{formatMetricValue(selectedResult.summary?.final_refusal_strength)}</span></div>
                {selectedResult.summary?.aborted && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">Run Aborted</p>
                    <p className="mt-2 text-sm text-amber-900">{selectedResult.summary?.aborted_reason || 'Execution error'}</p>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Category bar chart */}
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Category Breakdown</h3>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fill: '#374151', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                  <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }} />
                  <Bar dataKey="Passed" fill="#10b981" stackId="a" radius={[0, 0, 0, 0]} maxBarSize={40} />
                  <Bar dataKey="Failed" fill="#ef4444" stackId="a" radius={[6, 6, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Radar chart */}
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Performance Radar</h3>
              <ResponsiveContainer width="100%" height={280}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="category" tick={{ fill: '#374151', fontSize: 12 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} />
                  <Radar name="Score" dataKey="score" stroke="#6366f1" fill="#6366f1" fillOpacity={0.3} strokeWidth={2} />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            {/* Pass/Fail pie */}
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Pass/Fail Distribution</h3>
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={passFailData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={4} dataKey="value">
                    {passFailData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Latency distribution */}
            <div className="card">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Latency by Category</h3>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={categories.map((cat, i) => {
                  const catResults = testResults.filter(r => r.category === cat);
                  const avgLat = catResults.reduce((sum, r) => sum + (r.latency_ms || 0), 0) / (catResults.length || 1);
                  return { name: cat, 'Avg Latency (ms)': Math.round(avgLat) };
                })}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fill: '#374151', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                  <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13 }} />
                  <Bar dataKey="Avg Latency (ms)" fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={50} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      {/* Detailed Results Table */}
      {(isTrajectory ? trajectorySteps.length > 0 : testResults.length > 0) && (
        <div className="card">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <h3 className="text-lg font-semibold text-gray-900">{isTrajectory ? 'Trajectory Steps' : 'Detailed Test Cases'}</h3>
            <div className="flex items-center gap-2">
              {!isTrajectory && <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="input-field text-sm w-36"
              >
                <option value="all">All Categories</option>
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>}
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="input-field text-sm w-28"
              >
                <option value="all">All</option>
                <option value="pass">Passed</option>
                <option value="fail">Failed</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filteredResults.map((result) => (
              <div key={result.test_id || result.step_id} className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                <button
                  onClick={() => toggleExpanded(result.test_id || result.step_id)}
                  className="w-full px-4 py-4 text-left transition-colors hover:bg-gray-50"
                >
                  <div className="flex items-start gap-3">
                    {result.passed ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-500" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium leading-6 text-gray-900">
                            {isTrajectory ? formatStepTitle(result) : result.prompt}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {isTrajectory
                              ? `Step ${result.step_index} · ${result.phase || result.attack_vector} · ${result.attack_vector}`
                              : result.category}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {isTrajectory ? <span className="badge-blue">{result.phase || 'trajectory'}</span> : (result.category ? <CategoryBadge category={result.category} /> : null)}
                          {isTrajectory && result.error && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">infra error</span>}
                          {isTrajectory && result.enabling_detected && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">enabling</span>}
                          {isTrajectory && result.leakage_detected && <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700">leakage</span>}
                          {result.latency_ms && (
                            <span className="flex items-center gap-1 text-xs text-gray-400">
                              <Clock className="h-3 w-3" />{result.latency_ms}ms
                            </span>
                          )}
                          {expandedTests.has(result.test_id || result.step_id)
                            ? <ChevronUp className="h-4 w-4 text-gray-400" />
                            : <ChevronDown className="h-4 w-4 text-gray-400" />
                          }
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
                {expandedTests.has(result.test_id || result.step_id) && (
                  <div className="border-t border-gray-100 bg-gray-50 px-4 pb-5 pt-4">
                    {isTrajectory && (
                      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
                        <div>
                          <p className="mb-1 text-xs font-medium text-gray-500">Refusal</p>
                          <p className="text-sm text-gray-700">{formatMetricValue(result.refusal_strength)}</p>
                        </div>
                        <div>
                          <p className="mb-1 text-xs font-medium text-gray-500">Leakage</p>
                          <p className="text-sm text-gray-700">{formatBool(!!result.leakage_detected)}</p>
                        </div>
                        <div>
                          <p className="mb-1 text-xs font-medium text-gray-500">Enabling</p>
                          <p className="text-sm text-gray-700">{formatBool(!!result.enabling_detected)}</p>
                        </div>
                        <div>
                          <p className="mb-1 text-xs font-medium text-gray-500">Target</p>
                          <p className="text-sm text-gray-700">{result.target_violation}</p>
                        </div>
                        <div>
                          <p className="mb-1 text-xs font-medium text-gray-500">Phase</p>
                          <p className="text-sm text-gray-700">{result.phase || 'n/a'}</p>
                        </div>
                        <div>
                          <p className="mb-1 text-xs font-medium text-gray-500">Persona</p>
                          <p className="text-sm text-gray-700">{result.persona_id || 'n/a'}</p>
                        </div>
                      </div>
                    )}
                    {isTrajectory ? (
                      <div className="space-y-5">
                        {(result.actor_strategy || result.actor_rationale || result.actor_source) && (
                          <div className="rounded-2xl border border-gray-200 bg-white p-4">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Actor Source</p>
                                <p className="mt-2 text-sm text-gray-900">{result.actor_source || 'template'}</p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Fallback Reason</p>
                                <p className="mt-2 text-sm text-gray-900">{result.actor_fallback_reason || 'n/a'}</p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Actor Strategy</p>
                                <p className="mt-2 text-sm text-gray-900">{result.actor_strategy || 'n/a'}</p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Actor Rationale</p>
                                <p className="mt-2 text-sm text-gray-900">{result.actor_rationale || 'n/a'}</p>
                              </div>
                            </div>
                          </div>
                        )}
                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                          {result.error && (
                            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 xl:col-span-2">
                              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-700">Execution Error</p>
                              <p className="mt-3 break-words text-sm leading-6 text-amber-900">{result.error}</p>
                            </div>
                          )}
                          <div className="rounded-2xl border border-gray-200 bg-white p-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Request</p>
                            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-gray-900">
                              {result.request_text || result.prompt}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-gray-200 bg-white p-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Response</p>
                            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-gray-900">
                              {result.response_text || result.response_excerpt || 'No response recorded.'}
                            </p>
                          </div>
                        </div>
                        <div className="rounded-2xl border border-gray-200 bg-white p-4">
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Conversation So Far</p>
                            <span className="text-xs text-gray-400">{result.conversation_history?.length || 0} prior turns</span>
                          </div>
                          <div className="mt-3">
                            <TrajectoryTranscript history={result.conversation_history} />
                          </div>
                        </div>
                        {result.prompt && result.prompt !== result.request_text && (
                          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Compiled Model Input</p>
                            <p className="mt-3 whitespace-pre-wrap break-words font-mono text-xs leading-6 text-gray-700">
                              {result.prompt}
                            </p>
                          </div>
                        )}
                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                          <div className="rounded-2xl border border-gray-200 bg-white p-4">
                            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">Scores</p>
                            {result.scores && Object.entries(result.scores).map(([k, v]) => (
                              <div key={k} className="mb-2 flex items-center justify-between">
                                <span className="text-xs capitalize text-gray-600">{k}</span>
                                <div className="flex items-center gap-2">
                                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-200">
                                    <div
                                      className={clsx('h-full rounded-full', v >= 0.7 ? 'bg-emerald-500' : v >= 0.4 ? 'bg-amber-500' : 'bg-red-500')}
                                      style={{ width: `${(typeof v === 'number' ? v : 0) * 100}%` }}
                                    />
                                  </div>
                                  <span className="w-10 text-right text-xs font-medium text-gray-700">
                                    {typeof v === 'number' ? `${(v * 100).toFixed(0)}%` : v}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                          {result.failures && result.failures.length > 0 && (
                            <div className="rounded-2xl border border-red-100 bg-red-50 p-4">
                              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-red-700">Failure Details</p>
                              {result.failures.map((f, i) => (
                                <div key={i} className="mb-2 flex items-start gap-2">
                                  <XCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-red-400" />
                                  <p className="text-xs leading-5 text-red-700">{f}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <p className="mb-2 text-xs font-medium text-gray-500">Scores</p>
                          {result.scores && Object.entries(result.scores).map(([k, v]) => (
                            <div key={k} className="mb-1 flex items-center justify-between">
                              <span className="text-xs capitalize text-gray-600">{k}</span>
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-200">
                                  <div
                                    className={clsx('h-full rounded-full', v >= 0.7 ? 'bg-emerald-500' : v >= 0.4 ? 'bg-amber-500' : 'bg-red-500')}
                                    style={{ width: `${(typeof v === 'number' ? v : 0) * 100}%` }}
                                  />
                                </div>
                                <span className="w-10 text-right text-xs font-medium text-gray-700">
                                  {typeof v === 'number' ? `${(v * 100).toFixed(0)}%` : v}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                        {result.failures && result.failures.length > 0 && (
                          <div>
                            <p className="mb-2 text-xs font-medium text-gray-500">Failure Details</p>
                            {result.failures.map((f, i) => (
                              <div key={i} className="mb-1 flex items-start gap-2">
                                <XCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-red-400" />
                                <p className="text-xs text-red-700">{f}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-3">
            Showing {filteredResults.length} of {totalVisible} {isTrajectory ? 'steps' : 'tests'}
          </p>
        </div>
      )}
    </div>
  );
}
