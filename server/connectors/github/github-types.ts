// server/connectors/github/github-types.ts
export interface GitHubCredentials {
  accessToken: string
  owner?: string
  repo?: string
}

export interface GitHubRepo {
  id: number; name: string; full_name: string; description: string
  open_issues_count: number; stargazers_count: number
}

export interface GitHubIssue {
  id: number; number: number; title: string; state: string
  body: string; html_url: string; created_at: string; labels: Array<{ name: string }>
}

export interface GitHubPR {
  id: number; number: number; title: string; state: string
  html_url: string; created_at: string; merged_at: string | null; head: { ref: string }
}
