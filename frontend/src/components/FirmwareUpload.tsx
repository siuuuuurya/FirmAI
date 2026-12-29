import { useRef, useState } from 'react';
import { ArrowRight, FileCode2, Trash2, Upload, Loader2 } from 'lucide-react';
import { api, hosted } from '../api';
import { FIRMWARE_PRESETS, SAMPLE_BUGGY_FILENAME, SAMPLE_BUGGY_SOURCE } from '../sampleFirmware';
import type { Firmware } from '../types';

interface Props {
  firmwares: Firmware[];
  onUploadText: (payload: { filename: string; source_code: string; notes?: string }) => Promise<Firmware>;
  onDeleteFirmware: (id: string) => Promise<void>;
  onAnalyze: (firmwareId: string) => Promise<void>;
  selectedFirmwareId?: string;
}

export function FirmwareUpload({firmwares,onUploadText,onDeleteFirmware,onAnalyze,selectedFirmwareId}:Props) {
  const selected = firmwares.find(f => f.id === selectedFirmwareId && f.source_code);
  const [filename,setFilename] = useState(selected?.filename || SAMPLE_BUGGY_FILENAME);
  const [code,setCode] = useState(selected?.source_code || SAMPLE_BUGGY_SOURCE);
  const [busy,setBusy] = useState(false);
  const [drag,setDrag] = useState(false);
  const [error,setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const lines = useRef<HTMLPreElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const lineCount = code.split('\n').length;
  const saved = firmwares.filter(f=>f.origin!=='example');

  function open(name:string, text:string) {
    setFilename(name);
    setCode(text);
    setError('');
    if(editor.current) editor.current.scrollTop = editor.current.scrollLeft = 0;
  }
  async function read(file?:File) {
    if (!file) return;
    if (hosted && file.size>24000) return setError('Hosted sketches can be up to 24 KB.');
    try { open(file.name,await file.text()); }
    catch { setError('Could not read this file.'); }
  }
  async function analyze() {
    setBusy(true);
    setError('');
    try {
      const fw = await onUploadText({filename:filename.trim() || 'firmware.ino',source_code:code});
      await onAnalyze(fw.id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to analyze sketch.'); }
    finally {setBusy(false);}
  }

  return <div className="page-fade">
    <div className="view-title">
      <div><h1>Firmware</h1><p>Open a file, drop it into the editor or try an example.</p></div>
      <div className="actions">
        <input ref={picker} hidden type="file" accept=".ino,.cpp,.c,.h" onChange={e=>{read(e.target.files?.[0]);e.target.value=''}}/>
        <button className="secondary" onClick={()=>picker.current?.click()}><Upload size={14}/>Choose file</button>
        <button className="primary" onClick={analyze} disabled={busy||!code.trim()}>{busy?<Loader2 className="animate-spin" size={15}/>:null}Analyze firmware <ArrowRight size={14}/></button>
      </div>
    </div>
    {error && <p role="alert" className="FAIL mb-4">{error}</p>}
    <div className="source-layout">
      <div className={`source panel ${drag?'dragging':''}`} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
        onDrop={e=>{e.preventDefault();setDrag(false);read(e.dataTransfer.files[0])}}>
        <label><FileCode2 size={16}/><input aria-label="File name" value={filename} onChange={e=>setFilename(e.target.value)}/><small>C / C++</small></label>
        <div className="editor">
          <pre ref={lines} aria-hidden="true">{Array.from({length:lineCount},(_,i)=>i+1).join('\n')}</pre>
          <textarea ref={editor} wrap="off" spellCheck={false} aria-label="Firmware source" value={code} onChange={e=>setCode(e.target.value)}
            onScroll={e=>{if(lines.current)lines.current.scrollTop=e.currentTarget.scrollTop}}/>
        </div>
        <footer>{lineCount} lines · {new Blob([code]).size.toLocaleString()} bytes</footer>
      </div>
      <aside className="source-side">
        <div className="panel">
          <h2>Example sketches</h2>
          {FIRMWARE_PRESETS.map(p=><button key={p.id} className="sketch" aria-pressed={p.code===code && p.filename===filename} onClick={()=>open(p.filename,p.code)}>
            <span>{p.filename}</span>
            <small>{p.name} · {p.variant==='buggy'?'Faulty':'Fixed'}</small>
          </button>)}
        </div>
        {saved.length>0 && <div className="panel library">
          <h2>Saved sketches</h2>
          {saved.map(f=><div key={f.id}>
            <button className="sketch" onClick={async()=>{
              try {open(f.filename, f.source_code || (await api.getFirmware(f.id)).source_code || '')}
              catch {setError('Could not open sketch.')}
            }}>{f.filename}</button>
            <button aria-label={'Delete '+f.filename} onClick={async()=>{
              if(!confirm('Remove this sketch and its run history?')) return;
              try {await onDeleteFirmware(f.id)} catch {setError('Could not remove sketch.')}
            }}><Trash2 size={14}/></button>
          </div>)}
        </div>}
        <p>{hosted?'The simulator processes your sketch on the server. This tab stores your history. Use the local runner for private code or full C++ support.':'Only run trusted firmware on your local machine.'}</p>
      </aside>
    </div>
  </div>;
}
