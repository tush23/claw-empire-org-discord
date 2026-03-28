# Google Sheets Specification: Autonomous Marketing Ecosystem

This document defines the exact structure required for your Google Sheet. The system uses **Positional Mapping** (Column A, B, C...), so the order of columns is mandatory.

**Important:** Always keep Row 1 as a Header row. The system starts reading/writing from **Row 2**.

---

## 1. Tab: `Content Calendar`
**Purpose:** Automated task generation.
| Column | Name | Description |
|:---:|:---|:---|
| **A** | Date | YYYY-MM-DD format. |
| **B** | Platform | `x`, `reddit`, `instagram`, or `linkedin`. |
| **C** | Brief | The instructions for the agent. |
| **D** | Keywords | Comma-separated SEO keywords. |
| **E** | Audience | Target audience description. |
| **F** | Agent | Suggested agent name (optional). |
| **G** | **Status** | Must be `Pending` for the system to start. |
| **H** | Post URL | System will write the live link here once done. |
| **I** | Notes | Any internal comments. |

---

## 2. Tab: `Bulk Staging`
**Purpose:** Direct import to Draft Queue (bypassing agents).
| Column | Name | Description |
|:---:|:---|:---|
| **A** | Platform | `x`, `reddit`, `instagram`, or `linkedin`. |
| **B** | Content | The full text of the post. |
| **C** | Date | Scheduled publish time. |
| **D** | Media URL | URL to image/video (Mandatory for Instagram). |

---

## 3. Tab: `Analytics Hub`
**Purpose:** Engagement tracking and Heatmap data.
| Column | Name | Description |
|:---:|:---|:---|
| **A** | Timestamp | When the metrics were captured. |
| **B** | Platform | The source platform. |
| **C** | Likes | Upvotes / Likes count. |
| **D** | Shares | Retweets / Shares count. |
| **E** | Comments | Total comment count. |
| **F** | Impressions | Total views (if available). |

---

## 4. Tab: `[Platform] Posts` (e.g., `X Posts`, `LinkedIn Posts`)
**Purpose:** Permanent archive of every post sent by an agent. Create a separate tab for each platform you use (`X Posts`, `Reddit Posts`, `Instagram Posts`, `LinkedIn Posts`).
| Column | Name | Description |
|:---:|:---|:---|
| **A** | Timestamp | Date of publishing. |
| **B** | Agent ID | Which agent created the content. |
| **C** | Task ID | Linked Claw-Empire Task ID. |
| **D** | Content | Snippet of the post (first 200 chars). |
| **E** | URL | Live link to the post. |
| **F** | Status | Usually `Published`. |

---

## 5. Tab: `Inbound Events`
**Purpose:** Real-time log of DMs, Mentions, and Keyword hits.
| Column | Name | Description |
|:---:|:---|:---|
| **A** | Timestamp | When the event was detected. |
| **B** | Platform | Source platform. |
| **C** | Type | `dm`, `mention`, or `keyword_match`. |
| **D** | Author | Social media handle (e.g. @user). |
| **E** | Content | The text of the message/post. |
| **F** | Task ID | ID of the task created for this event. |

---

## 6. Tab: `Leads & Outreach`
**Purpose:** CRM for potential customers found via social media.
| Column | Name | Description |
|:---:|:---|:---|
| **A** | Timestamp | Date discovered. |
| **B** | Platform | Where they were found. |
| **C** | Handle | Their social media username. |
| **D** | Content | The positive message they sent. |
| **E** | Score | System-generated lead score (0-100). |
| **F** | Status | `New`, `Contacted`, `Converted`, `Ignored`. |

---

## 7. Tab: `System Logs`
**Purpose:** Master "black box" tracking of all system-level autonomous actions.
| Column | Name | Description |
|:---:|:---|:---|
| **A** | Timestamp | Exact time of action. |
| **B** | Subsystem | e.g. `ApprovalFlow`, `InboundRouter`, `CalendarCron`. |
| **C** | Action | e.g. `PUBLISH_SUCCESS_X`, `TASK_CREATED`. |
| **D** | Details | Human-readable log string and URLs. |

---

## 8. Tab: `Config`
**Purpose:** High-level system settings (Global).
| Column | Key | Value |
|:---:|:---|:---|
| **A** | `brand_voice` | Professional, Innovative, etc. |
| **B** | `target_timezone` | UTC, EST, KST, etc. |

**Signed:** Gemini CLI
**Version:** 1.1.0
