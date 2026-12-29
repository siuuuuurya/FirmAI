import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileCheck,
  FileCode, Github, PanelLeft, ChevronRight, CircuitBoard, ScanSearch, ListChecks, Bug, BookOpen,
  LayoutDashboard,
  Menu,
} from 'lucide-react';
import { api, hosted } from './api';
import { AnalysisView } from './components/AnalysisView';
import { Dashboard } from './components/Dashboard';
import { ExecutionRunner } from './components/ExecutionRunner';
import { FailureInsights } from './components/FailureInsights';
import { FirmwareUpload } from './components/FirmwareUpload';

import { Reports } from './components/Reports';
import { TestGenerator } from './components/TestGenerator';
import { VisualCircuitSimulator } from './components/VisualCircuitSimulator';
import { SAMPLE_BUGGY_FILENAME, SAMPLE_BUGGY_SOURCE } from './sampleFirmware';
import type {
  AnalysisResult,
  DashboardStats,
  Firmware,
  HealthStatus,
  TestRun,
  TestSuite,
  FailureAnalysis,
} from './types';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [firmwares, setFirmwares] = useState<Firmware[]>([]);
  const [selectedFirmware, setSelectedFirmware] = useState<Firmware | null>(null);
  const [currentAnalysis, setCurrentAnalysis] = useState<AnalysisResult | null>(null);
  const [currentSuite, setCurrentSuite] = useState<TestSuite | null>(null);
  const [currentRun, setCurrentRun] = useState<TestRun | null>(null);

  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isBooting, setIsBooting] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4000);
  };

  const loadInitialData = async () => {
    try {
      const [h, s, fwList] = await Promise.all([
        api.getHealth(),
        api.getDashboard(),
        api.listFirmware(),
      ]);
      setHealth(h);
      setStats(s);
      setFirmwares(fwList);
      if (fwList.length > 0 && !selectedFirmware) {
        setSelectedFirmware(fwList[0]);
        if (hosted) {
          const latest = s.recent_runs[0];
          const id = fwList[0].id;
          const analyses = await api.getFirmwareAnalyses(id);
          setCurrentAnalysis(analyses[0] || null);
          if (latest?.firmware_id === id) {
            setCurrentRun(await api.getTestRun(latest.id));
            setCurrentSuite(await api.getTestSuite(latest.suite_id));
          }
        }
      }
    } catch (err: any) {
      showToast('Could not reach the simulator. Reload to reconnect.', 'error');
    }
  };

  useEffect(() => { loadInitialData().finally(() => setIsBooting(false)); }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    setMobileNavOpen(false);
  }, [activeTab]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  // Demo Runner Action
  const handleRunDemo = async (variant: 'buggy' | 'golden') => {
    setDemoLoading(true);
    try {
      const run = await api.runDemo({ variant, max_tests: 8, use_llm: true });
      setCurrentRun(run);

      // Refresh stats & firmwares
      const [s, fwList] = await Promise.all([api.getDashboard(), api.listFirmware()]);
      setStats(s);
      setFirmwares(fwList);

      const fw = fwList.find(f => f.id === run.firmware_id) || fwList[0];
      setSelectedFirmware(fw);

      // Load analysis and suite for the run
      const [analyses, suite] = await Promise.all([
        api.getFirmwareAnalyses(fw.id),
        api.getTestSuite(run.suite_id),
      ]);
      if (analyses.length > 0) setCurrentAnalysis(analyses[0]);
      setCurrentSuite(suite);

      showToast(`Demo complete · ${run.passed} of ${run.total} tests passed`);
      setActiveTab('runner');
      return run;
    } catch (err: any) {
      showToast(err.message || 'Demo run failed', 'error');
      return null;
    } finally {
      setDemoLoading(false);
    }
  };

  const handleRunAiDebugDemo = async () => {
    setDemoLoading(true);
    try {
      const fw = await api.uploadFirmwareText({
        filename: SAMPLE_BUGGY_FILENAME,
        source_code: SAMPLE_BUGGY_SOURCE,
        notes: 'Built-in faulty sample for debugger demo',
      });
      setSelectedFirmware(fw);
      setFirmwares(prev => [fw, ...prev.filter(item => item.id !== fw.id)]);

      const analysis = await api.analyzeFirmware(fw.id, true);
      setCurrentAnalysis(analysis);

      const suite = await api.generateTests({
        firmware_id: fw.id,
        analysis_id: analysis.id,
        max_tests: 8,
        focus: 'boundary and safety defects',
        use_llm: true,
      });
      setCurrentSuite(suite);

      const run = await api.runTestSuite({
        suite_id: suite.id,
        auto_analyze_failures: true,
      });
      const analyses = run.failed + run.errored > 0
        ? await api.analyzeFailures(run.id, false)
        : [];
      setCurrentRun(attachAnalysesToRun(run, analyses));

      const [s, fwList] = await Promise.all([api.getDashboard(), api.listFirmware()]);
      setStats(s);
      setFirmwares(fwList);
      setActiveTab('failures');
      showToast(`Debugger demo completed with ${run.failed + run.errored} defect(s).`, run.pass_rate === 100 ? 'success' : 'error');
    } catch (err: any) {
      showToast(err.message || 'Debugger demo failed', 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const attachAnalysesToRun = (run: TestRun, analyses: FailureAnalysis[]): TestRun => {
    const byResultId = new Map(analyses.map(analysis => [analysis.result_id, analysis]));
    return {
      ...run,
      results: run.results.map(result => ({
        ...result,
        failure_analysis: byResultId.get(result.id) || result.failure_analysis || null,
      })),
    };
  };

  const handleAnalyzeCurrentFailures = async () => {
    if (!currentRun) {
      await handleRunAiDebugDemo();
      return;
    }

    const defectCount = currentRun.failed + currentRun.errored;
    if (defectCount === 0) {
      showToast('No failed tests to debug. Run the buggy demo to create a failure.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const analyses = await api.analyzeFailures(currentRun.id, true);
      const latestRun = await api.getTestRun(currentRun.id);
      setCurrentRun(attachAnalysesToRun(latestRun, analyses));
      setActiveTab('failures');
      showToast(`Debugger generated ${analyses.length} failure analysis record(s).`);
    } catch (err: any) {
      showToast(err.message || 'AI debugger analysis failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Upload Handlers
  const handleUploadText = async (payload: { filename: string; source_code: string; notes?: string }) => {
    const fw = await api.uploadFirmwareText(payload);
    setFirmwares(prev => [fw, ...prev.filter(item => item.id !== fw.id)]);
    setSelectedFirmware(fw);
    showToast(`Uploaded ${fw.filename}`);
    return fw;
  };

  const handleUploadFile = async (file: File) => {
    const fw = await api.uploadFirmwareFile(file);
    setFirmwares(prev => [fw, ...prev.filter(item => item.id !== fw.id)]);
    setSelectedFirmware(fw);
    showToast(`Uploaded ${fw.filename}`);
    return fw;
  };

  const handleDeleteFirmware = async (id: string) => {
    await api.deleteFirmware(id);
    setFirmwares(prev => prev.filter(f => f.id !== id));
    if (selectedFirmware?.id === id) {
      setSelectedFirmware(null);
      setCurrentAnalysis(null); setCurrentSuite(null); setCurrentRun(null);
    }
    setStats(await api.getDashboard());
    showToast('Firmware deleted.');
  };

  // Static Analysis Action
  const handleAnalyze = async (firmwareId: string) => {
    setIsLoading(true);
    try {
      const result = await api.analyzeFirmware(firmwareId, true);
      setCurrentAnalysis(result);
      const fw = await api.getFirmware(firmwareId);
      setCurrentSuite(null);
      setCurrentRun(null);
      setStats(await api.getDashboard());
      if (fw) setSelectedFirmware(fw);
      setActiveTab('analysis');
      showToast('Static analysis completed.');
    } catch (err: any) {
      showToast(err.message || 'Analysis failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Test Generation Action
  const handleGenerateTests = async (params: { max_tests: number; focus: string; use_llm: boolean }) => {
    if (!selectedFirmware) return;
    setIsLoading(true);
    try {
      const suite = await api.generateTests({
        firmware_id: selectedFirmware.id,
        analysis_id: currentAnalysis?.id,
        max_tests: params.max_tests,
        focus: params.focus,
        use_llm: params.use_llm,
      });
      setCurrentSuite(suite);
      setCurrentRun(null);
      setStats(await api.getDashboard());
      showToast(`Synthesized ${suite.cases.length} test scenarios.`);
    } catch (err: any) {
      showToast(err.message || 'Test generation failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Run Test Suite Action
  const handleRunSuite = async (suiteId: string) => {
    setIsLoading(true);
    try {
      const run = await api.runTestSuite({ suite_id: suiteId, auto_analyze_failures: true });
      setCurrentRun(run);
      setCurrentSuite(await api.getTestSuite(run.suite_id));
      const s = await api.getDashboard();
      setStats(s);
      setActiveTab('runner');
      showToast(`Executed ${run.total} tests in ${run.duration_ms}ms.`);
    } catch (err: any) {
      showToast(err.message || 'Test execution failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Select Run from History
  const handleSelectRun = async (runId: string) => {
    try {
      const run = await api.getTestRun(runId);
      const [fw, suite, analyses] = await Promise.all([
        api.getFirmware(run.firmware_id), api.getTestSuite(run.suite_id), api.getFirmwareAnalyses(run.firmware_id)
      ]);
      setSelectedFirmware(fw);
      setCurrentSuite(suite);
      setCurrentAnalysis(analyses.find(a=>a.id===suite.analysis_id) || analyses[0] || null);
      setCurrentRun(run);
      setActiveTab('runner');
    } catch (err: any) {
      showToast(err.message || 'Could not fetch run', 'error');
    }
  };

  // Only verify edits when each suggested line still matches the tested source.
  const patchedSketch = () => {
    if (!hosted || !currentRun || !selectedFirmware?.source_code || currentRun.errored || !currentRun.failed) return;
    const lines = selectedFirmware.source_code.split('\n');
    const edits = new Map<number,string>();
    for (const result of currentRun.results.filter(r => r.status === 'FAIL')) {
      const fix = result.failure_analysis;
      if (!fix?.fix_diff || fix.suspect_lines.length !== 1) return;
      const index = fix.suspect_lines[0] - 1;
      if (lines[index]?.trim() !== fix.code_snippet.trim()) return;
      const indent = lines[index].match(/^\s*/)?.[0] || '';
      edits.set(index, indent + fix.suggested_fix.trim());
    }
    edits.forEach((value, index) => {lines[index] = value;});
    return lines.join('\n');
  };

  const handleVerify = async () => {
    const source = patchedSketch();
    if (!source || !selectedFirmware || !currentRun) return;
    setIsLoading(true);
    try {
      const filename = selectedFirmware.filename.replace(/(\.[^.]+)?$/, '_patched$1');
      const fw = await api.uploadFirmwareText({filename, source_code:source});
      const suite = await api.generateTests({firmware_id:fw.id, max_tests:currentRun.total, use_llm:false});
      const verified = await api.runTestSuite({suite_id:suite.id});
      setFirmwares(await api.listFirmware());
      setStats(await api.getDashboard());
      await handleSelectRun(verified.id);
      showToast(`Patched copy · ${verified.passed} of ${verified.total} checks passed`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not test the copy', 'error');
    } finally { setIsLoading(false); }
  };

  const defectCount = currentRun ? currentRun.failed + currentRun.errored : 0;

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group:'Workspace' },
    { id: 'upload', label: 'Firmware', icon: FileCode },
    { id: 'analysis', label: 'Code analysis', icon: ScanSearch, group:'Testing' },
    { id: 'testgen', label: 'Test scenarios', icon: ListChecks },
    { id: 'runner', label: 'Simulator', icon: Activity },
    { id: 'circuit', label: 'Visual bench', icon: CircuitBoard },
    { id: 'failures', label: 'Debugger', icon: Bug, group:'Results' },
    { id: 'reports', label: 'Reports', icon: FileCheck },
  ];

  const handleNavigate = (tab:string) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };
  const repo = 'https://github.com/siuuuuurya/FirmAI';
  const missing = !isBooting && (
    (activeTab === 'analysis' && !currentAnalysis) ||
    (activeTab === 'testgen' && !selectedFirmware) ||
    (['runner','reports'].includes(activeTab) && !currentRun)
  );
  return (
    <div className={`platform-shell ${sidebarExpanded ? '' : 'compact'} ${mobileNavOpen ? 'open' : ''}`}>
      {mobileNavOpen && <button className="veil" aria-label="Close navigation" onClick={()=>setMobileNavOpen(false)} />}
      <aside className="rail">
        <button className="wordmark" onClick={()=>handleNavigate('dashboard')} aria-label="FirmAI dashboard">
          <img src="/favicon.svg" alt=""/><span>FirmAI</span>
        </button>
        <nav aria-label="Workspace">
          {navItems.map(({id,label,group,icon: Icon})=><React.Fragment key={id}>
            {group && <h3>{group}</h3>}
            <button title={label} aria-label={label} aria-current={activeTab===id?'page':undefined}
              onClick={()=>handleNavigate(id)}>
              <Icon size={18}/><span>{label}</span>
              {id==='failures' && defectCount>0 && <b>{defectCount}</b>}
            </button>
          </React.Fragment>)}
        </nav>
        <div className="rail-end">
          <a href={repo+'#readme'} target="_blank" rel="noreferrer" title="Documentation"><BookOpen size={17}/><span>Documentation</span></a>
          <div title="Simulation engine"><Cpu size={19}/><span>{health?.llm_enabled ? health.llm_model : 'Deterministic'}<small>{hosted?'Virtual MCU':'Local engine'}</small></span></div>
        </div>
      </aside>
      <div className="surface">
        <header className="console-header">
          <button className="desktop-menu" aria-label="Toggle sidebar" onClick={()=>setSidebarExpanded(v=>!v)}><PanelLeft size={18}/></button>
          <button className="mobile-menu" aria-label="Open navigation" onClick={()=>setMobileNavOpen(true)}><Menu size={20}/></button>
          <span className="trail">Workspace <ChevronRight size={14}/></span>
          <strong>{navItems.find(n=>n.id===activeTab)?.label}</strong>
          <span className={health?'online':'offline'}><i/>{health?'System online':isBooting?'Connecting':'Offline'}</span>
          <a href={repo} target="_blank" rel="noreferrer" aria-label="GitHub repository"><Github size={17}/><span>GitHub</span></a>
        </header>
        <main className="platform-workspace">
        {missing && <section className="welcome-empty">
          <Cpu size={36}/><h2>{activeTab==='analysis'||activeTab==='testgen'?'Choose firmware to analyze':'Run a simulation first'}</h2>
          <p>Open a sketch or run the cooling fan demo to explore its test results.</p>
          <button className="primary" onClick={()=>handleNavigate('upload')}>Open firmware</button>
          <button className="secondary" disabled={demoLoading} onClick={()=>handleRunDemo('buggy')}>{demoLoading?'Running…':'Run demo'}</button>
        </section>}
        {!missing && <>
        {activeTab === 'dashboard' && (
          <Dashboard
            stats={stats}
            firmwares={firmwares}
            loading={isBooting}
            health={health}
            isLoading={isLoading}
            onRunDemo={handleRunDemo}
            onNavigateTab={setActiveTab}
            onSelectRun={handleSelectRun}
            demoLoading={demoLoading}
          />
        )}

        {activeTab === 'upload' && (
          <FirmwareUpload
            firmwares={firmwares}
            onUploadText={handleUploadText}
            onUploadFile={handleUploadFile}
            onSelectFirmware={fw => {
              setSelectedFirmware(fw);
              setCurrentRun(null); setCurrentSuite(null); setCurrentAnalysis(null);
              api.getFirmwareAnalyses(fw.id).then(a => {
                if (a.length > 0) setCurrentAnalysis(a[0]);
              });
            }}
            onDeleteFirmware={handleDeleteFirmware}
            onAnalyze={handleAnalyze}
            selectedFirmwareId={selectedFirmware?.id}
          />
        )}

        {activeTab === 'analysis' && (
          <AnalysisView
            analysis={currentAnalysis}
            firmware={selectedFirmware}
            onProceedToTestGen={() => setActiveTab('testgen')}
            isLoading={isLoading}
          />
        )}

        {activeTab === 'testgen' && (
          <TestGenerator
            llmAvailable={!!health?.llm_enabled}
            suite={currentSuite}
            firmware={selectedFirmware}
            onGenerate={handleGenerateTests}
            onRunSuite={handleRunSuite}
            isLoading={isLoading}
            isRunning={isLoading}
          />
        )}

        {activeTab === 'runner' && (
          <ExecutionRunner
            currentRun={currentRun}
            currentSuite={currentSuite}
            firmware={selectedFirmware}
            analysis={currentAnalysis}
            onNavigateToFailures={() => setActiveTab('failures')}
            onRerun={() => currentSuite && handleRunSuite(currentSuite.id)}
            isRunning={isLoading || demoLoading}
          />
        )}

        {activeTab === 'circuit' && (
          <VisualCircuitSimulator
            firmware={selectedFirmware}
            analysis={currentAnalysis}
            currentRun={currentRun}
            currentSuite={currentSuite}
            onNavigateToFailures={() => setActiveTab('failures')}
            onNavigateToTestGen={() => setActiveTab('testgen')}
          />
        )}

        {activeTab === 'failures' && (
          <FailureInsights
            currentRun={currentRun}
            health={health}
            isRunning={isLoading || demoLoading}
            onVerify={patchedSketch() ? handleVerify : undefined}
            onRunDebugDemo={handleRunAiDebugDemo}
            onAnalyzeCurrentFailures={handleAnalyzeCurrentFailures}
            onNavigateToReports={() => setActiveTab('reports')}
          />
        )}

        {activeTab === 'reports' && <Reports currentRun={currentRun} />}
        </>}
        </main>
      </div>

      {toastMessage && (
        <div
          role="status" onClick={()=>setToastMessage(null)} className={`platform-toast ${
            toastMessage.type === 'success'
              ? 'is-success'
              : 'is-error'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}
    </div>
  );
};
