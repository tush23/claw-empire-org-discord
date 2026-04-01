# Organization Hierarchy Design Plan

## Overview

This plan outlines the implementation of a hierarchical visual representation for the organization info page, displaying all agents organized by departments with a clear visual hierarchy.

## Current State Analysis

### Existing Components
- **OrgTopologyMap** (`src/components/org/OrgTopologyMap.tsx`): Displays departments in a 2-column grid with a detail panel showing agents when a department is selected
- **DepartmentGuide** (`src/components/org/DepartmentGuide.tsx`): Individual department card component
- **OrgGuidePanel** (`src/components/org/OrgGuidePanel.tsx`): Main org info page with tabs (Task Flow, Org Map, Architecture)

### Current API Endpoints
- `GET /api/org/topology`: Returns departments with agents, activeTasks, totalTasks
- `GET /api/org/department/:slug`: Returns single department detail with agents and recent tasks

### Current Data Structure
```typescript
interface TopologyData {
  departments: Array<{
    id: string;
    slug: string;
    name: string;
    icon: string;
    color: string;
    description: string;
    agents: Array<{
      id: string;
      name: string;
      role: string;
      status: string;
    }>;
    activeTasks: number;
    totalTasks: number;
  }>;
  generatedAt: string;
}
```

## Proposed Design

### Visual Hierarchy Structure

```
┌─────────────────────────────────────────────────────────────┐
│                    ORGANIZATION NAME                         │
│                    CEO: [Name]                               │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐     │
│  │ Department 1 │    │ Department 2 │    │ Department 3 │     │
│  │   (icon)     │    │   (icon)     │    │   (icon)     │     │
│  │  5 agents    │    │  3 agents    │    │  7 agents    │     │
│  │  12 tasks    │    │  8 tasks     │    │  15 tasks    │     │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘     │
│         │                   │                   │             │
│  ┌──────▼───────┐    ┌──────▼───────┐    ┌──────▼───────┐     │
│  │ Team Leader  │    │ Team Leader  │    │ Team Leader  │     │
│  │   (agent)    │    │   (agent)    │    │   (agent)    │     │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘     │
│         │                   │                   │             │
│  ┌──────▼───────┐    ┌──────▼───────┐    ┌──────▼───────┐     │
│  │   Senior     │    │   Senior     │    │   Senior     │     │
│  │   Junior     │    │   Junior     │    │   Junior     │     │
│  │   Intern     │    │              │    │   Intern     │     │
│  └──────────────┘    └──────────────┘    └──────────────┘     │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### Key Features

1. **Hierarchical Tree View**: Visual tree structure showing departments at the top level and agents nested within
2. **Role-Based Grouping**: Agents grouped by role (Team Leader → Senior → Junior → Intern)
3. **Status Indicators**: Visual status indicators (working/idle/break/offline) for each agent
4. **Interactive Elements**: Click to expand/collapse departments, click agents for details
5. **Statistics Dashboard**: Summary cards showing total departments, agents, and tasks
6. **Search & Filter**: Search agents by name, filter by department or status

## Implementation Plan

### Phase 1: Backend API Enhancement

#### 1.1 Enhance Topology API Response
**File**: `server/modules/routes/org.ts`

Add additional fields to the topology response:
- Agent role information
- Agent status
- Agent avatar emoji
- Department parent/child relationships (for future sub-departments)

```typescript
// Enhanced topology response
interface EnhancedTopologyData {
  departments: Array<{
    id: string;
    slug: string;
    name: string;
    icon: string;
    color: string;
    description: string;
    agents: Array<{
      id: string;
      name: string;
      role: 'team_leader' | 'senior' | 'junior' | 'intern';
      status: 'idle' | 'working' | 'break' | 'offline';
      avatar_emoji: string;
      stats_tasks_done: number;
      stats_xp: number;
    }>;
    activeTasks: number;
    totalTasks: number;
    agentCount: number;
  }>;
  summary: {
    totalDepartments: number;
    totalAgents: number;
    workingAgents: number;
    totalTasks: number;
    activeTasks: number;
  };
  generatedAt: string;
}
```

#### 1.2 Add Agent Hierarchy Endpoint
**File**: `server/modules/routes/org.ts`

Create new endpoint for agent hierarchy:
```
GET /api/org/hierarchy
```

Returns agents grouped by department and role.

### Phase 2: Frontend Components

#### 2.1 Create OrgHierarchyView Component
**File**: `src/components/org/OrgHierarchyView.tsx`

Main component for the hierarchical view:
- Tree visualization using CSS/HTML (no external library needed)
- Expandable/collapsible departments
- Agent cards with status indicators
- Role-based grouping within departments

#### 2.2 Create DepartmentNode Component
**File**: `src/components/org/DepartmentNode.tsx`

Department node in the hierarchy:
- Department header with icon, name, and stats
- Expand/collapse functionality
- Agent list grouped by role
- Color-coded by department

#### 2.3 Create AgentNode Component
**File**: `src/components/org/AgentNode.tsx`

Individual agent node:
- Avatar emoji
- Name and role
- Status indicator (colored dot)
- Quick stats (tasks done, XP)
- Click to view details

#### 2.4 Create HierarchyLegend Component
**File**: `src/components/org/HierarchyLegend.tsx`

Legend explaining:
- Status colors
- Role hierarchy
- Department colors

#### 2.5 Create OrgStatsSummary Component
**File**: `src/components/org/OrgStatsSummary.tsx`

Summary cards showing:
- Total departments
- Total agents
- Working agents
- Total tasks
- Active tasks

### Phase 3: Integration

#### 3.1 Update OrgGuidePanel
**File**: `src/components/OrgGuidePanel.tsx`

Add new tab for hierarchy view:
- Add "Hierarchy" tab to existing tabs
- Integrate OrgHierarchyView component
- Maintain existing functionality

#### 3.2 Update API Layer
**File**: `src/api/org.ts`

Add new API function:
```typescript
export async function getOrgHierarchy(): Promise<EnhancedTopologyData> {
  return request<EnhancedTopologyData>('/api/org/hierarchy')
}
```

### Phase 4: Styling & Polish

#### 4.1 Design System Integration
- Use existing Tailwind CSS classes
- Follow Emerald-SaaS design system
- Maintain consistent spacing (8px grid)
- Use semantic color tokens

#### 4.2 Responsive Design
- Desktop: Full tree view with all details
- Tablet: Condensed view with expandable sections
- Mobile: List view with accordions

#### 4.3 Animations
- Smooth expand/collapse transitions
- Status indicator pulse animations
- Hover effects on interactive elements

## Technical Specifications

### Component Structure

```
src/components/org/
├── OrgHierarchyView.tsx          # Main hierarchy view
├── DepartmentNode.tsx            # Department node component
├── AgentNode.tsx                 # Agent node component
├── HierarchyLegend.tsx           # Legend component
├── OrgStatsSummary.tsx           # Summary stats
├── OrgTopologyMap.tsx            # Existing (keep for backward compatibility)
└── DepartmentGuide.tsx           # Existing (keep for backward compatibility)
```

### Data Flow

```
API Response (EnhancedTopologyData)
    ↓
OrgHierarchyView (main container)
    ↓
OrgStatsSummary (summary cards)
    ↓
DepartmentNode[] (department nodes)
    ↓
AgentNode[] (agent nodes within each department)
```

### State Management

```typescript
interface HierarchyState {
  expandedDepartments: Set<string>;
  selectedAgent: string | null;
  searchQuery: string;
  filterDepartment: string | null;
  filterStatus: string | null;
}
```

## UI/UX Specifications

### Color Scheme
- **Department Colors**: Use existing department colors from database
- **Status Colors**:
  - Working: `bg-primary` (emerald)
  - Idle: `bg-muted-foreground` (gray)
  - Break: `bg-amber-400` (amber)
  - Offline: `bg-red-400` (red)

### Typography
- Department names: `text-lg font-semibold`
- Agent names: `text-sm font-medium`
- Role labels: `text-xs text-muted-foreground`
- Stats: `text-xs tabular-nums`

### Spacing
- Department gap: `gap-4`
- Agent gap: `gap-2`
- Padding: `p-4` for departments, `p-2` for agents

### Interactive States
- Hover: `hover:bg-muted/50`
- Selected: `ring-2 ring-primary`
- Expanded: `bg-muted/30`

## Testing Strategy

### Unit Tests
- Component rendering
- State management
- API integration

### Integration Tests
- Tab switching
- Expand/collapse functionality
- Search and filter

### E2E Tests
- Full hierarchy view loading
- Agent selection
- Department expansion

## Performance Considerations

1. **Virtualization**: For large organizations (100+ agents), implement virtual scrolling
2. **Lazy Loading**: Load agent details on demand
3. **Memoization**: Use React.memo for AgentNode and DepartmentNode
4. **Debounced Search**: Debounce search input to prevent excessive re-renders

## Accessibility

1. **Keyboard Navigation**: Support Tab, Enter, Escape keys
2. **Screen Reader**: Proper ARIA labels and roles
3. **Focus Management**: Visible focus indicators
4. **Color Contrast**: WCAG AA compliant colors

## Migration Path

### Backward Compatibility
- Keep existing `OrgTopologyMap` component
- Add new hierarchy view as additional tab
- No breaking changes to existing API

### Future Enhancements
1. **Sub-departments**: Support nested department hierarchy
2. **Drag & Drop**: Reorder departments and agents
3. **Export**: Export hierarchy as image or PDF
4. **Real-time Updates**: WebSocket updates for status changes

## Timeline Estimate

- **Phase 1 (Backend)**: 2-3 hours
- **Phase 2 (Frontend Components)**: 4-6 hours
- **Phase 3 (Integration)**: 2-3 hours
- **Phase 4 (Styling & Polish)**: 2-3 hours
- **Testing**: 2-3 hours

**Total**: 12-18 hours

## Success Metrics

1. **User Engagement**: Increased time on org info page
2. **Usability**: Reduced clicks to find agent information
3. **Performance**: Page load time < 2 seconds
4. **Accessibility**: WCAG AA compliance

## Open Questions

1. Should we support sub-departments in the initial implementation?
2. What is the maximum expected number of agents per department?
3. Should agent details be shown inline or in a separate panel?
4. Do we need export functionality in the initial release?

## Conclusion

This plan provides a comprehensive approach to adding a hierarchical visual representation to the org info page. The implementation follows existing patterns in the codebase and integrates seamlessly with the current design system.
