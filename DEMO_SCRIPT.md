# Rayeva AI — Demo Video Script
## Total Duration: ~4 minutes

---

## SCENE 1: Tests Passing (30 seconds)
**What to show:** Terminal with tests running

1. Open a terminal in VS Code
2. Run:
   ```
   cd rayeva-ai
   npm test
   ```
3. **Narrate:** "First, let me show that all unit tests pass. We have 11 tests covering the catalog validator — which checks AI output against business rules — and the impact metrics calculator, which uses deterministic formulas to compute environmental impact."
4. **Point out:** "All 11 tests pass with coverage — notice the tests are pure business logic, no AI calls needed."

---

## SCENE 2: Catalog Classifier (60 seconds)
**What to show:** The frontend at http://localhost:3000

1. Open browser to **http://localhost:3000**
2. The form is pre-filled with "Bamboo Cutlery Travel Set"
3. Click **"Classify with AI"**
4. **Narrate while loading:** "Module 1 is the AI Auto-Category & Tag Generator. When I submit a product, the flow is:
   - Express validates the input
   - The service builds a structured prompt with our predefined taxonomy
   - Claude classifies it and returns JSON
   - Business logic in `catalogValidator.js` validates the AI output — rejecting unknown categories, deduplicating tags, clamping confidence scores
   - The validated result is stored in PostgreSQL"

5. **When result appears, point out:**
   - The primary category & sub-category
   - The confidence score bar
   - The SEO tags (lowercase, hyphenated, SEO-optimised)
   - The sustainability filters (only valid ones from our predefined list)
   - The AI reasoning

---

## SCENE 3: B2B Proposal Generator (60 seconds)
**What to show:** Click the "02 B2B Proposals" tab

1. The form is pre-filled with "GreenTech Solutions" — ₹75,000 budget
2. Click **"Generate Proposal"**
3. **Narrate while loading:** "Module 2 generates a full B2B procurement proposal. The key design principle: AI proposes, but business logic enforces:
   - Budget enforcement happens in `proposalService.js` — if AI exceeds the budget, quantities are scaled down proportionally
   - Sustainability scores are computed locally using weighted filters, not by the AI
   - Discounts and shipping are validated against business rules"

4. **When result appears, point out:**
   - The 3 stat cards: Total Cost, Budget Utilisation, Sustainability Score
   - The product mix table with quantities and costs
   - The discount line
   - The sustainability impact narrative

---

## SCENE 4: Prisma Studio — AI Logs (30 seconds)
**What to show:** Prisma Studio at http://localhost:5555

1. Open browser to **http://localhost:5555**
2. Click on the **`AiLog`** table
3. **Narrate:** "Every single AI call is automatically logged via our `callAI()` abstraction layer. You can see:
   - The module that made the call (catalog, proposal)
   - The full prompt and response
   - Token usage (prompt tokens, output tokens)
   - Latency in milliseconds
   - Whether it succeeded or failed"
4. **Scroll through the logs** — show the rows populating from the calls you just made

---

## SCENE 5: Architecture Walkthrough (60 seconds)
**What to show:** README.md in VS Code

1. Open `README.md` and scroll to the **Architecture Overview** diagram
2. **Narrate the layers:**
   - **"Top layer is Express API** — handles routing, validation, rate limiting"
   - **"Below that is the Business Logic Layer** — this is crucial. AI does NOT make business decisions. Budget enforcement, category validation, sustainability scoring, escalation detection — all pure code, fully testable"
   - **"The AI Abstraction Layer** is a single function, `callAI()`. Every module calls it. It handles prompt construction, JSON extraction, error handling, and automatically logs every call to the database"
   - **"At the bottom, Claude API** for intelligence, and **PostgreSQL via Prisma** for persistence"

3. **Key takeaway:** "The architecture separates AI from business logic. AI generates drafts. Code enforces rules. This makes it testable, auditable, and safe."

---

## Recording Tips

- Use **OBS Studio** (free) or **Windows Game Bar** (Win+G) to record
- Set resolution to **1920x1080**
- Use a clean browser with no distracting tabs/bookmarks
- Keep VS Code in a dark theme for consistency with the frontend
- Speak clearly and at a moderate pace
- The frontend has a dark theme with green accents — it looks great on screen

## Quick Commands Reference

```bash
# Terminal 1: Run tests
npm test

# Terminal 2: Start server (already running)
node src/index.js       # runs on http://localhost:3000

# Terminal 3: Prisma Studio (already running)
npx prisma studio       # runs on http://localhost:5555
```

## URLs to Have Ready
- Frontend: http://localhost:3000
- Prisma Studio: http://localhost:5555
