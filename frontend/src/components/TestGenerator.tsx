import React, { useState } from 'react';
import { Layers, Play, ListChecks, Zap, Sparkles } from 'lucide-react';
import type { Firmware, TestSuite } from '../types';

interface TestGeneratorProps {
  llmAvailable: boolean;
  suite: TestSuite | null;
  firmware: Firmware | null;
  onGenerate: (params: { max_tests: number; focus: string; use_llm: boolean }) => Promise<void>;
  onRunSuite: (suiteId: string) => void;
  isLoading: boolean;
  isRunning: boolean;
}

export const TestGenerator: React.FC<TestGeneratorProps> = ({
  llmAvailable,
  suite,
  firmware,
  onGenerate,
  onRunSuite,
  isLoading,
  isRunning,
}) => {
  const [maxTests, setMaxTests] = useState(15);
  const [useLLM, setUseLLM] = useState(llmAvailable);
  const [focus, setFocus] = useState('');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const handleGenerate = () => {
    onGenerate({ max_tests: maxTests, focus, use_llm: useLLM });
  };

  const selectedCase = suite?.cases.find(c => c.id === selectedCaseId) || suite?.cases[0];

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="view-title">
        <div><h1>Test scenarios</h1><p>{firmware?.filename} · {useLLM?'Model-assisted':'Deterministic'} generation</p></div>
        <div className="actions">
          <button className={suite?'secondary':'primary'} onClick={handleGenerate} disabled={isLoading}>
            <Layers size={15}/>{isLoading?'Working…':'Generate tests'}
          </button>
          {suite && <button className="primary" disabled={isRunning} onClick={()=>onRunSuite(suite.id)}>
            <Play size={14}/>Run in simulator
          </button>}
        </div>
      </div>
      <div className="scenario-options panel">
        <label>Maximum tests <b>{maxTests}</b><input aria-label="Maximum tests" type="range" min={3} max={15} value={maxTests} onChange={e=>setMaxTests(Number(e.target.value))}/></label>
        {llmAvailable && <label><input type="checkbox" checked={useLLM} onChange={e=>setUseLLM(e.target.checked)}/>Use AI</label>}
        {useLLM && <input placeholder="Focus area" value={focus} onChange={e=>setFocus(e.target.value)}/>}
        <span>{suite ? `${suite.cases.length} cases · ${suite.generator_engine} · ${suite.generation_ms} ms` : 'Checks are derived from the sketch and its requirements.'}</span>
      </div>
      {suite && selectedCase ? (
        <div className="explorer panel">
          <div className="cases">
            <h2>Scenarios <span>{suite.cases.length}</span></h2>
            {suite.cases.map(tc=><button key={tc.id} type="button" aria-pressed={selectedCase.id===tc.id} onClick={()=>setSelectedCaseId(tc.id)}>
              <ListChecks size={16}/>
              <span><small>{tc.test_id} · {tc.category}</small>{tc.name}</span>
            </button>)}
          </div>
          <article className="observations">
            <div className="case-title">{selectedCase.test_id} / {selectedCase.category} / {selectedCase.priority} priority</div>
            <h2>{selectedCase.name}</h2>
            <p>{selectedCase.description}</p>
            {selectedCase.requirement && <p>{selectedCase.requirement}</p>}
            <details className="rationale"><summary>Why this test matters</summary><p>{selectedCase.rationale}</p></details>
            <div className="terminal">
              <h3><Zap size={14}/>Sensor inputs<small>{selectedCase.stimulus.ticks} ticks · {selectedCase.stimulus.tick_ms} ms</small></h3>
              <pre>{selectedCase.stimulus.events.map(e=>
                `${e.tick<0?'Initial':('Tick '+e.tick)}   ${e.channel} = ${e.value} ${e.unit}`).join('\n')}</pre>
            </div>
            <div className="assertions">
              <div><span>Assertion</span><span>Operator</span><span>Expected</span></div>
              {selectedCase.expectations.map((exp,i)=><div key={i}>
                <span><span>{exp.target || 'UART'}<small>{exp.description}</small></span></span>
                <code>{exp.operator}</code><code>{String(exp.value)}</code>
              </div>)}
            </div>
          </article>
        </div>
      ) : (
        <div className="glass-panel p-16 rounded-2xl border border-slate-800 text-center space-y-3">
          <Sparkles className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-lg font-bold text-slate-200">No test cases yet</h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Choose Generate tests to check boundaries, sensor faults and safety rules.
          </p>
        </div>
      )}
    </div>
  );
};
