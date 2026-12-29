import { useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, ArrowUpDown, ChevronDown, ChevronRight, CircleX, Clock3, FileCode2, ListFilter, Play, RotateCcw, Search, Upload, X } from 'lucide-react';
import type { DashboardStats, Firmware } from '../types';

type Run = DashboardStats['recent_runs'][number];
type SelectRun = (id:string, resultId?:string) => void;

interface DashboardProps {
  stats: DashboardStats | null;
  loading: boolean;
  firmwares: Firmware[];
  onRunDemo: (variant:'buggy'|'golden') => void;
  onNavigateTab: (tab:string) => void;
  onSelectRun: SelectRun;
  demoLoading: boolean;
}

function DurationPlot({runs, select}: {runs:Run[]; select:SelectRun}) {
  const [limit,setLimit] = useState(30);
  const [hover,setHover] = useState<number>();
  // Keep the latest results, displayed in execution order from left to right.
  const samples = [...runs].reverse().flatMap(run=>(run.results || []).map(test=>({test,run}))).slice(-limit);
  const max = Math.max(0.01,...samples.map(s=>s.test.duration_ms));
  const unit = 10 ** Math.floor(Math.log10(max / 4));
  const step = Math.ceil(max / 4 / unit) * unit;
  const mean = samples.reduce((sum,s)=>sum+s.test.duration_ms,0) / (samples.length || 1);
  return <section className="plot panel">
    <div className="plot-caption">
      <div>
        <h2>Average test duration</h2>
        <strong>{samples.length?mean.toFixed(2):'—'} <small>ms</small></strong>
      </div>
      <label className="select-box">
        Last {limit} tests <ChevronDown size={14}/>
        <select aria-label="Chart range" value={limit} onChange={e=>setLimit(Number(e.target.value))}>
          {[10,20,30,50].map(n=><option key={n} value={n}>Last {n} tests</option>)}
        </select>
      </label>
    </div>
    {samples.length ? <div className="graph" aria-label="Duration per test in milliseconds">
      {[4,3,2,1,0].map(n=><div className="gridline" key={n} style={{bottom:n*25+'%'}}><span>{+(step*n).toPrecision(3)}</span></div>)}
      <div className="bars" onMouseLeave={()=>setHover(undefined)}>
        {samples.map(({test,run},i)=>{
          const active = i===hover;
          return <button key={test.id} className={test.status} aria-label={`${run.firmware_filename} ${test.test_id} ${test.status} ${test.duration_ms}ms`}
            onMouseEnter={()=>setHover(i)} onFocus={()=>setHover(i)} onBlur={()=>setHover(undefined)}
            onClick={()=>select(run.id,test.id)}>
            <span className="column" style={{height:Math.min(100,test.duration_ms/step*25)+'%'}}/>
            {(i===0 || (i+1)%5===0) && <small>{i+1}</small>}
            {active && <span className={`chart-tooltip ${i<samples.length/2?'left':'right'}`}>
              {run.firmware_filename}<b>{test.test_id} · {test.status} · {test.duration_ms} ms</b>
            </span>}
          </button>
        })}
      </div>
    </div> : <p className="muted">Test timings will appear after a recorded run.</p>}
  </section>;
}

export function Outcomes({total,passed,failed,errors}: {total:number; passed:number; failed:number; errors:number}) {
  const rate = total ? passed/total : 0;
  const split = total ? (passed+failed)/total : 0;
  return <section className="panel outcomes">
    <h2>Test outcomes</h2>
    <div className="outcome-body">
      <div className="dial">
        <svg viewBox="0 0 180 180" aria-hidden="true">
          {Array.from({length: tickCount},(_,i)=>{
            const position = (i+.5)/tickCount;
            const status = !total?'none':position<rate?'PASS':position<split?'FAIL':'ERROR';
            return <line key={i} className={status} transform={`rotate(${i*360/tickCount} 90 90)`} x1="90" y1="4" x2="90" y2="22" stroke="currentColor" strokeWidth="3.2"/>;
          })}
        </svg>
        <div><strong>{total?+(rate*100).toFixed(1)+'%':'—'}</strong><span>Pass rate</span></div>
      </div>
      <dl>
        {[['Passed',passed,'PASS'],['Failed',failed,'FAIL'],['Errors',errors,'ERROR']].map(([label,n,status])=>
          <div key={label}><dt><i className={String(status)}/>{label}</dt><dd>{n}</dd></div>)}
        <div><dt>Total tests</dt><dd>{total}</dd></div>
      </dl>
    </div>
  </section>;
}
const tickCount = 90;

export function Dashboard({stats,firmwares,onRunDemo,onSelectRun,onNavigateTab,demoLoading,loading}: DashboardProps) {
  const [expanded, setExpanded] = useState(false);
  const [filter,setFilter] = useState('All statuses');
  const [query,setQuery] = useState('');
  const [order,setOrder] = useState<'asc'|'desc'>();
  const [variants,setVariants] = useState(false);
  const runs = (stats?.recent_runs || []).map(run=>({
    ...run, firmware_filename:run.firmware_filename || firmwares.find(f=>f.id===run.firmware_id)?.filename || run.id.slice(0,8)
  }));
  const filtered = runs.filter(r=>(r.firmware_filename+' '+r.id).toLowerCase().includes(query.toLowerCase().trim())
    && (filter==='All statuses' || (r.passed===r.total?'Passed':'Failed')===filter));
  if (order) filtered.sort((a,b)=>((a.duration_ms||0)-(b.duration_ms||0))*(order==='asc'?1:-1));
  const demo = (variant:'buggy'|'golden') => {setVariants(false);onRunDemo(variant)};
  return <div className="overview page-fade">
    <div className="view-title">
      <div><h1>Overview</h1><p>{loading?'Loading workspace…':`${stats?.firmware_count??0} firmware files · ${stats?.run_count??0} simulation runs`}</p></div>
      <div className="actions">
        <div className="split" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setVariants(false)}} onKeyDown={e=>{if(e.key==='Escape') setVariants(false)}}>
          <button className="secondary" onClick={()=>demo('buggy')} disabled={demoLoading}>
            {demoLoading?<RotateCcw size={14} className="animate-spin"/>:<Play size={14}/>}{demoLoading?'Running…':'Run demo'}
          </button>
          <button className="secondary" aria-label="Demo options" disabled={demoLoading} aria-expanded={variants} onClick={()=>setVariants(!variants)}><ChevronDown size={14}/></button>
          {variants && <div className="variants">
            <button onClick={()=>demo('buggy')}>Test faulty version</button>
            <button onClick={()=>demo('golden')}>Test fixed version</button>
          </div>}
        </div>
        <button className="primary" onClick={()=>onNavigateTab('upload')}><Upload size={15}/>Upload firmware</button>
      </div>
    </div>
    <div className="insights">
      <DurationPlot runs={runs} select={onSelectRun}/>
      <Outcomes total={stats?.total_tests_executed??0} passed={stats?.total_passed??0} failed={stats?.total_failed??0} errors={stats?.total_errored??0}/>
    </div>
    <section className="history">
      <div className="run-tools">
        <h2>Simulation runs <span>{filtered.length}</span></h2>
        <div className="actions">
          <label className="run-search"><Search size={15}/><input placeholder="Search runs…" aria-label="Search runs" value={query} onChange={e=>setQuery(e.target.value)}/>
          {query && <button aria-label="Clear search" onClick={()=>setQuery('')}><X size={13}/></button>}</label>
          <label className="select-box"><ListFilter size={15}/>{filter}<ChevronDown size={14}/>
            <select aria-label="Run status" value={filter} onChange={e=>setFilter(e.target.value)}>
              <option>All statuses</option><option>Passed</option><option>Failed</option>
            </select>
          </label>
        </div>
      </div>
      <div className="panel run-list">
        <div className="run-row labels">
          <span>Firmware</span><span>Status</span><span>Tests<span className="long-label"> passed</span></span>
          <button className="timing" onClick={()=>setOrder(v=>v==='asc'?'desc':'asc')}>Duration {!order?<ArrowUpDown size={12}/>:order==='asc'?<ArrowUp size={12}/>:<ArrowDown size={12}/>}</button>
          <span className="rid">Run ID</span>
        </div>
        {filtered.slice(0,expanded?undefined:6).map(run=>{
          const ok = run.passed===run.total;
          return <button className="run-row" key={run.id} onClick={()=>onSelectRun(run.id)}>
            <span className="file-cell"><FileCode2 size={17}/><span>{run.firmware_filename}</span>{run.is_demo && <small>Example</small>}</span>
            <span className={ok?'PASS':'FAIL'}>{ok?<CheckCircle2 size={15}/>:<CircleX size={15}/>}{ok?'Passed':'Failed'}</span>
            <span className="test-count">
              <span className="mini-bars" aria-hidden="true">{Array.from({length:Math.min(run.total,15)},(_,i)=>
                <i className={run.results?.[i]?.status || (i<run.passed?'PASS':'FAIL')} key={i}/>)}</span>
              {run.passed}/{run.total}
            </span>
            <span className="timing">{run.duration_ms!=null?run.duration_ms+' ms':'—'}</span>
            <span className="rid">{run.id.slice(0,8)}</span>
            <ChevronRight size={15}/>
          </button>;
        })}
        {!filtered.length && <div className="blank">{loading?'Loading simulations…':runs.length?'No matching simulations.':'Run the demo to see your first test results.'}</div>}
        {filtered.length>6 && <button className="more" onClick={()=>setExpanded(!expanded)}>{expanded?'Show less':'View all'}</button>}
      </div>
      {runs.some(r=>r.is_demo) && <p className="footnote"><Clock3 size={13}/>Includes example runs. Select a run to inspect its tests.</p>}
    </section>
  </div>;
}
