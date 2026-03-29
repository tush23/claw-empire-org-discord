import { post, request } from './core'

export interface OrgStatus {
  connected: boolean
  orgRoot?: string
  orgName?: string
  syncedAt?: string
  departments?: number
  agents?: number
  knowledgeFiles?: number
}

export interface ScanResult {
  isValid: boolean
  orgJson: { name: string; tagline?: string; global_prompt?: string } | null
  departments: Array<{ slug: string; name: string; agentCount: number; hasDeptJson: boolean }>
  agents: Array<{ dept: string; role: string; skillPath: string }>
  knowledgeFiles: string[]
  projects: string[]
  missingRequired: string[]
  warnings: string[]
}

export interface ScaffoldResult {
  success: boolean
  created: string[]
  skipped: string[]
  error?: string
}

export interface InitResult {
  success: boolean
  departments: number
  agents: number
  projects: number
  error?: string
}

export async function getOrgStatus(): Promise<OrgStatus> {
  return request<OrgStatus>('/api/org/status')
}

export async function scanOrg(path: string): Promise<ScanResult> {
  return post<ScanResult>('/api/org/scan', { path })
}

export async function scaffoldOrg(path: string): Promise<ScaffoldResult> {
  return post<ScaffoldResult>('/api/org/scaffold', { path })
}

export async function initializeOrg(path: string): Promise<InitResult> {
  return post<InitResult>('/api/org/initialize', { path })
}

export async function resyncOrg(): Promise<InitResult> {
  return post<InitResult>('/api/org/resync', {})
}
