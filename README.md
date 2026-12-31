# Rayeva AI

**The AI drafts. The code checks.** Tools for a store that sells sustainable products: budget-checked proposals, product tags, support replies and order impact notes. Claude writes the drafts, and plain rules check every answer before it is saved.

![A draft that was over budget, next to the version the code brought down](docs/screenshot.png)

I first built this in February 2026 for an internship assignment from Rayeva, and rebuilt it on 31 December 2026. It is not used by the company.

## Demo

**[Open the live demo](https://rayeva-ai-demo.onrender.com)**. It sleeps when nobody uses it, so the first load can take a minute.

- **The demo does not use a live AI.** Its drafts come from simple sample rules, so strangers cannot spend money on an API key. The page says so. The checks are the same code either way.
- You get your own private data. It is deleted after about 30 idle minutes, or sooner if the demo is busy.
- Products, prices, customers and orders are made up.

## What the code checks

| Tool | Claude does | The code does |
| --- | --- | --- |
| **Proposal** | Picks products and quantities from a catalogue | Sets the prices, works out every total, and cuts quantities or drops products until the total fits the budget |
| **Product tags** | Picks a category, search tags and eco claims, with a quote for each claim | Drops any claim unless its quote is in the seller's text and names that claim without denying it ("not compostable") |
| **Support** | Works out what the customer is asking | Finds the order number, fills in order facts only for that customer's phone number, and flags complaints and refunds for a person |
| **Order impact** | Writes the note around placeholders, without seeing the figures | Calculates the figures, fills them in, and uses its own wording if the note adds a number |

An answer that is declined, cut off or the wrong shape is refused and logged, never saved.

### What the rebuild fixed

- Proposals could be saved over budget. The old check trusted the AI's own total, kept at least one of every product, and never looked again. A test now tries 3,000 random drafts.
- The AI made up prices. They now come from the catalogue.
- Anyone could ask the support bot about any order number.
- The page put AI and user text into the HTML, which allowed script injection.
- The impact formulas were called "research-backed" and had no source. They are now labelled as assumptions, and shown.

## Run it

Needs Node.js 22 or newer.

```bash
npm install
npm run demo        # http://localhost:3000, no database or key needed
```

With PostgreSQL and Claude:

```bash
cp .env.example .env   # set DATABASE_URL and USE_CLAUDE=true
ant auth login         # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm run db:deploy
npm run db:seed        # sample orders
npm start
```

With `USE_CLAUDE=false` it uses the sample rules and says so. Model: Claude Opus 5.6, which needs 30-day data retention. If a safety check declines a request, the API retries it on another Claude model.

## Tests

```bash
npm test            # no database or key needed
npm run test:db     # the same flows on PostgreSQL
```

GitHub runs both on every change, with lint, a dependency audit and a real start of the demo. The Claude tests go through the real SDK to a stand-in server that checks the request and sends back good and bad answers.

## Limits

- **Not yet run against the real Claude API.** The request format is tested, the quality of real answers is not.
- There is no sign-in. Outside the demo the server only listens on your own computer. Do not put that mode on the internet.
- The claim check reads words, not meaning. It shows the seller wrote the claim, not that it is true or covers the whole product, and unusual wording can still fool it. When unsure it drops the claim.
- The order impact page is meant for staff: it lists every order's items without asking for a phone number.
- The impact figures are placeholders. Do not quote them as real savings.
- Support is a test chat, not connected to WhatsApp. Flagging a message for a person only marks it; nobody is notified.
- The sustainability score uses my own points, not a standard.

## API

| Method | Path | Body |
| --- | --- | --- |
| POST | `/api/proposals/generate` | `clientName`, `industry`, `budgetLimit`, and optional `employees`, `sustainabilityPriority`, `requirements`, `preferredCategories`, `deliveryTimeline` |
| GET | `/api/proposals`, `/api/proposals/:id` | |
| POST | `/api/catalog/classify` | `name`, `description`, and optional `materials`, `brand`, `additionalInfo` |
| GET | `/api/catalog/products`, `/api/catalog/meta` | |
| POST | `/api/support/message` | `phone`, `message` |
| GET | `/api/impact/orders` | |
| POST | `/api/impact/:orderNumber` | |

Requests are limited per address. Behind a proxy, set `TRUST_PROXY_HOPS` to the number of proxies, or all visitors share one limit.

In the demo, send an `X-Visitor-Id` header with a random version 4 UUID.
