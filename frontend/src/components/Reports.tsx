import React, { useState, useEffect } from 'react';
import { Download, ExternalLink } from 'lucide-react';
import { RunDetails } from './ExecutionRunner';
import { api, hosted } from '../api';
import type { TestRun } from '../types';

interface ReportsProps {
  currentRun: TestRun | null;
}

export const Reports: React.FC<ReportsProps> = ({ currentRun }) => {


  const [htmlUrl, setHtmlUrl] = useState('');
  useEffect(() => {
    if (!currentRun) return;
    if (!hosted) { setHtmlUrl(api.getReportHtmlUrl(currentRun.id)); return; }
    const url = URL.createObjectURL(new Blob([renderAudit(currentRun)], { type: 'text/html' }));
    setHtmlUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [currentRun]);

  if (!currentRun) return null;
  const run = currentRun;
  return <div className="page-fade">
    <div className="view-title">
      <div><h1>Test report</h1>
        <p>{run.firmware_filename} · {new Date(run.created_at).toLocaleString()}</p>
      </div>
      <div className="actions">
        <a href={htmlUrl} className="secondary" target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>Preview</a>
        <a href={htmlUrl} className="primary" download={`firmware_audit_${run.id.slice(0,8)}.html`}><Download size={14}/>Download HTML</a>
          <button className="secondary" onClick={() => {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(new Blob([JSON.stringify(currentRun, null, 2)], {type:'application/json'}));
            link.download = `firmware_audit_${currentRun.id.slice(0,8)}.json`;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          }}><Download size={14}/>Download JSON</button>
      </div>
    </div>
    <dl className="report-counts panel">
      <div><dt>Pass rate</dt><dd>{run.pass_rate}%</dd></div>
      <div><dt>Tests passed</dt><dd>{run.passed}/{run.total}</dd></div>
      <div><dt>Assertions</dt><dd>{run.results.reduce((n,r)=>n+r.assertions.length,0)}</dd></div>
      <div><dt>Duration</dt><dd>{run.duration_ms} ms</dd></div>
    </dl>
    <RunDetails key={run.id} run={run} report/>
  </div>;
};

function renderAudit(run:TestRun) {
  const escape = (text:string) => text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return `<!doctype html><meta charset="utf-8"><title>FirmAI audit</title>
    <style>body{font:16px/1.6 sans-serif;max-width:860px;margin:4rem auto;padding:0 5%}h2{border-top:1px solid #ccc;padding-top:1em}pre{background:#eee;padding:16px;white-space:pre-wrap;overflow-wrap:anywhere}section{break-inside:avoid}</style>
    <h1>FirmAI · ${escape(run.firmware_filename)}</h1>
    <p>${run.passed} of ${run.total} tests passed · ${run.pass_rate}% · ${escape(run.execution_mode)} · ${run.created_at}</p>
    ${run.results.map(r=>`<section><h2>${r.status} · ${escape(r.name)}</h2>
    <p>${escape(r.rationale)}</p>${r.assertions.map(a=>`<div>${a.outcome} · ${escape(a.message)}</div>`).join('')}
    <pre>${escape(r.serial_log)}</pre>
    ${r.failure_analysis ? `<p>${escape(r.failure_analysis.root_cause)}</p><pre>${escape(r.failure_analysis.fix_diff)}</pre>` : ''}</section>`).join('')}`;
}
