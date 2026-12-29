import {useState} from 'react';
import {Activity, ArrowRight, Bug, CheckCircle2, ChevronRight, CircleX, Cpu, FileCode, FlaskConical, Play, Upload, RotateCcw} from 'lucide-react';
import type { DashboardStats, HealthStatus, Firmware } from '../types';
import {Chip} from './Chip';

interface DashboardProps {
  stats: DashboardStats | null;
  health: HealthStatus | null;
  isLoading: boolean;
  loading:boolean;
  firmwares:Firmware[];
  onRunDemo: (variant: 'buggy' | 'golden') => void;
  onNavigateTab: (tab: string) => void;
  onSelectRun: (runId: string) => void;
  demoLoading: boolean;
}

export function Dashboard({stats,firmwares,onRunDemo,onSelectRun,onNavigateTab,demoLoading,loading}:DashboardProps) {
  const [expanded, setExpanded] = useState(false);
  const runs = stats?.recent_runs || [];
  const total = stats?.total_tests_executed ?? 0;
  const passed = stats?.total_passed ?? 0;
  const failed = stats?.total_failed ?? 0;
  const errors = stats?.total_errored ?? 0;
  const pct = total ? Math.round(passed/total*1000)/10 : 0;
  const metrics = [
    {name:'Firmware files',value:stats?.firmware_count,icon:Cpu,color:'#ffa176'},
    {name:'Simulation runs',value:stats?.run_count,icon:Activity,color:'#88afff'},
    {name:'Tests executed',value:total,icon:FlaskConical,color:'#c09aff'},
    {name:'Failed tests',value:failed,icon:Bug,color:'#ff7974'},
  ];
  return <div className="overview page-fade">
    <section className="launch">
      <Chip/>
      <div className="launch-copy">
        <div className="kicker"><Activity size={17}/>Autonomous testing</div>
        <h1>Firmware test bench</h1>
        <p>Simulate sensor inputs, catch edge cases and trace failures back to the source.</p>
        <div className="buttons">
          <button className="primary" onClick={()=>onNavigateTab('upload')}><Upload size={16}/>Upload firmware</button>
          <button className="secondary" onClick={()=>onRunDemo('buggy')} disabled={demoLoading}>
            {demoLoading?<RotateCcw size={15} className="animate-spin"/>:<Play size={15}/>}{demoLoading?'Running…':'Run demo'}
          </button>
        </div>
      </div>
    </section>
    <div className="section-line"><h2>Overview</h2><span>{runs.some(r=>r.is_demo)?'Includes example runs':'Run history'}</span></div>
    <section className="counters">
      {metrics.map(({name,value,icon:Icon,color})=><div key={name}>
        <span>{name}</span><Icon size={19} color={color}/><strong>{loading?'—':value??0}</strong>
      </div>)}
    </section>
    <div className="results-layout">
      <section className="history">
        <div className="panel-top"><h2>Recent simulations</h2>
          {runs.length>4 ? <button onClick={()=>setExpanded(v=>!v)}>{expanded?'Show less':'View all'} <ArrowRight size={14}/></button>
          : <button disabled={demoLoading} onClick={()=>onRunDemo('golden')}>Test fixed version <ArrowRight size={14}/></button>}
        </div>
        {runs.length>0?<><div className="run-row labels"><span>Firmware</span><span>Passed</span><span>Status</span></div>
        {runs.slice(0,expanded?undefined:4).map(run=>{
          const ok=run.passed===run.total;
          return <button className="run-row" key={run.id} onClick={()=>onSelectRun(run.id)}>
            <span><FileCode size={17}/><span>{run.firmware_filename || firmwares.find(f=>f.id===run.firmware_id)?.filename || run.id.slice(0,8)}</span></span>
            <span>{run.passed}/{run.total}</span>
            <span className={ok?'good':'bad'}>{ok?<CheckCircle2 size={13}/>:<CircleX size={13}/>}{ok?'Passed':'Failed'}</span>
            <ChevronRight size={15}/>
          </button>;
        })}</>:<div className="blank">{loading?'Loading simulations…':'Run the demo to see your first test results.'}</div>}
      </section>
      <section className="outcomes">
        <div className="panel-top"><h2>Test outcomes</h2></div>
        <div className="chart-box">
          <div className="donut" style={{background:total?`conic-gradient(#52d5a5 0 ${pct}%, #ff766d ${pct}% ${100-errors/total*100}%, #f1b45e 0)`:'#34373e'}}>
            <div><strong>{total?pct+'%':'—'}</strong><span>Pass rate</span></div>
          </div>
          <div className="legend">
            {['Passed','Failed','Errors'].map((name,i)=><div key={name}><i/>{name}<b>{[passed,failed,errors][i]}</b></div>)}
          </div>
        </div>
      </section>
    </div>
  </div>;
}
