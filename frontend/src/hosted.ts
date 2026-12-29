import { FIRMWARE_PRESETS } from './sampleFirmware';
import type { AnalysisResult, DashboardStats, Firmware, HealthStatus, TestRun, TestSuite } from './types';

type Entry = { firmware: Firmware; analysis: AnalysisResult; suite?: TestSuite; run?: TestRun };
type Source = {filename:string; source_code:string};
const storageKey = 'firmai:bench:2';
let entries: Entry[] = [];
let initializing: Promise<void> | undefined;

function save() {
  // No shared project database. Keep this tab's recent runs across reloads.
  entries = entries.slice(0, 24);
  try { sessionStorage.setItem(storageKey, JSON.stringify(entries)); }
  catch { /* Keep in-memory history when storage is disabled or full. */ }
}

async function request<T>(body?: object): Promise<T> {
  const res = await fetch('/api/bench', body ? {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
  } : {});
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.detail || 'The simulator is unavailable. Try again shortly.');
  }
  return res.json();
}

function ready() {
  return initializing ??= (async () => {
    let saved: Entry[] | undefined;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null'); }
    catch { /* Private browsing may disable tab storage. */ }
    entries = Array.isArray(saved) ? saved : await request<Entry[]>();
    save();
  })().catch(error => { initializing = undefined; throw error; });
}

async function submit(action:string, source:Source, max_tests?: number) {
  await ready();
  const entry = await request<Entry>({action, filename:source.filename, source_code:source.source_code, max_tests});
  // Replace intermediate analysis/plan snapshots, retaining finished runs.
  entries = entries.filter(row => row.firmware.id !== entry.firmware.id || row.run);
  entries.unshift(entry);
  save();
  return entry;
}

function lookup(match:(row:Entry) => boolean) {
  const entry = entries.find(match);
  if (!entry) throw new Error('This item is no longer in the tab history.');
  return entry;
}
const byFirmware = (id:string) => lookup(row => row.firmware.id === id);
const byRun = (id:string) => lookup(row => row.run?.id === id).run!;
const sourceOf = ({firmware}:Entry) => ({filename:firmware.filename, source_code:firmware.source_code!});
const list = () => entries.filter((entry,i) => entries.findIndex(e => e.firmware.id===entry.firmware.id) === i).map(e=>e.firmware);
const diagnostics = async (id:string) => byRun(id).results.flatMap(r=>r.failure_analysis ? [r.failure_analysis] : []);

export const hostedApi = {
  async getHealth():Promise<HealthStatus> {
    await ready();
    return {status:'ok', version:'1.0', llm_enabled:false, llm_provider:'', llm_model:'', simulator_backend:'Virtual MCU', compiler_available:false};
  },
  async getDashboard():Promise<DashboardStats> {
    await ready();
    const runs = entries.flatMap(e=>e.run ? [e.run] : []);
    const sum = (key:'total'|'passed'|'failed'|'errored') => runs.reduce((n,r)=>n+r[key],0);
    return {
      firmware_count:list().length, suite_count:entries.filter(e=>e.suite).length, run_count:runs.length,
      test_case_count:entries.reduce((n,e)=>n+(e.suite?.cases.length||0),0),
      total_tests_executed:sum('total'), total_passed:sum('passed'), total_failed:sum('failed'), total_errored:sum('errored'),
      overall_pass_rate:sum('total') ? Math.round(1000*sum('passed')/sum('total'))/10 : 0,
      open_failures:sum('failed')+sum('errored'), ai_analyses:0, recent_runs:runs,
      pass_rate_trend:[], category_breakdown:[], severity_breakdown:[], status_distribution:[],
    };
  },
  async listFirmware(){ await ready(); return list(); },
  async getFirmware(id:string){ return byFirmware(id).firmware; },
  async deleteFirmware(id:string){ entries = entries.filter(e=>e.firmware.id!==id); save(); return {message:'Removed'}; },
  async uploadFirmwareText(source:Source){ return (await submit('analyze',source)).firmware; },
  async uploadFirmwareFile(file:File){ return (await submit('analyze',{filename:file.name,source_code:await file.text()})).firmware; },
  async analyzeFirmware(id:string){ return byFirmware(id).analysis; },
  async getFirmwareAnalyses(id:string){ return [byFirmware(id).analysis]; },
  async generateTests(params:{firmware_id:string; max_tests?:number}){
    return (await submit('generate',sourceOf(byFirmware(params.firmware_id)),params.max_tests)).suite!;
  },
  async getTestSuite(id:string) { return lookup(e=>e.suite?.id===id).suite!; },
  async runTestSuite({suite_id}:{suite_id:string}){
    const entry = lookup(e=>e.suite?.id===suite_id);
    return (await submit('run',sourceOf(entry),entry.suite!.cases.length)).run!;
  },
  async getTestRun(id:string){ return byRun(id); },
  getFailures:diagnostics, analyzeFailures:diagnostics,
  async runDemo(params?:{variant?:'buggy'|'golden'}){
    const sample = FIRMWARE_PRESETS[params?.variant==='golden' ? 1 : 0];
    return (await submit('run',{filename:sample.filename,source_code:sample.code})).run!;
  },
};
