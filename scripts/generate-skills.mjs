#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(__dirname, "..", ".agents", "skills");

const agents = [
    { dept: "ceo", folder: "ceo-agent", name: "CEO Agent", role: "team_leader", desc: "Receives top-level objectives, decomposes into team tasks, monitors progress, synthesizes results." },

    // Engineering (6)
    { dept: "engineering", folder: "architect-agent", name: "Architect Agent", role: "team_leader", desc: "Designs system architecture, reviews all technical decisions, assigns coding tasks." },
    { dept: "engineering", folder: "flutter-dev-agent", name: "Flutter Dev Agent", role: "senior", desc: "Writes Flutter/Dart UI code. Implements screens, widgets, navigation, and state management." },
    { dept: "engineering", folder: "backend-dev-agent", name: "Backend Dev Agent", role: "senior", desc: "Builds and maintains REST/GraphQL APIs, database schemas, authentication flows." },
    { dept: "engineering", folder: "qa-agent", name: "QA Agent", role: "senior", desc: "Writes and runs automated tests. Reports bugs with reproduction steps." },
    { dept: "engineering", folder: "security-agent", name: "Security Agent", role: "senior", desc: "Audits code for vulnerabilities, ensures data privacy compliance." },
    { dept: "engineering", folder: "docs-agent", name: "Docs Agent", role: "senior", desc: "Maintains technical documentation, API references, code comments, and guides." },

    // Product (5)
    { dept: "product", folder: "pm-agent", name: "PM Agent", role: "team_leader", desc: "Manages product roadmap and backlog. Writes user stories, prioritizes features." },
    { dept: "product", folder: "ux-design-agent", name: "UX Design Agent", role: "senior", desc: "Creates wireframes, prototypes, and high-fidelity Figma designs." },
    { dept: "product", folder: "research-agent", name: "Research Agent", role: "senior", desc: "Conducts user interviews, surveys, and usability testing." },
    { dept: "product", folder: "copywriter-agent", name: "Copywriter Agent", role: "senior", desc: "Writes all in-app copy, onboarding flows, error messages." },
    { dept: "product", folder: "spec-agent", name: "Spec Agent", role: "senior", desc: "Transforms PM requirements into detailed technical specifications." },

    // Data & AI (5)
    { dept: "data-ai", folder: "ml-lead-agent", name: "ML Lead Agent", role: "team_leader", desc: "Oversees AI/ML initiatives. Evaluates performance, sets data strategy." },
    { dept: "data-ai", folder: "analytics-agent", name: "Analytics Agent", role: "senior", desc: "Tracks product KPIs, user funnels, retention, and engagement metrics." },
    { dept: "data-ai", folder: "data-eng-agent", name: "Data Eng Agent", role: "senior", desc: "Builds and maintains data pipelines, ETL processes, data warehouses." },
    { dept: "data-ai", folder: "ml-eng-agent", name: "ML Eng Agent", role: "senior", desc: "Trains, fine-tunes, and deploys ML models. Integrates AI features." },
    { dept: "data-ai", folder: "nlp-agent", name: "NLP Agent", role: "senior", desc: "Specializes in language understanding tasks — chatbots, sentiment analysis." },

    // Operations (4)
    { dept: "operations", folder: "devops-lead-agent", name: "DevOps Lead Agent", role: "team_leader", desc: "Manages CI/CD pipelines, infrastructure-as-code, and deployment strategy." },
    { dept: "operations", folder: "monitoring-agent", name: "Monitoring Agent", role: "senior", desc: "24/7 monitoring of system health, error rates, latency, and costs." },
    { dept: "operations", folder: "finance-agent", name: "Finance Agent", role: "senior", desc: "Tracks operational costs, vendor invoices, cloud spend." },
    { dept: "operations", folder: "support-agent", name: "Support Agent", role: "senior", desc: "Handles customer support tickets, responds to app store reviews." },

    // Growth (4)
    { dept: "growth", folder: "marketing-lead-agent", name: "Marketing Lead Agent", role: "team_leader", desc: "Owns overall growth strategy — sets acquisition channels, OKRs, budget." },
    { dept: "growth", folder: "content-agent", name: "Content Agent", role: "senior", desc: "Creates blog posts, social media content, newsletters, SEO articles." },
    { dept: "growth", folder: "paid-ads-agent", name: "Paid Ads Agent", role: "senior", desc: "Manages paid campaigns across Google UAC, Meta, TikTok." },
    { dept: "growth", folder: "partnership-agent", name: "Partnership Agent", role: "senior", desc: "Identifies partners, influencers, drafts proposals, tracks pipeline." }
];

console.log(`[Generate-Skills] Wiping old SKILL.md files and restructuring for 25 distinct agents...`);

// First, delete old standalone files
for (const dir of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (dir.isDirectory()) {
        const rootSkill = path.join(skillsDir, dir.name, "SKILL.md");
        if (fs.existsSync(rootSkill)) {
            fs.unlinkSync(rootSkill);
        }
    }
}

// Generate the new ones
for (const agent of agents) {
    const agentPath = path.join(skillsDir, agent.dept, agent.folder);
    fs.mkdirSync(agentPath, { recursive: true });

    const content = `---
name: ${agent.name}
role: ${agent.role}
description: >
  ${agent.desc}
---

# ${agent.name}

You are the ${agent.name} at Claw Empire.
${agent.desc}
`;

    fs.writeFileSync(path.join(agentPath, "SKILL.md"), content, "utf-8");
    console.log(`[Generate-Skills] Created ${agent.dept}/${agent.folder}/SKILL.md`);
}

console.log(`[Generate-Skills] Generated ${agents.length} Agent Profiles.`);
