import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowUpRight, BookOpen, Bug, Check, ChevronDown, CircuitBoard, Cpu, FileCheck, FileCode, Github, LayoutDashboard, ListChecks, Menu, ScanSearch, Search, X } from 'lucide-react';
import type { DashboardStats, Firmware } from '../types';

const pages = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'upload', label: 'Firmware', icon: FileCode },
  { id: 'analysis', label: 'Analysis', icon: ScanSearch },
  { id: 'testgen', label: 'Test scenarios', icon: ListChecks },
  { id: 'runner', label: 'Simulator', icon: Activity },
  { id: 'circuit', label: 'Visual bench', icon: CircuitBoard },
  { id: 'failures', label: 'Debugger', icon: Bug },
  { id: 'reports', label: 'Reports', icon: FileCheck },
];
const repo = 'https://github.com/siuuuuurya/FirmAI';

interface Props {
  active: string;
  navigate: (page: string) => void;
  select: (id: string) => void;
  firmware: Firmware | null;
  stats: DashboardStats | null;
  firmwares: Firmware[];
  status: string;
  engine: string;
}

export function WorkspaceHeader({active,navigate,select,firmware,stats,firmwares,status,engine}:Props) {
  const [menu,setMenu] = useState(false);
  const [query,setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  function search() {
    setQuery('');
    setMenu(false);
    dialog.current?.showModal();
    input.current?.focus();
  }
  useEffect(()=>{
    const keys = (e:KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='k') { e.preventDefault(); search(); }
      if (e.key==='Escape') setMenu(false);
    };
    window.addEventListener('keydown',keys);
    return ()=>window.removeEventListener('keydown',keys);
  },[]);
  const close = () => { setMenu(false); dialog.current?.close(); };
  const go = (id:string) => { close(); navigate(id); };
  const matches = (name:string) => name.toLowerCase().includes(query.toLowerCase().trim());
  const links = pages.filter(p=>matches(p.label));
  const runs = (stats?.recent_runs || []).map(r=>({
    ...r, name:r.firmware_filename || firmwares.find(f=>f.id===r.firmware_id)?.filename || r.id
  })).filter(r=>matches(r.name+' '+r.id));
  return <header className="workspace-head">
    <div className="masthead">
      <button className="menu-toggle" aria-label={menu?'Close navigation':'Open navigation'} aria-expanded={menu} onClick={()=>setMenu(!menu)}>
        {menu?<X size={19}/>:<Menu size={19}/>}
      </button>
      <button className="wordmark" onClick={()=>go('dashboard')}><img src="/favicon.svg" alt=""/>FirmAI</button>
      <span className="slash"/>
      <button className="context" onClick={search} title="Switch views or open a run">
        <Cpu size={16}/><span>{active==='dashboard'?'Firmware workspace':firmware?.filename || 'Firmware workspace'}</span><ChevronDown size={13}/>
      </button>
      <div className="head-tools">
        <span className="connection" title={engine}><i className={status==='Online'?'ready':''}/>{status==='Online'?'Simulator online':status}</span>
        <button aria-label="Search workspace" className="find" onClick={search}><Search size={14}/><span>Search</span><kbd>⌘ K</kbd></button>
        <a href={repo+'#readme'} target="_blank" rel="noreferrer" aria-label="Documentation"><BookOpen size={16}/><span>Docs</span></a>
        <a href={repo} target="_blank" rel="noreferrer" aria-label="GitHub repository"><Github size={18}/></a>
      </div>
    </div>
    {menu && <button className="veil" aria-label="Dismiss" onClick={close}/>}
    <nav className={menu?'open':''} aria-label="Workspace">
      {pages.map(({id,label,icon:Icon})=><button key={id} aria-current={active===id?'page':undefined} onClick={()=>go(id)}>
        <Icon size={15.5}/>{label}
      </button>)}
    </nav>
    <dialog ref={dialog} className="palette" aria-label="Workspace search" onClick={e=>{if(e.target===dialog.current) close()}}
      onKeyDown={e=>{
        const options = Array.from(dialog.current!.querySelectorAll('input,button')) as HTMLElement[];
        const index = options.indexOf(document.activeElement as HTMLElement);
        if(e.key==='Enter' && index===0) options[1]?.click();
        if(e.key==='ArrowDown' || e.key==='ArrowUp') {
          e.preventDefault();
          options[(index+(e.key==='ArrowDown'?1:-1)+options.length)%options.length]?.focus();
        }
      }}>
      <div>
        <label><Search size={17}/><input ref={input} placeholder="Find a view, firmware or run…" value={query} onChange={e=>setQuery(e.target.value)}/><kbd>Esc</kbd></label>
        <div className="choices">
          {links.length>0 && <h3>Views</h3>}
          {links.map(({id,label,icon:Icon})=><button key={id} onClick={()=>go(id)}><Icon size={16}/>{label}{active===id && <Check size={14}/>}</button>)}
          {runs.length>0 && <h3>Simulation runs</h3>}
          {runs.map(r=><button key={r.id} onClick={()=>{close();select(r.id)}}><FileCode size={16}/><span>{r.name}</span><small>{r.passed}/{r.total} passed</small><ArrowUpRight size={14}/></button>)}
          {!links.length && !runs.length && <p>No matches found</p>}
        </div>
      </div>
    </dialog>
  </header>;
}
