# LawUnbox HQ — Discord Setup & User Journey

This guide is customized for the **⚖️ LawUnbox HQ** server structure and your department-wise agents.

## 1. Prerequisites
- **Discord Bot Token** with `Message Content Intent` enabled.
- All agents in `agents/` must be registered in the dashboard.

## 2. Server Setup Wizard
1. Go to **Gateway Settings** > **Discord Setup (일괄 설정)**.
2. Enter your **Bot Token**.
3. Use the following mapping to connect your channels and agents:

### 👑 EXECUTIVE Category
| Channel | Assigned Agent | Workflow Pack |
| :--- | :--- | :--- |
| `#announcements` | CEO Agent | Report |
| `#ceo-briefings` | CEO Agent | General |
| `#decisions-log` | CEO Agent | Report |

### ⚙️ ENGINEERING Category
| Channel | Assigned Agent | Workflow Pack |
| :--- | :--- | :--- |
| `#arch-decisions` | Architect Agent | Development |
| `#flutter-dev` | Flutter Dev Agent | Development |
| `#backend-dev` | Backend Dev Agent | Development |
| `#qa-testing` | QA Agent | Development |
| `#security-alerts` | Security Agent | Development |
| `#code-review` | Architect Agent | Development |

### 🧩 PRODUCT Category
| Channel | Assigned Agent | Workflow Pack |
| :--- | :--- | :--- |
| `#roadmap` | PM Agent | Report |
| `#feature-specs` | Spec Agent | Report |
| `#ux-designs` | UX Design Agent | General |
| `#user-research` | Research Agent | Web Research |
| `#copy-review` | Copywriter Agent | General |

### 📊 DATA & AI Category
| Channel | Assigned Agent | Workflow Pack |
| :--- | :--- | :--- |
| `#metrics-daily` | Analytics Agent | Web Research |
| `#ml-experiments` | ML Lead | Development |
| `#pipeline-health` | Data Eng Agent | Development |

### 🔧 OPERATIONS Category
| Channel | Assigned Agent | Workflow Pack |
| :--- | :--- | :--- |
| `#🚨incidents` | Monitoring Agent | Development |
| `#deployments` | DevOps Lead | Development |
| `#support-queue` | Support Agent | General |
| `#cost-tracking` | Finance Agent | Report |

### 📈 GROWTH Category
| Channel | Assigned Agent | Workflow Pack |
| :--- | :--- | :--- |
| `#🎉waitlist-wins` | Support Agent | General |
| `#content-calendar` | Content Agent | General |
| `#partnerships` | Partnership Agent | Web Research |
| `#paid-ads` | Paid Ads Agent | Web Research |

## 4. Founder Strategic Flow (The Chain Reaction)

As a founder, you can trigger a "Chain Reaction" across your AI organization starting from a single message in Discord.

### Case: Launching a New Feature
1. **The Vision (`#ceo-briefings`):**
   - **Founder:** `"I want to add a premium subscription tier for law firms."`
   - **CEO Agent:** Processes the request, summarizes the strategic value, and notifies the PM Agent.

2.  **Product Specification (`#feature-specs`):**
    - **PM Agent:** Breaks down the high-level requirement into a detailed spec.
    - **Spec Agent:** Posts a draft in `#feature-specs` for your review.
    - **User:** Reacts or replies with feedback in the thread.

3.  **Engineering Execution (`#arch-decisions` & `#backend-dev`):**
    - **Architect Agent:** Takes the approved spec and outlines the DB changes (Stripe integration, user table updates) in `#arch-decisions`.
    - **Backend Dev Agent:** Implements the API changes in `#backend-dev`.
    - **QA Agent:** Verifies the deployment in `#qa-testing` and returns a report.

4.  **Growth & Launch (`#content-calendar`):**
    - **Content Agent:** Prepares announcement posts for the new feature and shares the schedule in `#content-calendar`.
    - **Support Agent:** Updates the `#feature-requests` status to "Implemented".

## 5. Direct Interaction & "Over-the-Shoulder" Monitoring

- **Discord Threads:** The best way to manage complex feature flows is through **Discord Threads**. When an agent starts a task, you can open the thread to see their step-by-step reasoning.
- **Agent Self-Correction:** If you see an agent making a mistake in `#backend-dev`, simply reply to them in Discord. They will read your correction and pivot immediately.
- **The "CEO" Role:** Since you have the `👑 CEO` role in Discord, you can tag any **Lead Agent** to force an immediate review or summary of any channel's activity.

## 6. Operational Tips
- **Direct Receive:** Ensure the "Receive" toggle is **ON** for all mapped channels in the Chat Editor.
- **Roles:** The system now resolves mentions like `[[@👑 CEO Agent]]` so the conversation remains human-readable.
- **Workflow Packs:** Choose the pack that best matches the channel's intent (e.g., use `Development` for all `#dev` channels).
