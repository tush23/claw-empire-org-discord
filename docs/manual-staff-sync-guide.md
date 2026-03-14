# Manual Staff Synchronization Guide

Claw-Empire natively supports treating your local filesystem as the absolute source of truth for your Agents and Departments using an "Infrastructure as Code" approach. 

By creating and modifying folders and files under `.agents/skills/`, you define your entire company hierarchy.

## How It Works

1. **Departments as Folders**: Any high-level folder you create inside `.agents/skills/` (for example, `.agents/skills/video-production/`) automatically becomes a **Department** in the database.
2. **Agents as Skills**: Any `SKILL.md` file you drop inside that folder is parsed into an actual **Agent**. The `name:` and `description:` in the YAML frontmatter are bound to the agent's identity.

## Available Manual Commands

To safely enforce manual execution per your request, these scripts must be run from your CLI. They are never run automatically on save.

### 1. Synchronize Staff (`sync:staff`)

Run this command when you have added new folders or agents, or modified existing YAML frontmatter and want to upsert the changes into the database **without losing your existing tasks**.

```bash
npm run sync:staff
```

### 2. Reset Staff (`reset:staff`)

Run this command when you want a completely fresh start. This will **permanently wipe** all existing tasks, messages, logs, departments, and agents from the database, and re-import them directly from your `.agents/skills` repository.

```bash
npm run reset:staff
```
**Warning**: Only use this command when moving to a brand new simulation or applying massively destructive organizational changes.

---
### Example Usage Flow:

1. Create directory: `mkdir -p .agents/skills/finance`
2. Create agent: `echo -e "---\nname: Finance Agent\ndescription: Manages budgets.\n---" > .agents/skills/finance/SKILL.md`
3. Hit Sync: `npm run sync:staff`
4. Result: A "Finance" Department and a "Finance Agent" now exist seamlessly in your Office!
