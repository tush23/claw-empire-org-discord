# Claw-Empire: Project Management - Deep Analysis & Improvement Plan

## 📋 Executive Summary

**Current State:** Project management in Claw-Empire v2.0.3 has several critical gaps affecting project selection, change tracking, worktree management, and overall project lifecycle.

**Impact:** Users struggle with:
- Selecting the correct project for tasks
- Tracking changes across branches and worktrees
- Understanding project state and history
- Managing multiple concurrent projects
- Recovering from failed tasks

---

## 🔍 Critical Issues Identified

### Issue #1: **Poor Project Selection UX** ⚠️ HIGH PRIORITY

**Problem:** No intelligent project suggestion or context-aware selection

**Current Behavior:**
- Project selection is manual and error-prone
- No auto-detection based on current working directory
- No recent projects quick-access
- No project templates or favorites
- Search is basic text matching only

**Root Causes:**

1. **Limited Project Metadata** (from `base-schema.ts` lines 63-72):
```sql
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  project_path TEXT NOT NULL,
  core_goal TEXT NOT NULL,
  default_pack_key TEXT NOT NULL DEFAULT 'development',
  last_used_at INTEGER,  -- Only basic timestamp
  created_at INTEGER DEFAULT (unixepoch()*1000),
  updated_at INTEGER DEFAULT (unixepoch()*1000)
  -- ❌ NO: tags, categories, tech_stack, git_info, active_branch
  -- ❌ NO: recent_tasks, completion_rate, health_score
);
```

2. **No Project Context Intelligence:**
```typescript
// From ProjectManagerModal.tsx, lines 77-102
const loadProjects = useCallback(async (targetPage: number, keyword: string) => {
  const res = await getProjects({
    page: targetPage,
    page_size: PAGE_SIZE,
    search: keyword.trim() || undefined,  // ❌ Basic text search only
  });
  // ❌ No sorting by relevance, recent activity, or context
  // ❌ No project suggestions based on task type
});
```

3. **Missing Project Discovery:**
- No automatic detection of Git repositories on disk
- No import from GitHub/GitLab organizations
- No project health indicators
- No project relationship graph (dependencies, related projects)

**User Impact:**
```
User Story:
"I have 20 projects. When creating a task, I need to:
1. Remember which project it belongs to
2. Scroll through a paginated list
3. Search by exact name match
4. Hope I selected the right one

There's no suggestion like:
- 'You recently worked on Project X'
- 'This task type matches Project Y'
- 'Project Z has similar tasks'"
```

---

### Issue #2: **No Change Tracking Across Worktrees** ⚠️ CRITICAL

**Problem:** Changes made in worktrees are invisible until merged

**Current Worktree Flow:**
```
1. Task created → project_path: /workspace/my-app
2. Worktree created → /workspace/my-app/.climpire-worktrees/abc12345/
3. Agent makes changes in worktree
4. ❌ NO visibility of what changed
5. ❌ NO diff view before merge
6. ❌ NO conflict detection preview
7. Task completes → merge happens
8. User sees results ONLY after merge
```

**Evidence from Code:**

`worktree/lifecycle.ts` lines 125-232:
```typescript
function createWorktree(projectPath: string, taskId: string, agentName: string): string | null {
  // Creates worktree
  const worktreePath = path.join(projectPath, ".climpire-worktrees", shortId);
  
  // ❌ NO change tracking hooks
  // ❌ NO file watch system
  // ❌ NO diff generation
  // ❌ NO commit history tracking
  
  taskWorktrees.set(taskId, { 
    worktreePath, 
    branchName, 
    projectPath 
    // ❌ Missing: changedFiles, uncommittedChanges, conflicts
  });
}
```

**Missing Features:**
1. **Real-time Change Detection:**
   - No file watchers on worktree directories
   - No periodic diff checks
   - No uncommitted changes tracking

2. **Change Visualization:**
   - No diff viewer in UI
   - No changed files list
   - No line-by-line comparison
   - No syntax highlighting for diffs

3. **Pre-merge Validation:**
   - No conflict detection before merge
   - No auto-merge safety checks
   - No rollback preview

4. **Change History:**
   - No commit log per task
   - No change attribution (which agent changed what)
   - No change timeline

**Database Gaps:**
```sql
-- MISSING TABLES:

CREATE TABLE IF NOT EXISTS worktree_changes (
  -- Track changes in real-time
);

CREATE TABLE IF NOT EXISTS task_commits (
  -- Track all commits made during task execution
);

CREATE TABLE IF NOT EXISTS merge_conflicts (
  -- Track and resolve conflicts
);
```

**User Impact:**
```
User Story:
"An agent is working on a task for 30 minutes.
I want to see:
- What files have been modified?
- What's the diff so far?
- Are there any uncommitted changes?
- Will this conflict with main branch?

Currently: I see NOTHING until the task is done and merged."
```

---

### Issue #3: **Inadequate Project State Management** ⚠️ HIGH PRIORITY

**Problem:** No clear project state tracking or lifecycle management

**Missing States:**
```typescript
// Current: Projects just exist or don't exist
// Needed: Rich state machine

enum ProjectState {
  // Setup Phase
  INITIALIZING = 'initializing',      // Being set up
  CONFIGURING = 'configuring',        // Pending configuration
  
  // Active Phase  
  ACTIVE = 'active',                  // Ready for tasks
  IN_PROGRESS = 'in_progress',        // Has active tasks
  
  // Maintenance Phase
  ON_HOLD = 'on_hold',               // Temporarily paused
  MAINTENANCE = 'maintenance',        // Being maintained
  
  // End Phase
  COMPLETED = 'completed',            // All goals achieved
  ARCHIVED = 'archived',              // Long-term storage
  DEPRECATED = 'deprecated',          // No longer maintained
}
```

**Current Schema Limitations:**
```sql
-- From base-schema.ts
CREATE TABLE IF NOT EXISTS projects (
  -- ❌ NO status/state field
  -- ❌ NO health_score field
  -- ❌ NO completion_percentage field
  -- ❌ NO active_tasks_count cache
  -- ❌ NO last_commit_hash field
  -- ❌ NO last_build_status field
);
```

**Missing Project Health Metrics:**
```typescript
interface ProjectHealthMetrics {
  // Current: NOTHING
  
  // Needed:
  taskCompletionRate: number;      // % of tasks completed successfully
  averageTaskDuration: number;     // Hours per task
  failureRate: number;             // % of failed tasks
  lastActivityDate: Date;          // Last meaningful change
  branchCount: number;             // Number of active branches
  uncommittedChanges: number;      // Dirty working directory count
  testCoverage?: number;           // If tests exist
  buildStatus: 'passing' | 'failing' | 'unknown';
  securityIssues: number;          // From scans
  technicalDebt: 'low' | 'medium' | 'high';
}
```

---

### Issue #4: **No Git Integration for Change Tracking** ⚠️ CRITICAL

**Problem:** Git is used for worktrees but not for project insights

**Current Git Usage:**
```typescript
// From worktree/lifecycle.ts
// Git is ONLY used for:
1. Creating worktrees (git worktree add)
2. Creating branches (git branch)
3. Cleaning up (git worktree remove)
4. Merging (in merge.ts)

// ❌ NOT used for:
1. Viewing project history
2. Tracking who changed what
3. Blame information
4. Branch comparisons
5. Commit statistics
6. File history
7. Tag management
8. Remote synchronization status
```

**Missing Git Integration Features:**

1. **Project History View:**
```typescript
// Should show:
interface GitHistory {
  commits: Array<{
    hash: string;
    author: string;        // Which agent
    date: Date;
    message: string;
    taskId?: string;       // Link to task
    filesChanged: number;
    additions: number;
    deletions: number;
  }>;
  branches: Array<{
    name: string;
    lastCommit: Date;
    ahead: number;         // Commits ahead of main
    behind: number;        // Commits behind main
    associatedTasks: string[];
  }>;
}
```

2. **File-Level Tracking:**
```typescript
interface FileChangeHistory {
  path: string;
  changes: Array<{
    taskId: string;
    agentId: string;
    timestamp: Date;
    changeType: 'added' | 'modified' | 'deleted' | 'renamed';
    linesAdded: number;
    linesRemoved: number;
  }>;
}
```

3. **Blame/Attribution:**
```typescript
interface CodeAttribution {
  file: string;
  lines: Array<{
    lineNumber: number;
    content: string;
    lastModifiedBy: string;  // Agent name
    taskId: string;
    timestamp: Date;
  }>;
}
```

---

### Issue #5: **Poor Multi-Project Task Management** ⚠️ HIGH PRIORITY

**Problem:** Hard to manage tasks across multiple projects

**Current Limitations:**

1. **No Cross-Project View:**
```typescript
// From projects.ts API
app.get("/api/projects/:id", (req, res) => {
  // Returns tasks for ONE project only
  const tasks = db.prepare(`
    SELECT * FROM tasks 
    WHERE project_id = ?  -- Single project filter
  `).all(id);
  
  // ❌ No way to see:
  // - All tasks across projects
  // - Tasks by agent across projects
  // - Tasks by department across projects
  // - Project comparison view
});
```

2. **No Project Relationships:**
```sql
-- MISSING TABLE:
CREATE TABLE IF NOT EXISTS project_dependencies (
  id TEXT PRIMARY KEY,
  parent_project_id TEXT REFERENCES projects(id),
  child_project_id TEXT REFERENCES projects(id),
  dependency_type TEXT, -- 'depends_on', 'related_to', 'blocks'
  notes TEXT
);
```

3. **No Project Groups/Categories:**
```sql
-- MISSING TABLE:
CREATE TABLE IF NOT EXISTS project_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT,
  icon TEXT
);

ALTER TABLE projects ADD COLUMN category_id TEXT REFERENCES project_categories(id);
```

---

### Issue #6: **Inadequate Project Path Management** ⚠️ MEDIUM PRIORITY

**Problem:** Project path validation and management is basic

**Current Path Issues:**

1. **Limited Path Validation:**
```typescript
// From projects/helpers.ts
function isPathInsideAllowedRoots(projectPath: string): boolean {
  // ✅ Checks if path is in allowed roots
  // ❌ Doesn't check if path is already a git repo
  // ❌ Doesn't check if path has existing projects
  // ❌ Doesn't warn about nested project paths
  // ❌ Doesn't suggest better paths
}
```

2. **No Path Intelligence:**
```typescript
// Needed:
interface PathSuggestion {
  path: string;
  reason: string;  // "Existing git repo", "Similar project nearby"
  confidence: number;
  metadata: {
    hasGit: boolean;
    hasPackageJson: boolean;
    hasPyprojectToml: boolean;
    estimatedProjectType: string;
    existingProjects: string[];  // Other claw-empire projects here
  };
}
```

3. **No Monorepo Support:**
```typescript
// Should support:
interface MonorepoProject {
  rootPath: string;           // /workspace/monorepo
  subProjects: Array<{
    name: string;
    path: string;            // /workspace/monorepo/packages/frontend
    workspaceType: 'npm' | 'yarn' | 'pnpm' | 'lerna' | 'nx';
  }>;
}
```

---

### Issue #7: **No Project Recovery/Rollback** ⚠️ HIGH PRIORITY

**Problem:** When tasks fail, no easy way to recover project state

**Missing Recovery Features:**

1. **No Snapshots:**
```sql
-- MISSING TABLE:
CREATE TABLE IF NOT EXISTS project_snapshots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  snapshot_type TEXT, -- 'pre_task', 'milestone', 'manual'
  git_commit_hash TEXT,
  task_id TEXT REFERENCES tasks(id),
  description TEXT,
  files_json TEXT,  -- List of tracked files
  created_at INTEGER
);
```

2. **No Rollback Points:**
```typescript
// Should have:
interface RollbackPoint {
  id: string;
  projectId: string;
  timestamp: Date;
  label: string;  // "Before Task #123", "Clean State"
  gitCommit: string;
  canRestore: boolean;
  estimatedImpact: {
    filesAffected: number;
    uncommittedChanges: number;
    conflictRisk: 'low' | 'medium' | 'high';
  };
}
```

3. **No Failed Task Recovery:**
```typescript
// When task fails:
// ❌ No option to "Revert all changes"
// ❌ No option to "Keep changes but mark as WIP"
// ❌ No option to "Create fix task"
// ❌ No automatic cleanup of failed worktrees
```

---

## 🎯 Comprehensive Improvement Plan

### Phase 1: Enhanced Project Selection & Discovery (Week 1-2)

#### 1.1 Intelligent Project Suggestions

**Database Changes:**
```sql
-- Add project metadata
ALTER TABLE projects ADD COLUMN tags TEXT;  -- Comma-separated
ALTER TABLE projects ADD COLUMN tech_stack TEXT;  -- JSON array
ALTER TABLE projects ADD COLUMN status TEXT DEFAULT 'active';
ALTER TABLE projects ADD COLUMN health_score REAL DEFAULT 1.0;
ALTER TABLE projects ADD COLUMN favorite INTEGER DEFAULT 0;
ALTER TABLE projects ADD COLUMN color TEXT;
ALTER TABLE projects ADD COLUMN icon TEXT;

-- Project categories
CREATE TABLE IF NOT EXISTS project_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  color TEXT,
  icon TEXT,
  created_at INTEGER DEFAULT (unixepoch()*1000)
);

ALTER TABLE projects ADD COLUMN category_id TEXT REFERENCES project_categories(id);

-- Project access history
CREATE TABLE IF NOT EXISTS project_access_log (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  user_id TEXT,  -- For future multi-user
  access_type TEXT,  -- 'viewed', 'task_created', 'edited'
  created_at INTEGER DEFAULT (unixepoch()*1000)
);

CREATE INDEX idx_project_access_log ON project_access_log(project_id, created_at DESC);
```

**API Enhancements:**
```typescript
// New endpoint: /api/projects/suggestions
app.get("/api/projects/suggestions", async (req, res) => {
  const context = {
    taskType: req.query.task_type,
    keywords: req.query.keywords?.split(','),
    currentDirectory: req.query.cwd,
  };
  
  const suggestions = await projectSuggestionService.getSuggestions(context);
  
  res.json({
    suggestions: suggestions.map(s => ({
      project: s.project,
      score: s.relevanceScore,
      reasons: s.reasons,  // ["Recently used", "Matches tech stack"]
    }))
  });
});

// Enhanced project list with smart sorting
app.get("/api/projects/smart-list", async (req, res) => {
  const projects = await db.prepare(`
    SELECT 
      p.*,
      COUNT(DISTINCT t.id) as active_task_count,
      MAX(pal.created_at) as last_accessed,
      AVG(CASE WHEN t.status = 'done' THEN 1.0 ELSE 0.0 END) as completion_rate
    FROM projects p
    LEFT JOIN tasks t ON t.project_id = p.id AND t.status IN ('in_progress', 'review')
    LEFT JOIN project_access_log pal ON pal.project_id = p.id
    GROUP BY p.id
    ORDER BY 
      p.favorite DESC,
      last_accessed DESC,
      active_task_count DESC,
      p.health_score DESC
  `).all();
  
  res.json({ projects });
});
```

**UI Improvements:**
```typescript
// ProjectQuickPicker.tsx - New Component
export function ProjectQuickPicker({ 
  taskType, 
  onSelect 
}: {
  taskType?: string;
  onSelect: (project: Project) => void;
}) {
  const [suggestions, setSuggestions] = useState<ProjectSuggestion[]>([]);
  
  useEffect(() => {
    loadSuggestions({ taskType });
  }, [taskType]);
  
  return (
    <div className="project-quick-picker">
      {/* Recent Projects */}
      <section>
        <h3>Recently Used</h3>
        {suggestions.filter(s => s.reasons.includes('recent')).map(s => (
          <ProjectCard key={s.project.id} project={s.project} onClick={() => onSelect(s.project)} />
        ))}
      </section>
      
      {/* Favorites */}
      <section>
        <h3>⭐ Favorites</h3>
        {suggestions.filter(s => s.project.favorite).map(s => (
          <ProjectCard key={s.project.id} project={s.project} />
        ))}
      </section>
      
      {/* Smart Suggestions */}
      <section>
        <h3>💡 Suggested for This Task</h3>
        {suggestions.filter(s => s.score > 0.7).map(s => (
          <ProjectCard 
            key={s.project.id} 
            project={s.project}
            badge={s.reasons.join(', ')}
          />
        ))}
      </section>
    </div>
  );
}
```

---

#### 1.2 Project Auto-Discovery

**Implementation:**
```typescript
// server/modules/routes/core/projects/discovery.ts
export class ProjectDiscoveryService {
  async scanForProjects(rootPaths: string[]): Promise<DiscoveredProject[]> {
    const discovered: DiscoveredProject[] = [];
    
    for (const root of rootPaths) {
      const gitRepos = await this.findGitRepositories(root);
      
      for (const repo of gitRepos) {
        const metadata = await this.extractProjectMetadata(repo);
        
        discovered.push({
          path: repo,
          name: metadata.name || path.basename(repo),
          techStack: metadata.techStack,
          hasExistingProject: await this.checkExistingProject(repo),
          estimatedType: metadata.projectType,
          confidence: metadata.confidence,
        });
      }
    }
    
    return discovered;
  }
  
  private async findGitRepositories(root: string): Promise<string[]> {
    const repos: string[] = [];
    
    const walk = async (dir: string, depth: number = 0) => {
      if (depth > 5) return;  // Limit recursion
      
      const entries = await fs.readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name.startsWith('.')) continue;
        
        const fullPath = path.join(dir, entry.name);
        
        // Check if it's a git repo
        if (fs.existsSync(path.join(fullPath, '.git'))) {
          repos.push(fullPath);
          continue;  // Don't recurse into git repos
        }
        
        await walk(fullPath, depth + 1);
      }
    };
    
    await walk(root);
    return repos;
  }
  
  private async extractProjectMetadata(repoPath: string): Promise<ProjectMetadata> {
    const metadata: ProjectMetadata = {
      name: '',
      techStack: [],
      projectType: 'unknown',
      confidence: 0.5,
    };
    
    // Check package.json (Node.js)
    const packageJsonPath = path.join(repoPath, 'package.json');
    if (fs.existsSync(packageJsonPath)) {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      metadata.name = pkg.name;
      metadata.techStack.push('nodejs');
      metadata.projectType = 'nodejs';
      metadata.confidence = 0.9;
      
      if (pkg.dependencies?.react) metadata.techStack.push('react');
      if (pkg.dependencies?.vue) metadata.techStack.push('vue');
      if (pkg.dependencies?.['@angular/core']) metadata.techStack.push('angular');
    }
    
    // Check requirements.txt or pyproject.toml (Python)
    if (fs.existsSync(path.join(repoPath, 'requirements.txt')) ||
        fs.existsSync(path.join(repoPath, 'pyproject.toml'))) {
      metadata.techStack.push('python');
      metadata.projectType = 'python';
      metadata.confidence = 0.9;
    }
    
    // Check Cargo.toml (Rust)
    if (fs.existsSync(path.join(repoPath, 'Cargo.toml'))) {
      metadata.techStack.push('rust');
      metadata.projectType = 'rust';
      metadata.confidence = 0.9;
    }
    
    // Check go.mod (Go)
    if (fs.existsSync(path.join(repoPath, 'go.mod'))) {
      metadata.techStack.push('go');
      metadata.projectType = 'go';
      metadata.confidence = 0.9;
    }
    
    // Fallback: use directory name
    if (!metadata.name) {
      metadata.name = path.basename(repoPath);
    }
    
    return metadata;
  }
}

// API Endpoint
app.post("/api/projects/discover", async (req, res) => {
  const { scan_paths } = req.body;
  
  const discoveryService = new ProjectDiscoveryService();
  const discovered = await discoveryService.scanForProjects(scan_paths);
  
  res.json({
    ok: true,
    discovered,
    can_import: discovered.filter(p => !p.hasExistingProject),
  });
});

app.post("/api/projects/import-discovered", async (req, res) => {
  const { project_paths, default_pack_key } = req.body;
  
  const imported = [];
  for (const projectPath of project_paths) {
    const metadata = await discoveryService.extractProjectMetadata(projectPath);
    
    const project = await createProject({
      name: metadata.name,
      project_path: projectPath,
      core_goal: `Imported ${metadata.projectType} project`,
      default_pack_key: default_pack_key || 'development',
      tech_stack: JSON.stringify(metadata.techStack),
    });
    
    imported.push(project);
  }
  
  res.json({ ok: true, imported });
});
```

---

### Phase 2: Real-Time Change Tracking (Week 3-4)

#### 2.1 Worktree Change Detection

**Database Schema:**
```sql
-- Track files changed in worktrees
CREATE TABLE IF NOT EXISTS worktree_changes (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  worktree_path TEXT NOT NULL,
  file_path TEXT NOT NULL,  -- Relative to worktree
  change_type TEXT NOT NULL CHECK(change_type IN ('added', 'modified', 'deleted', 'renamed')),
  old_path TEXT,  -- For renames
  lines_added INTEGER DEFAULT 0,
  lines_removed INTEGER DEFAULT 0,
  detected_at INTEGER DEFAULT (unixepoch()*1000),
  committed INTEGER DEFAULT 0
);

CREATE INDEX idx_worktree_changes_task ON worktree_changes(task_id, detected_at DESC);

-- Track commits made during task execution
CREATE TABLE IF NOT EXISTS task_commits (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  commit_hash TEXT NOT NULL,
  author_name TEXT,
  commit_message TEXT,
  files_changed INTEGER,
  insertions INTEGER,
  deletions INTEGER,
  committed_at INTEGER NOT NULL
);

CREATE INDEX idx_task_commits_task ON task_commits(task_id, committed_at DESC);

-- Track potential merge conflicts
CREATE TABLE IF NOT EXISTS merge_conflicts (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  conflict_type TEXT,  -- 'content', 'delete', 'rename'
  base_content TEXT,
  worktree_content TEXT,
  main_content TEXT,
  resolution TEXT,  -- 'pending', 'auto', 'manual'
  resolved_content TEXT,
  detected_at INTEGER DEFAULT (unixepoch()*1000),
  resolved_at INTEGER
);

CREATE INDEX idx_merge_conflicts_task ON merge_conflicts(task_id, resolution);
```

**Change Detection Service:**
```typescript
// server/modules/workflow/core/worktree/change-tracker.ts
import chokidar from 'chokidar';

export class WorktreeChangeTracker {
  private watchers = new Map<string, FSWatcher>();
  
  startWatching(taskId: string, worktreePath: string): void {
    const watcher = chokidar.watch(worktreePath, {
      ignored: /(^|[\/\\])\../,  // Ignore dotfiles
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 1000,
        pollInterval: 100
      }
    });
    
    watcher
      .on('add', path => this.handleFileChange(taskId, path, 'added'))
      .on('change', path => this.handleFileChange(taskId, path, 'modified'))
      .on('unlink', path => this.handleFileChange(taskId, path, 'deleted'));
    
    this.watchers.set(taskId, watcher);
    
    // Also do periodic git diff checks
    this.schedulePeriodicDiffCheck(taskId, worktreePath);
  }
  
  private async handleFileChange(
    taskId: string, 
    filePath: string, 
    changeType: ChangeType
  ): Promise<void> {
    const diff = await this.calculateDiff(filePath);
    
    await db.prepare(`
      INSERT INTO worktree_changes 
      (id, task_id, worktree_path, file_path, change_type, lines_added, lines_removed)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      taskId,
      worktreePath,
      path.relative(worktreePath, filePath),
      changeType,
      diff.insertions,
      diff.deletions
    );
    
    // Broadcast to UI
    broadcast('worktree_change', {
      taskId,
      file: path.relative(worktreePath, filePath),
      changeType,
      diff,
    });
  }
  
  private async schedulePeriodicDiffCheck(
    taskId: string, 
    worktreePath: string
  ): Promise<void> {
    const interval = setInterval(async () => {
      if (!this.watchers.has(taskId)) {
        clearInterval(interval);
        return;
      }
      
      await this.checkForCommits(taskId, worktreePath);
      await this.detectPotentialConflicts(taskId, worktreePath);
    }, 30000);  // Every 30 seconds
  }
  
  private async checkForCommits(taskId: string, worktreePath: string): Promise<void> {
    try {
      const logOutput = execFileSync(
        'git',
        ['log', '--pretty=format:%H|%an|%s|%ct', '--numstat'],
        { cwd: worktreePath, encoding: 'utf-8' }
      );
      
      const commits = this.parseGitLog(logOutput);
      
      for (const commit of commits) {
        // Check if we've already recorded this commit
        const existing = db.prepare(
          'SELECT id FROM task_commits WHERE commit_hash = ?'
        ).get(commit.hash);
        
        if (!existing) {
          db.prepare(`
            INSERT INTO task_commits 
            (id, task_id, commit_hash, author_name, commit_message, 
             files_changed, insertions, deletions, committed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            randomUUID(),
            taskId,
            commit.hash,
            commit.author,
            commit.message,
            commit.filesChanged,
            commit.insertions,
            commit.deletions,
            commit.timestamp * 1000
          );
          
          broadcast('task_commit', { taskId, commit });
        }
      }
    } catch (err) {
      console.error('Failed to check commits:', err);
    }
  }
  
  private async detectPotentialConflicts(
    taskId: string, 
    worktreePath: string
  ): Promise<void> {
    try {
      // Get list of changed files in worktree
      const changedFiles = execFileSync(
        'git',
        ['diff', '--name-only', 'HEAD'],
        { cwd: worktreePath, encoding: 'utf-8' }
      ).trim().split('\n').filter(Boolean);
      
      if (changedFiles.length === 0) return;
      
      // Get the main branch content for comparison
      const projectPath = this.getProjectPath(taskId);
      
      for (const file of changedFiles) {
        // Check if this file has changed in main since we branched
        const mainContent = await this.getMainBranchContent(projectPath, file);
        const worktreeContent = await fs.readFile(
          path.join(worktreePath, file), 
          'utf-8'
        );
        
        if (mainContent && mainContent !== worktreeContent) {
          // Potential conflict detected
          const existing = db.prepare(`
            SELECT id FROM merge_conflicts 
            WHERE task_id = ? AND file_path = ? AND resolution = 'pending'
          `).get(taskId, file);
          
          if (!existing) {
            db.prepare(`
              INSERT INTO merge_conflicts
              (id, task_id, file_path, conflict_type, main_content, 
               worktree_content, resolution)
              VALUES (?, ?, ?, 'content', ?, ?, 'pending')
            `).run(
              randomUUID(),
              taskId,
              file,
              mainContent,
              worktreeContent
            );
            
            broadcast('potential_conflict', { taskId, file });
          }
        }
      }
    } catch (err) {
      console.error('Failed to detect conflicts:', err);
    }
  }
  
  stopWatching(taskId: string): void {
    const watcher = this.watchers.get(taskId);
    if (watcher) {
      watcher.close();
      this.watchers.delete(taskId);
    }
  }
}

// Initialize global tracker
export const changeTracker = new WorktreeChangeTracker();
```

**API Endpoints:**
```typescript
// Get current changes for a task
app.get("/api/tasks/:id/changes", async (req, res) => {
  const taskId = req.params.id;
  
  const changes = db.prepare(`
    SELECT * FROM worktree_changes
    WHERE task_id = ?
    ORDER BY detected_at DESC
  `).all(taskId);
  
  const commits = db.prepare(`
    SELECT * FROM task_commits
    WHERE task_id = ?
    ORDER BY committed_at DESC
  `).all(taskId);
  
  const conflicts = db.prepare(`
    SELECT * FROM merge_conflicts
    WHERE task_id = ? AND resolution = 'pending'
  `).all(taskId);
  
  res.json({
    ok: true,
    changes: changes,
    commits: commits,
    conflicts: conflicts,
    summary: {
      filesChanged: new Set(changes.map(c => c.file_path)).size,
      totalCommits: commits.length,
      pendingConflicts: conflicts.length,
      linesAdded: changes.reduce((sum, c) => sum + c.lines_added, 0),
      linesRemoved: changes.reduce((sum, c) => sum + c.lines_removed, 0),
    }
  });
});

// Get diff for a specific file
app.get("/api/tasks/:id/diff/:file", async (req, res) => {
  const taskId = req.params.id;
  const file = req.params.file;
  
  const worktreeInfo = taskWorktrees.get(taskId);
  if (!worktreeInfo) {
    return res.status(404).json({ error: 'worktree_not_found' });
  }
  
  const filePath = path.join(worktreeInfo.worktreePath, file);
  
  try {
    const diff = execFileSync(
      'git',
      ['diff', 'HEAD', '--', file],
      { cwd: worktreeInfo.worktreePath, encoding: 'utf-8' }
    );
    
    res.json({
      ok: true,
      file: file,
      diff: diff,
      parsed: parseDiff(diff),  // Helper to parse unified diff
    });
  } catch (err) {
    res.status(500).json({ error: 'failed_to_get_diff' });
  }
});
```

**UI Components:**
```typescript
// TaskChangesPanel.tsx
export function TaskChangesPanel({ taskId }: { taskId: string }) {
  const [changes, setChanges] = useState<TaskChanges | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  
  useEffect(() => {
    loadChanges();
    
    // Subscribe to real-time updates
    const unsubscribe = subscribeToTaskChanges(taskId, (update) => {
      setChanges(prev => ({
        ...prev,
        changes: [...(prev?.changes || []), update],
      }));
    });
    
    return unsubscribe;
  }, [taskId]);
  
  return (
    <div className="task-changes-panel">
      {/* Summary */}
      <div className="changes-summary">
        <div className="stat">
          <FileIcon />
          <span>{changes?.summary.filesChanged} files changed</span>
        </div>
        <div className="stat">
          <PlusIcon />
          <span>{changes?.summary.linesAdded} additions</span>
        </div>
        <div className="stat">
          <MinusIcon />
          <span>{changes?.summary.linesRemoved} deletions</span>
        </div>
        {changes?.summary.pendingConflicts > 0 && (
          <div className="stat warning">
            <AlertIcon />
            <span>{changes.summary.pendingConflicts} potential conflicts</span>
          </div>
        )}
      </div>
      
      {/* Changed Files List */}
      <div className="changed-files">
        <h3>Changed Files</h3>
        {changes?.changes.map(change => (
          <FileChangeItem
            key={change.id}
            change={change}
            onClick={() => setSelectedFile(change.file_path)}
            selected={selectedFile === change.file_path}
          />
        ))}
      </div>
      
      {/* Diff Viewer */}
      {selectedFile && (
        <DiffViewer
          taskId={taskId}
          file={selectedFile}
          onClose={() => setSelectedFile(null)}
        />
      )}
      
      {/* Commits */}
      <div className="commits-list">
        <h3>Commits</h3>
        {changes?.commits.map(commit => (
          <CommitItem key={commit.id} commit={commit} />
        ))}
      </div>
    </div>
  );
}
```

---

### Phase 3: Project State & Health Management (Week 5-6)

#### 3.1 Project State Machine

**Database Schema:**
```sql
ALTER TABLE projects ADD COLUMN status TEXT DEFAULT 'active' 
  CHECK(status IN ('initializing', 'active', 'in_progress', 'on_hold', 
                   'maintenance', 'completed', 'archived', 'deprecated'));

ALTER TABLE projects ADD COLUMN health_score REAL DEFAULT 1.0 
  CHECK(health_score BETWEEN 0.0 AND 1.0);

ALTER TABLE projects ADD COLUMN completion_percentage INTEGER DEFAULT 0 
  CHECK(completion_percentage BETWEEN 0 AND 100);

-- Project health metrics
CREATE TABLE IF NOT EXISTS project_health_metrics (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL,  -- 'task_completion', 'build_status', 'test_coverage'
  value REAL NOT NULL,
  measured_at INTEGER DEFAULT (unixepoch()*1000)
);

CREATE INDEX idx_project_health_metrics ON project_health_metrics(project_id, metric_type, measured_at DESC);

-- Project state transitions
CREATE TABLE IF NOT EXISTS project_state_history (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  from_state TEXT,
  to_state TEXT NOT NULL,
  reason TEXT,
  changed_by TEXT,  -- Agent or user
  changed_at INTEGER DEFAULT (unixepoch()*1000)
);

CREATE INDEX idx_project_state_history ON project_state_history(project_id, changed_at DESC);
```

**Project Health Calculator:**
```typescript
// server/modules/workflow/core/project-health.ts
export class ProjectHealthCalculator {
  async calculateHealth(projectId: string): Promise<number> {
    const metrics = {
      taskCompletion: await this.getTaskCompletionRate(projectId),
      recentActivity: await this.getRecentActivityScore(projectId),
      failureRate: await this.getFailureRate(projectId),
      conflictRate: await this.getConflictRate(projectId),
      codeQuality: await this.getCodeQualityScore(projectId),
    };
    
    // Weighted average
    const weights = {
      taskCompletion: 0.3,
      recentActivity: 0.2,
      failureRate: 0.2,
      conflictRate: 0.15,
      codeQuality: 0.15,
    };
    
    const healthScore = 
      metrics.taskCompletion * weights.taskCompletion +
      metrics.recentActivity * weights.recentActivity +
      (1 - metrics.failureRate) * weights.failureRate +
      (1 - metrics.conflictRate) * weights.conflictRate +
      metrics.codeQuality * weights.codeQuality;
    
    // Store metric
    await this.storeHealthScore(projectId, healthScore);
    
    return healthScore;
  }
  
  private async getTaskCompletionRate(projectId: string): Promise<number> {
    const result = db.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) as completed
      FROM tasks
      WHERE project_id = ?
    `).get(projectId) as { total: number; completed: number };
    
    if (result.total === 0) return 0.5;  // Neutral for new projects
    return result.completed / result.total;
  }
  
  private async getRecentActivityScore(projectId: string): Promise<number> {
    const project = db.prepare('SELECT last_used_at FROM projects WHERE id = ?').get(projectId);
    if (!project?.last_used_at) return 0.3;
    
    const daysSinceActivity = (Date.now() - project.last_used_at) / (1000 * 60 * 60 * 24);
    
    // Score decreases over time
    if (daysSinceActivity < 1) return 1.0;
    if (daysSinceActivity < 7) return 0.8;
    if (daysSinceActivity < 30) return 0.5;
    if (daysSinceActivity < 90) return 0.3;
    return 0.1;
  }
  
  private async getFailureRate(projectId: string): Promise<number> {
    const result = db.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as failed
      FROM tasks
      WHERE project_id = ?
        AND completed_at IS NOT NULL
    `).get(projectId) as { total: number; failed: number };
    
    if (result.total === 0) return 0.0;
    return result.failed / result.total;
  }
}
```

**State Transition API:**
```typescript
app.patch("/api/projects/:id/state", (req, res) => {
  const projectId = req.params.id;
  const { new_state, reason } = req.body;
  
  const project = db.prepare('SELECT status FROM projects WHERE id = ?').get(projectId);
  if (!project) return res.status(404).json({ error: 'not_found' });
  
  // Validate state transition
  const validTransitions = {
    'initializing': ['active', 'archived'],
    'active': ['in_progress', 'on_hold', 'maintenance', 'completed', 'archived'],
    'in_progress': ['active', 'on_hold', 'completed'],
    'on_hold': ['active', 'archived'],
    'maintenance': ['active', 'archived'],
    'completed': ['active', 'archived'],
    'archived': ['active'],
    'deprecated': [],
  };
  
  if (!validTransitions[project.status]?.includes(new_state)) {
    return res.status(400).json({ 
      error: 'invalid_state_transition',
      current: project.status,
      attempted: new_state,
      allowed: validTransitions[project.status]
    });
  }
  
  runInTransaction(() => {
    // Update project status
    db.prepare('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?')
      .run(new_state, nowMs(), projectId);
    
    // Record state transition
    db.prepare(`
      INSERT INTO project_state_history 
      (id, project_id, from_state, to_state, reason, changed_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      projectId,
      project.status,
      new_state,
      reason || null,
      'user'  // Or agent ID
    );
  });
  
  res.json({ ok: true });
});
```

---

### Phase 4: Advanced Git Integration (Week 7-8)

#### 4.1 Git History & Attribution

**API Endpoints:**
```typescript
// Get full git history for project
app.get("/api/projects/:id/git/history", async (req, res) => {
  const projectId = req.params.id;
  const limit = Number(req.query.limit) || 50;
  
  const project = db.prepare('SELECT project_path FROM projects WHERE id = ?').get(projectId);
  if (!project) return res.status(404).json({ error: 'not_found' });
  
  try {
    const logOutput = execFileSync(
      'git',
      ['log', `--max-count=${limit}`, '--pretty=format:%H|%an|%ae|%at|%s', '--numstat'],
      { cwd: project.project_path, encoding: 'utf-8' }
    );
    
    const commits = parseGitLog(logOutput);
    
    res.json({
      ok: true,
      commits: commits,
    });
  } catch (err) {
    res.status(500).json({ error: 'failed_to_get_history' });
  }
});

// Get file-level change history
app.get("/api/projects/:id/git/file-history/:file", async (req, res) => {
  const projectId = req.params.id;
  const file = req.params.file;
  
  const project = db.prepare('SELECT project_path FROM projects WHERE id = ?').get(projectId);
  if (!project) return res.status(404).json({ error: 'not_found' });
  
  try {
    const logOutput = execFileSync(
      'git',
      ['log', '--follow', '--pretty=format:%H|%an|%at|%s', '--', file],
      { cwd: project.project_path, encoding: 'utf-8' }
    );
    
    const commits = parseGitLogForFile(logOutput);
    
    res.json({
      ok: true,
      file: file,
      commits: commits,
    });
  } catch (err) {
    res.status(500).json({ error: 'failed_to_get_file_history' });
  }
});

// Get git blame for a file
app.get("/api/projects/:id/git/blame/:file", async (req, res) => {
  const projectId = req.params.id;
  const file = req.params.file;
  
  const project = db.prepare('SELECT project_path FROM projects WHERE id = ?').get(projectId);
  if (!project) return res.status(404).json({ error: 'not_found' });
  
  try {
    const blameOutput = execFileSync(
      'git',
      ['blame', '--line-porcelain', file],
      { cwd: project.project_path, encoding: 'utf-8' }
    );
    
    const blame = parseGitBlame(blameOutput);
    
    // Try to map commits to tasks
    const annotatedBlame = await annotateBlameWithTasks(blame);
    
    res.json({
      ok: true,
      file: file,
      lines: annotatedBlame,
    });
  } catch (err) {
    res.status(500).json({ error: 'failed_to_get_blame' });
  }
});
```

---

## 📊 Implementation Summary

### Priority Matrix

| Feature | Priority | Effort | Impact | Timeline |
|---------|----------|--------|--------|----------|
| Intelligent Project Selection | HIGH | Medium | High | Week 1-2 |
| Real-Time Change Tracking | CRITICAL | High | Very High | Week 3-4 |
| Project Health Metrics | HIGH | Medium | High | Week 5-6 |
| Git Integration | HIGH | High | High | Week 7-8 |
| Multi-Project Management | MEDIUM | Medium | Medium | Week 9-10 |
| Project Recovery/Rollback | HIGH | Medium | High | Week 11-12 |

### Database Changes Required

**New Tables:** 9
- `project_categories`
- `project_access_log`
- `worktree_changes`
- `task_commits`
- `merge_conflicts`
- `project_health_metrics`
- `project_state_history`
- `project_dependencies`
- `project_snapshots`

**Modified Tables:** 2
- `projects` (add 8 columns)
- `tasks` (minor enhancements)

### API Endpoints Added

**New Endpoints:** 20+
- Project suggestions and discovery
- Change tracking and diffs
- Health metrics and state management
- Git integration (history, blame, etc.)
- Conflict detection and resolution

---

## 🎯 Success Metrics

### Phase 1 Success (Weeks 1-2):
- ✅ 90% of users can find the right project in <5 seconds
- ✅ Auto-discovery finds 95%+ of existing git repos
- ✅ Project suggestions have 80%+ relevance
- ✅ Favorites and recent projects load instantly

### Phase 2 Success (Weeks 3-4):
- ✅ File changes detected within 2 seconds
- ✅ Diff viewer shows real-time updates
- ✅ Conflicts detected before merge
- ✅ 100% of commits are tracked

### Phase 3 Success (Weeks 5-6):
- ✅ Health scores update every 5 minutes
- ✅ Project states transition correctly
- ✅ Metrics dashboards load in <1 second
- ✅ Health degradation alerts work

### Phase 4 Success (Weeks 7-8):
- ✅ Git history loads for any project
- ✅ Blame shows agent attribution
- ✅ File history traces changes
- ✅ Branch comparisons work

---

## 🔧 Quick Wins (Can Implement Today)

1. **Add `last_used_at` updates:**
```typescript
// In tasks API, after task creation
db.prepare('UPDATE projects SET last_used_at = ? WHERE id = ?')
  .run(nowMs(), task.project_id);
```

2. **Add favorite toggle:**
```typescript
app.patch("/api/projects/:id/favorite", (req, res) => {
  const { favorite } = req.body;
  db.prepare('UPDATE projects SET favorite = ? WHERE id = ?')
    .run(favorite ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
```

3. **Show worktree file count:**
```typescript
// In task detail API
const worktreeInfo = taskWorktrees.get(taskId);
if (worktreeInfo) {
  try {
    const filesChanged = execFileSync(
      'git',
      ['diff', '--name-only', 'HEAD'],
      { cwd: worktreeInfo.worktreePath }
    ).toString().trim().split('\n').filter(Boolean);
    
    task.worktree_files_changed = filesChanged.length;
  } catch {}
}
```

---

*Generated: March 11, 2026*  
*For: Claw-Empire v2.0.3 - Project Management Enhancement*
