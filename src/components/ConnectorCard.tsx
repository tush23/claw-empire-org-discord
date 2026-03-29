// src/components/ConnectorCard.tsx
import { useState, useEffect } from 'react'
import { connectorsApi, type ConnectorInfo, type ListenConfig } from '../api/connectors.js'

interface ConnectorCardProps {
  platform: 'x' | 'reddit' | 'google-sheets' | 'instagram' | 'research' | 'linkedin'
  info: ConnectorInfo
  onStatusChange: () => void
}

const PLATFORM_LABELS: Record<string, string> = {
  'x': 'X (Twitter)',
  'reddit': 'Reddit',
  'google-sheets': 'Google Sheets',
  'instagram': 'Instagram',
  'linkedin': 'LinkedIn',
  'research': 'Web Intelligence (Serper)',
}

const PLATFORM_DESCRIPTIONS: Record<string, string> = {
  'x': 'Post threads, reply to mentions, track keywords',
  'reddit': 'Post to subreddits, track mentions and keywords',
  'google-sheets': 'Read/write content calendars, brand guidelines, analytics',
  'instagram': 'Post photos and reels, track engagement',
  'linkedin': 'Post professional updates and articles',
  'research': 'Industry-wide web search and trend analysis',
}

export default function ConnectorCard({ platform, info, onStatusChange }: ConnectorCardProps) {
  const [isConnecting, setIsConnecting] = useState(false)
  const [isTesting, setIsTesting] = useState(false)
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const [testResult, setTestResult] = useState<{ status: string; errorMessage?: string } | null>(null)
  const [showConfig, setShowConfig] = useState(false)
  const [listenConfig, setListenConfig] = useState<ListenConfig | null>(null)
  const [serviceAccountJson, setServiceAccountJson] = useState('')
  const [spreadsheetUrl, setSpreadsheetUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  const isConnected = info.status === 'connected'
  const label = PLATFORM_LABELS[platform]

  useEffect(() => {
    if (isConnected && showConfig) {
      connectorsApi.getListenConfig(platform).then(setListenConfig).catch(console.error)
    }
  }, [isConnected, showConfig, platform])

  const handleStartAuth = async () => {
    setError(null)
    setIsConnecting(true)
    try {
      const { authUrl } = await connectorsApi.startAuth(platform)
      const width = 500
      const height = 700
      const left = window.screen.width / 2 - width / 2
      const top = window.screen.height / 2 - height / 2
      const popup = window.open(
        authUrl,
        `oauth-${platform}`,
        `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no`
      )

      const checkClosed = setInterval(() => {
        if (popup?.closed) {
          clearInterval(checkClosed)
          setIsConnecting(false)
          onStatusChange()
        }
      }, 500)

      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === 'connector_connected' && event.data?.platform === platform) {
          window.removeEventListener('message', handleMessage)
          clearInterval(checkClosed)
          popup?.close()
          setIsConnecting(false)
          onStatusChange()
        }
      }
      window.addEventListener('message', handleMessage)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed')
      setIsConnecting(false)
    }
  }

  const handleConnectServiceAccount = async () => {
    setError(null)
    setIsConnecting(true)
    try {
      await connectorsApi.connectServiceAccount(serviceAccountJson, spreadsheetUrl)
      setServiceAccountJson('')
      setSpreadsheetUrl('')
      onStatusChange()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed')
    } finally {
      setIsConnecting(false)
    }
  }

  const handleTest = async () => {
    setIsTesting(true)
    setTestResult(null)
    try {
      const result = await connectorsApi.test(platform)
      setTestResult(result)
    } catch (err) {
      setTestResult({ status: 'error', errorMessage: err instanceof Error ? err.message : 'Test failed' })
    } finally {
      setIsTesting(false)
    }
  }

  const handleDisconnect = async () => {
    if (!confirm(`Disconnect ${label}?`)) return
    setIsDisconnecting(true)
    try {
      await connectorsApi.disconnect(platform)
      onStatusChange()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Disconnect failed')
    } finally {
      setIsDisconnecting(false)
    }
  }

  const handleUpdateListenConfig = async (config: Partial<ListenConfig>) => {
    try {
      await connectorsApi.updateListenConfig(platform, config)
      setListenConfig(prev => prev ? { ...prev, ...config } : null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    }
  }

  return (
    <div className={`rounded-xl border p-4 transition-all ${
      isConnected
        ? 'bg-primary/5 border-primary/30'
        : 'bg-muted/30 border-border/50'
    }`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <h3 className="text-sm font-semibold text-foreground">{label}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{PLATFORM_DESCRIPTIONS[platform]}</p>
          <div className="flex items-center gap-2 mt-2">
            <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${
              isConnected
                ? 'bg-primary/20 text-primary'
                : 'bg-muted/20 text-muted-foreground'
            }`}>
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
            {info.accountHandle && (
              <span className="text-[10px] text-muted-foreground">{info.accountHandle}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!isConnected && platform === 'google-sheets' ? (
            <button
              onClick={() => setShowConfig(!showConfig)}
              className="text-xs px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground transition-colors"
            >
              {showConfig ? 'Cancel' : 'Configure'}
            </button>
          ) : !isConnected ? (
            <button
              onClick={handleStartAuth}
              disabled={isConnecting}
              className="text-xs px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 disabled:opacity-50 text-foreground transition-colors"
            >
              {isConnecting ? 'Connecting...' : 'Connect'}
            </button>
          ) : (
            <>
              <button
                onClick={handleTest}
                disabled={isTesting}
                className="text-xs px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 disabled:opacity-50 text-foreground transition-colors"
              >
                {isTesting ? 'Testing...' : 'Test'}
              </button>
              {info.capabilities?.some(c => c.startsWith('listen')) && (
                <button
                  onClick={() => setShowConfig(!showConfig)}
                  className="text-xs px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground transition-colors"
                >
                  {showConfig ? 'Hide Config' : 'Config'}
                </button>
              )}
              <button
                onClick={handleDisconnect}
                disabled={isDisconnecting}
                className="text-xs px-3 py-1.5 rounded-lg bg-destructive/80 hover:bg-destructive disabled:opacity-50 text-foreground transition-colors"
              >
                {isDisconnecting ? '...' : 'Disconnect'}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-3 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg p-2">
          {error}
        </div>
      )}

      {testResult && (
        <div className={`mt-3 text-xs border rounded-lg p-2 ${
          testResult.status === 'healthy'
            ? 'text-primary bg-primary/10 border-primary/30'
            : 'text-destructive bg-destructive/10 border-destructive/30'
        }`}>
          Test: {testResult.status}
          {testResult.errorMessage && <div className="mt-1 text-muted-foreground">{testResult.errorMessage}</div>}
        </div>
      )}

      {showConfig && isConnected && listenConfig && info.capabilities?.some(c => c.startsWith('listen')) && (
        <div className="mt-4 pt-4 border-t border-border/50 space-y-4">
          <h4 className="text-xs font-semibold text-foreground">Listening Configuration</h4>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={listenConfig.enableDMs}
                onChange={(e) => handleUpdateListenConfig({ enableDMs: e.target.checked })}
                className="rounded border-border bg-muted text-primary"
              />
              Direct Messages
            </label>
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={listenConfig.enableMentions}
                onChange={(e) => handleUpdateListenConfig({ enableMentions: e.target.checked })}
                className="rounded border-border bg-muted text-primary"
              />
              Mentions
            </label>
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={listenConfig.enableKeywords}
                onChange={(e) => handleUpdateListenConfig({ enableKeywords: e.target.checked })}
                className="rounded border-border bg-muted text-primary"
              />
              Keywords
            </label>
          </div>
          {platform === 'reddit' && (
            <div>
              <label className="block text-xs text-foreground mb-1">Subreddits (comma-separated)</label>
              <input
                type="text"
                value={listenConfig.subreddits.join(', ')}
                onChange={(e) => handleUpdateListenConfig({ subreddits: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                className="w-full text-xs px-2 py-1.5 rounded border border-border bg-muted text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
                placeholder="technology,programming"
              />
            </div>
          )}
          <div>
            <label className="block text-xs text-foreground mb-1">Keywords (comma-separated)</label>
            <input
              type="text"
              value={listenConfig.keywords.join(', ')}
              onChange={(e) => handleUpdateListenConfig({ keywords: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
              className="w-full text-xs px-2 py-1.5 rounded border border-border bg-muted text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
              placeholder="AI,automation"
            />
          </div>
          <div>
            <label className="block text-xs text-foreground mb-1">Poll Interval (ms)</label>
            <input
              type="number"
              value={listenConfig.pollIntervalMs}
              onChange={(e) => handleUpdateListenConfig({ pollIntervalMs: Number(e.target.value) })}
              className="w-full text-xs px-2 py-1.5 rounded border border-border bg-muted text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
              min={5000}
              step={5000}
            />
          </div>
        </div>
      )}

      {showConfig && !isConnected && platform === 'google-sheets' && (
        <div className="mt-4 pt-4 border-t border-border/50 space-y-3">
          <h4 className="text-xs font-semibold text-foreground">Google Sheets Service Account</h4>
          <div>
            <label className="block text-xs text-foreground mb-1">Service Account JSON</label>
            <textarea
              value={serviceAccountJson}
              onChange={(e) => setServiceAccountJson(e.target.value)}
              className="w-full text-xs px-2 py-1.5 rounded border border-border bg-muted text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50 font-mono"
              rows={4}
              placeholder='{"type":"service_account",...}'
            />
          </div>
          <div>
            <label className="block text-xs text-foreground mb-1">Spreadsheet URL</label>
            <input
              type="text"
              value={spreadsheetUrl}
              onChange={(e) => setSpreadsheetUrl(e.target.value)}
              className="w-full text-xs px-2 py-1.5 rounded border border-border bg-muted text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
              placeholder="https://docs.google.com/spreadsheets/d/..."
            />
          </div>
          <button
            onClick={handleConnectServiceAccount}
            disabled={isConnecting || !serviceAccountJson || !spreadsheetUrl}
            className="text-xs px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 disabled:opacity-50 text-foreground transition-colors"
          >
            {isConnecting ? 'Connecting...' : 'Connect'}
          </button>
        </div>
      )}
    </div>
  )
}
