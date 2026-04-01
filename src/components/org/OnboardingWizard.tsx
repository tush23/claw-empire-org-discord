import { useState, useRef, useEffect } from 'react'
import { FolderOpen, Search, Wrench, Plug, CheckCircle2, AlertTriangle, Info, ChevronRight, Loader2, Building2, Target, Briefcase } from 'lucide-react'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import * as orgApi from '../../api/org'
import * as authApi from '../../api/auth'
import type { ScanResult } from '../../api/org'
import type { Org } from '../../types'

type Step = 'identity' | 'connect' | 'review' | 'scaffold'

interface Props {
  open: boolean
  onConnected: () => void
  existingOrg?: Org
}

export function OnboardingWizard({ open, onConnected, existingOrg }: Props) {
  const [step, setStep] = useState<Step>(existingOrg ? 'connect' : 'identity')

  // Identity Step States
  const [orgName, setOrgName] = useState(existingOrg?.name ?? '')
  const [orgTagline, setOrgTagline] = useState(existingOrg?.tagline ?? '')
  const [orgIndustry, setOrgIndustry] = useState('')
  const [orgGoal, setOrgGoal] = useState('')

  // Connection Step States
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
      // 1. Create Org in Meta DB only if one doesn't already exist
      if (!existingOrg) {
        await authApi.createOrg({
          name: orgName,
          tagline: orgTagline
        })
      }

      // 2. Initialize Data from Folder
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
    
    const firstFile = files[0]
    const webkitPath = (firstFile as any).webkitRelativePath || ''
    
    if (webkitPath) {
      const folderName = webkitPath.split('/')[0]
      setOrgPath(folderName)
    }
    
    if (folderInputRef.current) {
      folderInputRef.current.value = ''
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 font-sans">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-6 pb-4 border-b border-border">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
              {step === 'identity' ? <Building2 className="w-5 h-5 text-primary" /> : <Plug className="w-5 h-5 text-primary" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                {step === 'identity' ? 'Define Organization' : 'Connect Folder'}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {step === 'identity' ? 'Tell us about your company and goals' : 'Link a local folder to AION as your org structure'}
              </p>
            </div>
          </div>

          {/* Step dots */}
          <div className="flex items-center gap-2">
            {(['identity', 'connect', 'review', 'initialize'] as const).map((s, i) => {
              const steps = ['identity', 'connect', 'review', 'initialize']
              const currentIndex = steps.indexOf(step === 'scaffold' ? 'review' : step)
              const done = i < currentIndex
              const active = i === currentIndex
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
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </span>
                  {i < 3 && <ChevronRight className="w-3 h-3 text-muted-foreground/40" />}
                </div>
              )
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Step 0: Identity */}
          {step === 'identity' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                    <Building2 className="w-3 h-3" /> Organization Name
                  </label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={e => setOrgName(e.target.value)}
                    placeholder="e.g. Stark Industries"
                    className="w-full px-3 h-10 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                    <Briefcase className="w-3 h-3" /> Industry
                  </label>
                  <select
                    value={orgIndustry}
                    onChange={e => setOrgIndustry(e.target.value)}
                    className="w-full px-3 h-10 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    <option value="">Select Industry...</option>
                    <option value="software">Software & Tech</option>
                    <option value="legal">Legal Services</option>
                    <option value="marketing">Marketing & Growth</option>
                    <option value="research">Data & Research</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Target className="w-3 h-3" /> Core Goal / Mission
                </label>
                <textarea
                  value={orgGoal}
                  onChange={e => setOrgGoal(e.target.value)}
                  placeholder="What are your agents trying to achieve?"
                  className="w-full px-3 py-2 min-h-[80px] rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tagline</label>
                <input
                  type="text"
                  value={orgTagline}
                  onChange={e => setOrgTagline(e.target.value)}
                  placeholder="A short motto for your office"
                  className="w-full px-3 h-10 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>
          )}

          {/* Step 1: Connect */}
          {step === 'connect' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-sm text-foreground/80 space-y-2">
                <div className="flex gap-2">
                  <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <p>Paste the absolute path to a folder where AION will store its agents and code. This folder will be isolated to <strong>{orgName}</strong>.</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Organization Root Folder</label>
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
                    ? `Valid AION structure detected`
                    : `Structure incomplete — ${scanResult.missingRequired.length} required item(s) missing`
                  }
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">Departments</div>
                  <div className="text-2xl font-black text-foreground">{scanResult.departments.length}</div>
                </div>
                <div className="p-3 rounded-xl bg-muted/40 border border-border">
                  <div className="text-[10px] font-black uppercase tracking-wider text-muted-foreground mb-1">Agents</div>
                  <div className="text-2xl font-black text-foreground">{scanResult.agents.length}</div>
                </div>
              </div>

              {needsScaffold && !scaffoldDone && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                  <p className="text-sm text-foreground/80">
                    Your folder is missing required AION structure. Scaffold will create the standard template files.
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
        <div className="flex items-center justify-between p-4 pt-4 border-t border-border bg-muted/10">
          <Button
            variant="ghost"
            size="sm"
            disabled={step === 'identity' || (!!existingOrg && step === 'connect')}
            onClick={() => {
              if (step === 'connect') setStep('identity')
              else if (step === 'review') setStep('connect')
              setError(null)
            }}
          >
            ← Back
          </Button>

          <div className="flex gap-2">
            {step === 'identity' && (
              <Button onClick={() => setStep('connect')} disabled={!orgName.trim()} size="md">
                Continue <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            )}
            {(step === 'review' || step === 'scaffold') && canInitialize && (
              <Button onClick={handleInitialize} disabled={initializing} size="md">
                {initializing ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plug className="w-4 h-4 mr-1" />}
                {initializing ? 'Initializing...' : 'Start AION'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
