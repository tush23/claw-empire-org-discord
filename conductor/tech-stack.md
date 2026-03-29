# Tech Stack: AION

## Frontend
- **Framework:** React 19
- **Build Tool:** Vite 7
- **Styling:** Tailwind CSS 4
- **Language:** TypeScript 5.9
- **Visual Engine:** PixiJS 8 (Pixel Art Engine)
- **Icons:** Lucide React
- **Routing:** React Router 7

## Backend
- **Framework:** Express 5
- **Database:** SQLite (zero-config embedded DB). Uses a physical file-per-organization isolation pattern managed via `AsyncLocalStorage` scoping.
- **Security:** `scrypt` password hashing, session-based cookie authentication, and dynamic CSRF protection.
- **Real-time Communication:** WebSocket (ws)
- **Validation:** Zod 4

## Export & Integration
- **PowerPoint Generation:** PptxGenJS
- **CLI Orchestration:** Custom logic for Claude Code, Codex CLI, Gemini CLI, etc.
- **OAuth 2.0 & External APIs:**
  - **Social:** X (Twitter) v2, Instagram Graph API, Reddit API, Threads API
  - **Productivity:** Google Sheets API v4
