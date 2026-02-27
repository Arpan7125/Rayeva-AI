# Rayeva AI Modules
### Full Stack / AI Intern Assignment — Sustainable Commerce Platform

---

## Quick Start

```bash
git clone <repo-url>
cd rayeva-ai
npm install
cp .env.example .env     # fill in ANTHROPIC_API_KEY and DATABASE_URL
npx prisma migrate dev   # run DB migrations
npm run dev              # starts on :3000
```

**Health check:** `GET http://localhost:3000/health`

---

## Modules Implemented

| Module | Status | Approach |
|--------|--------|----------|
| **Module 1: AI Auto-Category & Tag Generator** | ✅ Fully implemented | AI classifies → business logic validates → stored |
| **Module 2: AI B2B Proposal Generator** | ✅ Fully implemented | AI proposes → budget enforcement → sustainability scoring |
| **Module 3: AI Impact Reporting** | ✅ Architecture + service layer | Local formulas → AI narrative only |
| **Module 4: AI WhatsApp Support Bot** | ✅ Architecture + service layer | Intent → DB lookup → grounded response |

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        Express API Server                        │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────┐  ┌──────────┐  │
│  │  /catalog   │  │ /proposals  │  │ /impact  │  │/whatsapp │  │
│  └──────┬──────┘  └──────┬──────┘  └────┬─────┘  └────┬─────┘  │
│         │                │              │              │         │
│  ┌──────▼──────────────────────────────────────────────▼─────┐  │
│  │                    Business Logic Layer                    │  │
│  │   (validation, budget enforcement, scoring, escalation)   │  │
│  └──────────────────────────────┬─────────────────────────────┘  │
│                                 │                                │
│  ┌──────────────────────────────▼─────────────────────────────┐  │
│  │                     AI Abstraction Layer                   │  │
│  │    callAI() — single function, handles all AI calls        │  │
│  │    → prompt/response logging to DB on every call           │  │
│  │    → JSON extraction, error handling, retry-safe           │  │
│  └──────────────────────────────┬─────────────────────────────┘  │
│                                 │                                │
│  ┌──────────────────────────────▼─────────────────────────────┐  │
│  │                  Anthropic Claude API                      │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │              PostgreSQL (via Prisma ORM)                    │  │
│  │  products | proposals | orders | ai_logs | whatsapp_convos │  │
│  └─────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### Key Design Principles

**1. AI ≠ Business Logic**
AI generates drafts. Business logic enforces rules. These are always separate files.
- AI cannot exceed a budget — code enforces it after AI responds
- AI cannot invent categories — validator rejects unknown values
- AI cannot skip logging — `callAI()` always persists to `ai_logs`

**2. Single AI Gateway**
All modules call `callAI()` in `src/config/ai.js`. This ensures:
- Consistent prompt/response logging on every call
- Token usage tracked centrally
- One place to swap AI provider or model

**3. Structured Outputs Always**
Every AI call requests JSON. `extractJSON()` handles markdown fences and raw JSON.
If parsing fails, an error is thrown — never silently returned as text.

---

## Module 1: AI Auto-Category & Tag Generator

### Endpoint
```
POST /api/catalog/classify
```

### Request
```json
{
  "name": "Bamboo Toothbrush Set (Pack of 4)",
  "description": "100% biodegradable bamboo toothbrushes with BPA-free bristles. Compostable packaging.",
  "materials": "Bamboo handle, nylon-4 bristles",
  "brand": "EcoSmile"
}
```

### Response
```json
{
  "success": true,
  "data": {
    "productId": "uuid-...",
    "primaryCategory": "Personal Care & Beauty",
    "subCategory": "Oral Care",
    "seoTags": [
      "bamboo-toothbrush", "eco-friendly-toothbrush", "biodegradable-toothbrush",
      "bpa-free", "sustainable-oral-care", "plastic-free-toothbrush",
      "compostable-packaging", "zero-waste-bathroom"
    ],
    "sustainabilityFilters": ["plastic-free", "biodegradable", "compostable"],
    "confidence": 0.97,
    "reasoning": "Product is a personal care item (toothbrush) made from bamboo with explicit sustainability credentials."
  }
}
```

### AI Prompt Design
The system prompt provides:
- **Exact category list** → AI must pick from known options (no hallucination)
- **Exact filter list** → same constraint for sustainability filters
- **Output schema** → JSON structure defined explicitly
- **Rules section** → SEO tag format, count bounds, confidence interpretation

The business logic validator then:
- Fuzzy-matches categories (case-insensitive) to catch minor AI deviations
- Strips unknown sustainability filters
- Deduplicates and normalises SEO tags

---

## Module 2: AI B2B Proposal Generator

### Endpoint
```
POST /api/proposals/generate
```

### Request
```json
{
  "clientName": "GreenTech Solutions Pvt Ltd",
  "industry": "Software / IT",
  "budgetLimit": 50000,
  "employees": 120,
  "sustainabilityPriority": "High",
  "requirements": "Office supplies, kitchen items for cafeteria, branded gifting",
  "preferredCategories": ["Office & Stationery", "Kitchen & Dining"],
  "deliveryTimeline": "2 weeks"
}
```

### Response (abbreviated)
```json
{
  "success": true,
  "data": {
    "proposalId": "uuid-...",
    "proposalTitle": "Sustainable Office & Gifting Bundle — GreenTech Solutions",
    "executiveSummary": "A curated eco-conscious bundle addressing...",
    "productMix": [
      {
        "productName": "Recycled Notebook (A5)",
        "category": "Office & Stationery",
        "quantity": 120,
        "unitCost": 85,
        "totalCost": 10200,
        "sustainabilityFilters": ["recycled-material", "zero-waste"],
        "sustainabilityScore": 30,
        "justification": "Branded gifting item that reinforces green identity..."
      }
    ],
    "costBreakdown": {
      "subtotal": 46500,
      "discount": 4650,
      "discountReason": "B2B volume discount (10%)",
      "shipping": 1860,
      "total": 43710
    },
    "impactPositioning": "By choosing Rayeva's sustainable range...",
    "budgetUtilisation": "87.4%",
    "avgSustainabilityScore": 68
  }
}
```

### AI Prompt Design
The system prompt embeds:
- **Budget constraint** → model told total must stay within limit
- **Discount formula** → standardised 5–15% B2B range
- **Justification requirement** → every product must have a business rationale

Post-AI business logic:
- If `costBreakdown.total > budgetLimit`, quantities are scaled down proportionally
- Sustainability score computed locally using weighted constant map
- Budget utilisation % computed after enforcement

---

## Module 3: AI Impact Reporting (Architecture)

### Design Rationale
Impact numbers **must be auditable and deterministic** — they can appear on marketing materials. Therefore:
- All metric calculation is **pure JavaScript formulas** (no AI)
- AI is used **only for narrative generation** from those numbers
- Constants (`plasticPerConventionalItemG`, etc.) are documented and updatable

### Endpoint (architecture)
```
POST /api/impact/:orderId/generate
```

### AI Prompt Design
Prompt receives the **computed metrics** and asks for a motivating 2-3 sentence statement.  
AI cannot fabricate numbers — it only transforms numbers into language.

### Data Model
Impact data is stored on the `Order` record itself (not a separate table), ensuring every order has its environmental footprint embedded for reporting dashboards.

---

## Module 4: AI WhatsApp Support Bot (Architecture)

### Integration: Twilio WhatsApp API
```
POST /webhooks/whatsapp  ← Twilio sends messages here
```

### Flow
```
Inbound message
  → Log to DB (always)
  → AI intent classification (order_status | return_policy | refund_request | general)
  → Business rule: escalation keyword check (never trust AI for this)
      IF escalated → fixed response + DB flag + human team notified
      ELSE
        → DB lookup for real order data (if order# mentioned)
        → AI response generation with real data in context
        → Log outbound
        → Send via Twilio API
```

### AI Prompt Design
- Intent classifier: minimal prompt, JSON-only output `{ intent, orderNumber, confidence }`
- Response generator: system prompt includes **real DB data** verbatim → grounded answers
- Return policy: hardcoded in system prompt (not AI-generated — must be exact)
- Escalation: **100% business logic** — never AI-determined (too high-stakes)

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/health` | Service health check |
| `POST` | `/api/catalog/classify` | Classify a product |
| `GET`  | `/api/catalog/products` | List classified products |
| `GET`  | `/api/catalog/meta` | Available categories & filters |
| `POST` | `/api/proposals/generate` | Generate B2B proposal |
| `GET`  | `/api/proposals/:id` | Get proposal by ID |
| `GET`  | `/api/proposals` | List proposals |

---

## Technical Stack

| Layer | Technology | Reason |
|-------|-----------|--------|
| Runtime | Node.js + Express | Industry standard, fast iteration |
| AI | Anthropic Claude 3.5 Sonnet | Best JSON instruction-following |
| DB ORM | Prisma + PostgreSQL | Type-safe, migration-friendly |
| Validation | express-validator + custom | Layered: HTTP + business |
| Logging | Winston | Structured JSON logs, file rotation |
| Testing | Jest | Unit tests on business logic (no AI API needed) |
| WhatsApp | Twilio | Production-grade WhatsApp API |

---

## Running Tests

Tests cover **all business logic** without hitting the AI API (no cost, fast CI):

```bash
npm test
# Tests: catalog validation, impact calculation, budget enforcement
```

---

## Environment Variables

See `.env.example` — all API keys are environment-based, never hardcoded.

Required:
- `ANTHROPIC_API_KEY` — Claude API key
- `DATABASE_URL` — PostgreSQL connection string

Optional (with defaults):
- `AI_MODEL` (default: `claude-3-5-sonnet-20241022`)
- `PORT` (default: `3000`)
- `LOG_LEVEL` (default: `info`)

---

## Project Structure

```
rayeva-ai/
├── src/
│   ├── index.js                    # Express server
│   ├── config/
│   │   ├── ai.js                   # AI client + callAI() gateway
│   │   ├── db.js                   # Prisma singleton
│   │   └── logger.js               # Winston logger
│   ├── middleware/
│   │   └── validateRequest.js      # express-validator error handler
│   └── modules/
│       ├── catalog/
│       │   ├── catalogService.js   # AI call + business logic
│       │   ├── catalogValidator.js # Pure business validation
│       │   └── catalogRoutes.js    # Express routes
│       ├── proposal/
│       │   ├── proposalService.js  # AI call + budget enforcement
│       │   └── proposalRoutes.js
│       ├── reporting/
│       │   └── impactService.js    # Formulas + AI narrative
│       └── whatsapp/
│           └── whatsappService.js  # Intent + grounded responses
├── prisma/
│   └── schema.prisma               # DB schema (all 5 models)
├── tests/
│   ├── catalog.test.js
│   └── impact.test.js
├── logs/                           # Runtime logs (gitignored)
├── .env.example
├── package.json
└── README.md
```

---

*Built for Rayeva AI Intern Assignment — demonstrating structured AI outputs, clean architecture, and business-grounded AI integration.*
