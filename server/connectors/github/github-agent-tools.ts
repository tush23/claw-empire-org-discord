// server/connectors/github/github-agent-tools.ts
import type { GitHubConnector } from './github-connector.js'
import { connectorRegistry } from '../registry.js'

export function buildGitHubTools(_agentId: string) {
  function getConnector(): GitHubConnector {
    if (!connectorRegistry.isConnected('github' as any)) {
      throw new Error('GitHub connector not connected')
    }
    return connectorRegistry.get('github' as any) as unknown as GitHubConnector
  }

  return {
    async list_repos(params: { owner: string }) {
      return getConnector().listRepos(params.owner)
    },
    async list_issues(params: { owner: string; repo: string; state?: string }) {
      return getConnector().listIssues(params.owner, params.repo, params.state)
    },
    async list_prs(params: { owner: string; repo: string; state?: string }) {
      return getConnector().listPRs(params.owner, params.repo, params.state)
    },
    async create_issue(params: { owner: string; repo: string; title: string; body: string; labels?: string[] }) {
      return getConnector().createIssue(params.owner, params.repo, params.title, params.body, params.labels)
    },
  }
}
