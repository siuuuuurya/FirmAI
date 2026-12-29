import { useState } from 'react';
import { ArrowRight, CheckCircle2, CircleX, Loader2, RotateCcw, Terminal, CircuitBoard } from 'lucide-react';
import type { TestRun } from '../types';

interface Props {
  currentRun: TestRun | null;
  initialResult?: string;
  onNavigateToFailures: () => void;
  onBench: () => void;
  onRerun: () => void;
  isRunning: boolean;
}

export function RunDetails({run, initialResult, report=false}: {run:TestRun; initialResult?:string; report?:boolean}) {
  const [id,setId] = useState(initialResult);
  const result = run.results.find(r=>r.id===id) || run.results.find(r=>r.status!=='PASS') || run.results[0];
  if(!result) return <p>{run.error_message || 'No results recorded.'}</p>;
  return <div className="explorer panel">
    <div className="cases">
      <h2>Test cases <span>{run.total}</span></h2>
      {run.results.map(test=><button key={test.id} onClick={()=>setId(test.id)}
        aria-pressed={result.id===test.id} title={test.name}>
        {test.status==='PASS'?<CheckCircle2 size={16} className="PASS"/>:<CircleX size={16} className="FAIL"/>}
        <span><small>{test.test_id} · {test.duration_ms} ms</small>{test.name}</span>
      </button>)}
    </div>
    <article className="observations">
      <div className="case-title">
        <span className={result.status}>{result.status}</span>
        {result.test_id} <span>/</span> {result.category}
      </div>
      <h2>{result.name}</h2>
      {report && <p>{result.rationale}</p>}
      {result.error_message && <p className="ERROR">{result.error_message}</p>}
      <div className="assertions">
        <div><span>Assertion</span><span>Expected</span><span>Observed</span></div>
        {result.assertions.map((check,i)=><div key={i}>
          <span>{check.outcome==='PASS'?<CheckCircle2 size={14} className="PASS"/>:<CircleX size={14} className="FAIL"/>}
            <span>{check.target || 'UART'} <small>{check.description || check.message}</small></span>
          </span>
          <code>{String(check.expected)}</code>
          <code className={check.outcome}>{String(check.actual)}</code>
        </div>)}
      </div>
      <div className="terminal">
        <h3><Terminal size={15}/> Serial output <small>UART</small></h3>
        <pre>{result.serial_log || 'No serial output recorded.'}</pre>
      </div>
      {report && !!result.observed.telemetry_records?.length && <details className="rationale">
        <summary>Decoded serial records</summary>
        <pre>{JSON.stringify(result.observed.telemetry_records, null, 2)}</pre>
      </details>}
      {report && result.failure_analysis && <div className="report-note">
        <h3>Diagnosis</h3><p>{result.failure_analysis.root_cause}</p>
        <pre>{result.failure_analysis.suggested_fix}</pre>
      </div>}
    </article>
  </div>;
}

export function ExecutionRunner({currentRun:run,initialResult,onNavigateToFailures,onRerun,onBench,isRunning}:Props) {
  if(isRunning) return <div className="welcome-empty"><Loader2 className="animate-spin"/>Running simulation…</div>;
  if(!run) return null;
  const failures = run.failed+run.errored;
  return <div className="page-fade">
    <div className="view-title">
      <div><h1>{run.firmware_filename}</h1>
        <p><span className={failures?'FAIL':'PASS'}>{failures?`${failures} flagged`:'All passed'}</span> · {run.passed} of {run.total} passed · {run.duration_ms} ms · {run.simulator_backend}</p>
      </div>
      <div className="actions">
        <button className="secondary" onClick={onBench}><CircuitBoard size={15}/>Open bench</button>
        <button className="secondary" onClick={onRerun}><RotateCcw size={14}/>Rerun suite</button>
        {failures>0 && <button className="primary" onClick={onNavigateToFailures}>Inspect failures <ArrowRight size={15}/></button>}
      </div>
    </div>
    <RunDetails run={run} initialResult={initialResult}/>
  </div>;
}
