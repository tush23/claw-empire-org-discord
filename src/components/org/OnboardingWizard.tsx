import { useState, useRef, useEffect } from 'react'
import { FolderOpen, Search, Wrench, Plug, CheckCircle2, AlertTriangle, Info, ChevronRight, Loader2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import * as orgApi from '../../api/org'
import type { ScanResult } from '../../api/org'

type Step = 'connect' | 'review' | 'scaffold'

interface Props {
  open: boolean
  onConnected: () => void
}

export function OnboardingWizard({ open, onConnected }: Props) {
  const [step, setStep] = useState<Step>('connect')
  const [orgPath, setOrgPath] = useState('')
  const [scanning, setScanning] = useState(false)
  const [scaffolding, setScaffolding] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [scanResult, setScanResult] = useState<ScanResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scaffoldDone, setScaffoldDone] = useState(false)
  
  const folderInputRef = useRef<HTMLInputElement>(null)

  // Properly set webkitdirectory attribute after mount
  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '')
    }
  }, [])

  if (!open) return null

  async function handleScan() {
    if (!orgPath.trim()) return
    setScanning(true)
    setError(null)
    try {
      const r = await orgApi.scanOrg(orgPath.trim())
      setScanResult(r)
      setStep('review')
    } catch (e: any) {
      setError(e.message)
    } finally {
      setScanning(false)
    }
  }

  async function handleScaffold() {
    setScaffolding(true)
    setError(null)
    try {
      const r = await orgApi.scaffoldOrg(orgPath.trim())
      if (r.success) {
        setScaffoldDone(true)
        const re = await orgApi.scanOrg(orgPath.trim())
        setScanResult(re)
        setStep('review')
      } else {
        setError(r.error ?? 'Scaffold failed')
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setScaffolding(false)
    }
  }

  async function handleInitialize() {
    setInitializing(true)
    setError(null)
    try {
      const r = await orgApi.initializeOrg(orgPath.trim())
      if (r.success) {
        onConnected()
      } else {
        setError(r.error ?? 'Initialization failed')
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setInitializing(false)
    }
  }

  const needsScaffold = !!(scanResult && !scanResult.isValid)
  const canInitialize = !!(scanResult?.isValid)

  function handleFolderSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.currentTarget.files
    if (!files || files.length === 0) return
    
    // Try to get the relative path from first file
    const firstFile = files[0]
    const webkitPath = (firstFile as any).webkitRelativePath || ''
    
    if (webkitPath) {
      // Extract folder name that was selected for reference
      const folderName = webkitPath.split('/')[0]
      // Show folder name as hint, but user should provide full absolute path
      setOrgPath(folderName)
      console.log(`📁 Selected folder: ${folderName} — Please provide the absolute path in the field above`)
    }
    
    // Reset the input so selecting the same folder works again
    if (folderInputRef.current) {
      folderInputRef.current.value = ''
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-6 pb-4 border-b border-border">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
              <Plug className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Connect Organization Folder</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Link a local folder to AION as your org structure</p>
            </div>
          </div>

          {/* Step dots */}
          <div className="flex items-center gap-2">
            {(['connect', 'review', 'initialize'] as const).map((s, i) => {
              const done = (step === 'review' && i === 0) || (step === 'scaffold' && i === 0)
              const active = step === s || (step === 'scaffold' && s === 'review') || (step === 'review' && s === 'review')
              return (
                <div key={s} className="flex items-center gap-2">
                  <div className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black border-2 transition-all ${
                    done ? 'bg-primary/20 border-primary/40 text-primary'
                    : active ? 'bg-primary border-primary text-foreground'
                    : 'bg-muted border-border text-muted-foreground'
                  }`}>
                    {done ? <CheckCircle2 className="w-3 h-3" /> : i + 1}
                  </div>
                  <span className={`text-[10px] font-semibold uppercase tracking-wider ${active ? 'text-foreground' : 'text-muted-foreground'}`}>
                    {s === 'connect' ? 'Connect' : s === 'review' ? 'Review' : 'Initialize'}
                  </span>
                  {i < 2 && <ChevronRight className="w-3 h-3 text-muted-foreground/40" />}
                </div>
              )
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Step 1: Connect */}
          {step === 'connect' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-sm text-foreground/80 space-y-2">
                <div className="flex gap-2">
                  <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <p>Paste the absolute path to a folder containing your org's <code className="font-mono text-xs bg-muted px-1 rounded">.agents/skills/</code> directory. AION will scan for departments, agents, and knowledge docs.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Organization Root Folder</label>
                <p className="text-xs text-muted-foreground/70 mb-3 p-2 rounded-lg bg-muted/30 border border-border/50">
                  💡 <strong>How to get absolute path on Mac:</strong> Open Finder → Right-click your folder → Hold Option key → Click "Copy as Pathname" → Paste into field below
                </p>
                <div className="flex gap-2">
                  <input
                    ref={folderInputRef}
                    type="file"
                    onChange={handleFolderSelect}
                    className="hidden"
                  />
                  <Button 
                    onClick={() => folderInputRef.current?.click()} 
                    variant="outline" 
                    size="md"
                  >
                    <FolderOpen className="w-4 h-4 mr-2" />
                    Browse
                  </Button>
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={orgPath}
                      onChange={e => setOrgPath(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleScan() }}
                      placeholder="/Users/you/my-org"
                      className="w-full px-3 h-10 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <Button onClick={handleScan} disabled={!orgPath.trim() || scanning} size="md">
                    {scanning ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Search className="w-4 h-4 mr-1" />}
                    {scanning ? 'Scanning...' : 'Scan'}
                  </Button>
                </div>
              </div>

              {error && (
                <div className="flex gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  {error}
                </div>
              )}
            </div>
          )}

          {/* Step 2: Review + optional Scaffold */}
          {(step === 'review' || step === 'scaffold') && scanResult && (
            <div className="space-y-4">
              {/* Validity status */}
              <div className={`flex items-center gap-3 p-3 rounded-xl border ${
                scanResult.isValid
                  ? 'bg-primary/10 border-primary/20 text-primary'
                  : 'bg-amber-500/10 border-amber-500/20 text-amber-500'
              }`}>
                {scanResult.isValid
                  ? <CheckCircle2 className="w-5 h-5 shrink-0" />
                  : <AlertTriangle className="w-5 h-5 shrink-0" />
                }
                <span className="text-sm font-bold">
                  {scanResult.isValid
                    ? `Valid AION org detected${scaffoldDone ? ' (scaffolded)' : ''}`
                    : `Structure incomplete — ${scanResult.missingRequired.length} required item(s) missing`
                  }
                </span>
                {scanResult.orgJson?.name && (
                  <Badge variant="primary" className="ml-auto">{scanResult.orgJson.name}</Badge>
                )}
              </div>

              {/* Discovery report */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">Departments</div>
                  <div className="text-2xl font-black text-foreground">{scanResult.departments.length}</div>
                  {scanResult.departments.slice(0, 4).map(d => (
                    <div key={d.slug} className="text-xs text-muted-foreground">{d.name} ({d.agentCount} agent{d.agentCount !== 1 ? 's' : ''})</div>
                  ))}
                </div>
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">Agents</div>
                  <div className="text-2xl font-black text-foreground">{scanResult.agents.length}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {scanResult.knowledgeFiles.length} knowledge file{scanResult.knowledgeFiles.length !== 1 ? 's' : ''}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {scanResult.projects.length} project folder{scanResult.projects.length !== 1 ? 's' : ''}
                  </div>
                </div>
              </div>

              {/* Warnings */}
              {scanResult.warnings.length > 0 && (
                <div className="space-y-1">
                  {scanResult.warnings.map((w, i) => (
                    <div key={i} className="flex gap-2 text-xs text-amber-500">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {w}
                    </div>
                  ))}
                </div>
              )}

              {/* Scaffold CTA */}
              {needsScaffold && !scaffoldDone && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                  <p className="text-sm text-foreground/80">
                    Your folder is missing required AION structure. Scaffold will create the standard template files without touching existing files.
                  </p>
                  <Button onClick={handleScaffold} disabled={scaffolding} variant="outline" size="sm">
                    {scaffolding ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Wrench className="w-4 h-4 mr-1" />}
                    {scaffolding ? 'Scaffolding...' : 'Create Standard Structure'}
                  </Button>
                </div>
              )}

              {error && (
                <div className="flex gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between p-4 pt-4 border-t border-border">
          {step !== 'connect' ? (
            <Button variant="ghost" size="sm" onClick={() => { setStep('connect'); setScanResult(null); setError(null) }}>
              ← Back
            </Button>
          ) : <div />}

          <div className="flex gap-2">
            {(step === 'review' || step === 'scaffold') && canInitialize && (
              <Button onClick={handleInitialize} disabled={initializing} size="md">
                {initializing ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plug className="w-4 h-4 mr-1" />}
                {initializing ? 'Connecting...' : 'Connect to AION'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
