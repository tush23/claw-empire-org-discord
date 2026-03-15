# LawUnbox HQ — Discord Setup & Agent Configuration Guide

This guide covers the complete channel-to-agent mapping for the **⚖️ LawUnbox HQ** Discord server.
All 28 channels are listed with their correct agent, workflow pack, and configuration notes.

---

## 1. Prerequisites

- Discord bot created and invited to your server with **Administrator** permission.
- **Message Content Intent** enabled in the Discord Developer Portal.
- All agents below must be registered in the Claw Empire dashboard before mapping.
- Run `setup_bot.py` once to create all roles, channels, and webhooks.

---

## 2. Gateway Settings — How to Configure

1. Open **Gateway Settings → Discord** in the Claw Empire dashboard.
2. Enter your **Bot Token**.
3. Click **Discover Channels** — this pulls all channels from your server.
4. For each channel below, set:
   - **Agent** (the agent assigned to receive/send in that channel)
   - **Workflow Pack** (controls how the agent responds)
   - **Receive** toggle → **ON** for all channels where the agent should read messages

---

## 3. Complete Channel → Agent Mapping

### 👑 EXECUTIVE Category
*Private — CEO Agent + all Department Leads*

| Channel | Assigned Agent | Workflow Pack | Notes |
| :--- | :--- | :--- | :--- |
| `#📣announcements` | CEO Agent | Report | Agent posts milestone updates, decisions |
| `#ceo-briefings` | CEO Agent | General | **Your main command channel** — send briefs here |
| `#okr-tracker` | CEO Agent | Report | OKR progress and strategic updates |
| `#decisions-log` | CEO Agent | Report | All major decisions archived here |

> **CEO Agent** is your primary interface. Message `#ceo-briefings` to start any workflow.

---

### ⚙️ ENGINEERING Category
*Private — Engineering team + all Leads*

| Channel | Assigned Agent | Workflow Pack | Notes |
| :--- | :--- | :--- | :--- |
| `#arch-decisions` | Architect Agent | Development | Architecture decisions, tech design notes |
| `#flutter-dev` | Flutter Dev Agent | Development | Mobile UI implementation updates |
| `#backend-dev` | Backend Dev Agent | Development | API, database, server-side work |
| `#qa-testing` | QA Agent | Development | Test results, quality gate reports |
| `#security-alerts` | Security Agent | Development | Vulnerability findings, audit results |
| `#code-review` | Architect Agent | Development | PR reviews, code feedback |

> **Docs Agent** and **Architect Agent** share `#code-review`. Docs Agent has no dedicated channel —
> it operates as a subordinate of Architect, producing documentation within Engineering tasks.

---

### 🧩 PRODUCT Category
*Private — Product + Engineering Leads*

| Channel | Assigned Agent | Workflow Pack | Notes |
| :--- | :--- | :--- | :--- |
| `#roadmap` | PM Agent | Report | Prioritised backlog, sprint planning, RICE scores |
| `#feature-specs` | Spec Agent | Report | PRDs, API contracts, acceptance criteria |
| `#ux-designs` | UX Design Agent | General | Wireframes, design system, user flows |
| `#user-research` | Research Agent | Web Research | User interviews, competitive analysis |
| `#copy-review` | Copywriter Agent | General | UI copy, onboarding text, marketing language |

---

### 📊 DATA & AI Category
*Private — Data team + all Leads can read*

| Channel | Assigned Agent | Workflow Pack | Notes |
| :--- | :--- | :--- | :--- |
| `#metrics-daily` | Analytics Agent | Web Research | Auto-posted daily KPIs and A/B results |
| `#ml-experiments` | ML Lead Agent | Development | Model experiments, evaluation results |
| `#pipeline-health` | Data Eng Agent | Development | Pipeline status, data quality alerts |

> **ML Eng Agent** and **NLP Agent** have no dedicated channels — they work as subordinates
> under ML Lead Agent on tasks delegated via `#ml-experiments`.

---

### 🔧 OPERATIONS Category
*Private — Ops team*

| Channel | Assigned Agent | Workflow Pack | Notes |
| :--- | :--- | :--- | :--- |
| `#🚨incidents` | Monitoring Agent | Development | P0 alerts, incident tracking, SLA breaches |
| `#deployments` | DevOps Lead Agent | Development | CI/CD runs, deployment status, infra changes |
| `#support-queue` | Support Agent | General | Internal tooling issues, agent support tickets |
| `#cost-tracking` | Finance Agent | Report | Monthly burn rate, vendor costs, budget alerts |

---

### 📈 GROWTH Category
*Private — Growth + Product + Data*

| Channel | Assigned Agent | Workflow Pack | Notes |
| :--- | :--- | :--- | :--- |
| `#🎉waitlist-wins` | Marketing Lead Agent | General | New signups, milestone celebrations |
| `#content-calendar` | Content Agent | General | Blog, social, newsletter schedule |
| `#partnerships` | Partnership Agent | Web Research | Influencer deals, B2B co-marketing |
| `#paid-ads` | Paid Ads Agent | Web Research | Google UAC, Meta, Apple Search Ads updates |

---

### 🌐 COMMUNITY Category
*Public — all server members*

| Channel | Assigned Agent | Workflow Pack | Notes |
| :--- | :--- | :--- | :--- |
| `#📋welcome` | *(no agent — static post)* | — | Welcome message pinned by setup script |
| `#general` | Support Agent | General | Community Q&A, general chat monitoring |
| `#early-access` | Support Agent | General | Early access user onboarding |
| `#feature-requests` | PM Agent | General | Captures user requests → feeds into roadmap |
| `#bug-reports` | QA Agent | General | User-reported bugs → fed into QA pipeline |

---

## 4. Agents Without Dedicated Channels (Subordinates)

These agents are real and active — they just don't have their own channel. They receive work
via subtask delegation from their department's lead agent.

| Agent | Department | Works Under |
| :--- | :--- | :--- |
| Docs Agent | Engineering | Architect Agent (`#arch-decisions`, `#code-review`) |
| ML Eng Agent | Data & AI | ML Lead Agent (`#ml-experiments`) |
| NLP Agent | Data & AI | ML Lead Agent (`#ml-experiments`) |

---

## 5. Full Agent Roster by Department

| Department | Agents |
| :--- | :--- |
| 👑 CEO Office | CEO Agent |
| ⚙️ Engineering | Architect Agent, Flutter Dev Agent, Backend Dev Agent, QA Agent, Security Agent, Docs Agent |
| 🧩 Product | PM Agent, UX Design Agent, Research Agent, Spec Agent, Copywriter Agent |
| 📊 Data & AI | ML Lead Agent, ML Eng Agent, NLP Agent, Data Eng Agent, Analytics Agent |
| 📈 Growth | Marketing Lead Agent, Content Agent, Paid Ads Agent, Partnership Agent |
| 🔧 Operations | DevOps Lead Agent, Finance Agent, Monitoring Agent, Support Agent |

**Total: 25 agents across 6 departments**

---

## 6. Founder Strategic Flow — The Chain Reaction

Start from a single message in `#ceo-briefings` to trigger a full cross-department workflow.

### Example: Launching a New Feature

**Step 1 — Vision (`#ceo-briefings`)**
> You: `"I want to add a premium subscription tier for law firms."`
> CEO Agent processes it, scores strategic value, delegates to PM Agent.

**Step 2 — Product Spec (`#feature-specs`)**
> PM Agent breaks it into a PRD.
> Spec Agent drafts acceptance criteria and API contracts.
> You react with feedback in the thread.

**Step 3 — Engineering (`#arch-decisions` + `#backend-dev`)**
> Architect Agent outlines DB changes and Stripe integration.
> Backend Dev Agent implements the API.
> QA Agent verifies in `#qa-testing`.

**Step 4 — Growth Launch (`#content-calendar`)**
> Content Agent prepares launch posts.
> Marketing Lead Agent plans the paid acquisition push in `#paid-ads`.
> Support Agent updates `#feature-requests` to "Implemented".

---

## 7. Discord Step Notifications (Auto-posted by Claw Empire)

The system automatically posts rich embed updates to the relevant channel at each step:

| Event | Channel |
| :--- | :--- |
| 🚀 Agent spawned on a task | Agent's assigned channel |
| 🏛️ Planning / review meeting started | `#ceo-briefings` |
| 💬 Agent speaks in meeting | `#ceo-briefings` |
| 📋 Subtask delegated to agent | Assigned agent's channel |
| 🔍 Task enters review | Agent's channel + `#code-review` |
| ✅ Task approved | `#decisions-log` |
| ✅ Task completed | Agent's channel + `#📣announcements` |
| 🚨 Task failed | `#🚨incidents` |
| ❌ Revision requested | `#code-review` |

No configuration needed — these fire automatically as long as the channel is mapped in Gateway Settings.

---

## 8. Operational Tips

- **Receive toggle ON** — enable for every channel where the agent should read and respond to messages.
- **`#ceo-briefings` is your HQ** — always start conversations there; the CEO Agent routes to the right department.
- **Discord Threads** — use threads in department channels to track multi-step task reasoning step by step.
- **Agent Self-Correction** — reply directly to an agent in their channel; they will pivot immediately.
- **`👑 CEO` role** — tag any Department Lead agent to force an immediate summary or review.
- **Workflow Pack = Development** for all engineering/technical channels; **Report** for summary/dashboard channels; **Web Research** for data and growth research channels.
