# PayoffPilot

PayoffPilot takes your loans and cards, simulates your payments month by month, and tells you the month you will be debt-free, how much interest you will pay, and which debt your extra money should go to first.

**Live demo:** https://payoff-pilot.onrender.com (log in with `demo@payoffpilot.app` / `demo1234`, or click "Try the demo account"). It runs on Render's free plan, so the first load after a quiet spell can take about a minute.

![Plan comparison with the balance chart](docs/screenshots/plan.png)

## The problem

A lot of people around me have three or four debts running at once: a credit card, a personal loan, an education loan, a bike loan, a "no-cost" phone EMI. Most of them pay the minimum on each one every month. They do not know when it will all end, and when they get a bonus or save a little extra, they do not know where it helps the most.

The usual advice is either "pay the highest interest first" (Avalanche) or "pay the smallest balance first" (Snowball). I wanted to see the actual numbers for a real set of Indian debts, check whether there is an order that beats both, and answer questions like "how much do I need to pay each month to be free by December 2028?".

## Features

- **Accounts**: register and log in with email and password. Passwords are hashed with bcrypt, sessions use JWT. A duplicate email gets a 409, a wrong password gets a 401, and login/register are rate limited.
- **Debts**: add, edit and delete debts with a name, type (credit card, personal loan, education loan, vehicle loan, home loan, EMI/BNPL, other), balance, APR and minimum payment. Each user only ever sees their own debts; anyone else's debt id returns 404.
- **Dashboard**: total balance, total minimums, balance-weighted APR and this month's interest.
- **Plan**: enter a monthly budget and see Avalanche, Snowball and Smart side by side: debt-free month, months taken, total interest, interest saved compared with paying minimums only. The best one is highlighted, and when Smart finds nothing better than Avalanche, the page says so.
- **Balance chart**: total balance over time for each strategy, plus the "minimums only" line.
- **Payoff timeline** and a **month-by-month schedule** (collapsible, one year per page) with payment, interest and balance for every debt.
- **What-if slider**: "what if I paid ₹X more?" shows months and rupees saved. Requests are debounced and stale answers are ignored.
- **Target date budget finder**: pick a month, get the smallest monthly budget (to the nearest ₹100) that clears everything by then.
- **Saved plans**: save a snapshot of a plan, list them, reopen one with today's debts, delete.
- Loading, error and empty states on every page, a 404 page, and a layout that works down to 390px wide.

## Tech stack

| Part | What I used |
| --- | --- |
| Frontend | React 19, React Router 7, Recharts, Vite |
| Backend | Node.js (22 or newer), Express 5 |
| Database | MongoDB with Mongoose 9 |
| Validation | zod 4 on every request, Mongoose schema rules as a second layer |
| Security | bcryptjs, jsonwebtoken, helmet, CORS limited to `CLIENT_URL`, express-rate-limit |
| Testing | Node's built-in test runner, supertest, mongodb-memory-server |
| Code style | ESLint and Prettier |

## Architecture

```
payoff-pilot/
├── package.json              scripts that run both halves (dev, test, lint, build, seed)
├── render.yaml               one Render web service for API + React app
├── server/
│   ├── src/
│   │   ├── engine/           the payoff simulation: pure functions, no Express, no MongoDB
│   │   │   ├── money.js        paise conversion, interest rounding, ₹ formatting
│   │   │   ├── months.js       "YYYY-MM" month arithmetic
│   │   │   ├── simulate.js     the month loop, minimum-only baseline, scoring
│   │   │   ├── strategies.js   Avalanche and Snowball orders
│   │   │   ├── smartSearch.js  branch-and-bound search over priority orders
│   │   │   ├── guards.js       input checks and the error messages for impossible plans
│   │   │   ├── plan.js         buildPlan, whatIf, findBudgetForTarget
│   │   │   └── index.js
│   │   ├── config/           env checking (zod) and the database connection
│   │   ├── middleware/       auth, validate, rate limit, error handler
│   │   ├── models/           User, Debt, SavedPlan
│   │   ├── validators/       zod schemas for each request
│   │   ├── controllers/      auth, debts, plans
│   │   ├── routes/
│   │   ├── app.js            builds the Express app (also used by the tests)
│   │   ├── server.js         connects to MongoDB and starts listening
│   │   ├── seed.js           creates or resets the demo account
│   │   └── demoDebts.js
│   └── tests/                engine unit tests and API tests
├── client/
│   └── src/
│       ├── pages/            Auth, Dashboard, Plan, SavedPlans, NotFound
│       ├── components/       DebtForm, StrategyCards, BalanceChart, WhatIfPanel, ...
│       ├── lib/              api helper, ₹ and month formatting, debounce hook
│       └── AuthContext.jsx
└── docs/screenshots/
```

### A request, start to finish

Take `POST /api/plan` with `{ "budget": 30000 }`:

1. `requireAuth` checks the JWT and loads the user.
2. `validate(planSchema)` checks the body with zod. A bad budget stops here with a 400 and one message per field.
3. The controller loads that user's debts from MongoDB and turns them into plain objects.
4. `buildPlan()` from the engine runs all three strategies and the minimum-only baseline.
5. If the plan is impossible (budget below the minimums, a debt that never shrinks, more than 50 years), the engine throws a `PlanError` with a code, and the error handler turns it into a 422.
6. Every error, from any layer, leaves through one error handler in the same shape: `{ "error": "...", "details": [...] }`.

### Why the engine is pure and works in paise

I kept the engine free of Express and MongoDB on purpose. It takes numbers and returns numbers, so I could test it with hand-worked examples and a brute-force checker without starting a server or a database. It also does not read the clock: the start month is passed in, so a test written today still passes next year.

All money inside the engine is an integer number of paise. Floats drift: `0.1 + 0.2` is not `0.3`, and over 60 or 600 months small errors pile up. With integers, every month's interest is rounded once to the nearest paisa (like a bank statement), and the totals always add up exactly. The API converts back to rupees only at the edge.

## How the simulation works

Every month, in this order:

1. Interest is added to each open debt on its opening balance: `round(balance × APR / 12 / 100)` paise.
2. The minimum is paid on every open debt (never more than it owes).
3. Whatever is left of the budget goes to the current **target** debt. If the target closes and money is still left, it spills over to the next target in the same month.

When a debt is paid off, its minimum is not spent anywhere else, so it automatically becomes part of the money for the next target. That is the "rollover" that makes these plans so much faster than paying minimums.

One thing I noticed while testing: the full budget is spent every month except the last. So months to debt-free is always `ceil(total paid / budget)`, which means the plan with the least interest is also never slower. That is why Smart ranks by interest first.

### Avalanche

Target the highest APR first. Ties go to the smaller balance.

### Snowball

Target the smallest balance first. Ties go to the higher APR. It usually costs more interest, but you close debts sooner, which some people need for motivation.

### Smart

Smart does not use a rule. It tries every possible priority order (5 debts have 120 orders, 8 debts have 40,320) and keeps the one with the least total interest, then the earliest debt-free month, then the order that closes debts earliest overall.

Trying every order naively would mean simulating 40,320 full plans, so I used **branch and bound**:

- The search builds an order one debt at a time, depth first. For the partial order "card, then bike", I simulate until the bike is paid off and pause there.
- Everything up to that moment depends only on that partial order, so the interest paid so far is fixed. Later months can only add more interest.
- If that interest is already more than the best complete plan found so far, no order starting with "card, then bike" can win, and the whole branch is skipped.
- Avalanche and Snowball results are used as the first "best", so pruning starts working from the first branch. Children are tried in Avalanche order, which finds good plans early.
- Debts that were already paid off by their own minimums are not branched on, because where they sit in the rest of the order changes nothing.

On the demo data at ₹30,000 a month, Smart simulated **9 of the 120 orders**, cut **21 branches** early, and took about **0.1 ms**. On a random set of 8 debts, the worst case I measured was 4,458 of 40,320 orders in about 4 ms.

Above 8 debts Smart uses the Avalanche order and the API says so (`search.skipped` with a reason).

**What I found:** Smart usually agrees with Avalanche, and the app says "Smart matches Avalanche" instead of pretending it found something new. I ran about 20,000 random debt sets through it. Smart beat Avalanche in about 4% of them, always by less than ₹1, and only because of paisa rounding when two debts share the same APR. With 2 or 3 debts at different APRs it never beat Avalanche in 60,000 tries. So for this model, Avalanche is essentially optimal, and Smart is a way to prove that for your own numbers rather than trust a rule of thumb. There is a test with a crafted case where Smart wins by 1 paisa, and a brute-force test that checks Smart against every order.

### Interest saved vs minimums only

The baseline pays each debt only its own minimum, with no rollover. If any minimum is below that debt's interest, the baseline never ends and the app says so instead of showing a fake number.

### What-if

The same simulation run twice, at the budget and at the budget plus the extra. More money never makes a plan longer or costlier (there is a test for this for every strategy), so the slider always moves in the direction you expect.

### Target date budget finder

Months to debt-free can only go down as the budget goes up, so I binary search the budget in steps of ₹100:

- Lower bound: the sum of the minimums, rounded up to ₹100. If that already meets the date, the answer is "your minimums are enough".
- Upper bound: the total balance plus one month of interest, which always clears everything in the first month.
- Each step simulates the middle budget and keeps the half that still contains the answer. With the demo data it needs about 14 simulations.
- The test checks both sides: the answer meets the date, and ₹100 less misses it.

A target before the first payment month is reported as impossible.

### Guards

| Case | Response |
| --- | --- |
| No debts, or all balances are zero | 422 `NO_DEBTS` |
| Budget below the sum of minimums | 422 `BUDGET_BELOW_MINIMUMS`, with the amount needed |
| A debt whose minimum does not cover its interest and there is no extra money to reach it | 422 `DEBT_NEVER_SHRINKS`, naming the debt |
| Not paid off within 600 months | 422 `TOO_LONG`: "won't be paid off within 50 years at this budget", naming any debt whose minimum is below its interest |
| Wrong types, too many decimals, APR over 100, bad month | 400 with a message per field |

## Running it locally

You need Node.js 22 or newer and MongoDB (a local `mongod` or a free MongoDB Atlas cluster).

```bash
git clone <this repo>
cd payoff-pilot
npm run install:all                 # installs root, server and client packages

cp server/.env.example server/.env  # then set JWT_SECRET (and MONGO_URI if you use Atlas)
npm run seed                        # creates the demo account
npm run dev                         # API on http://localhost:5050, app on http://localhost:5173
```

If you do not have MongoDB running as a service, you can start one in a folder of your choice:

```bash
mkdir -p ~/payoff-db && mongod --dbpath ~/payoff-db
```

For Atlas, put the connection string in `MONGO_URI`, for example `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/payoff-pilot`.

To run it the way it runs in production (one server for the API and the app):

```bash
npm run build
NODE_ENV=production npm start       # http://localhost:5050
```

I use port 5050 because macOS keeps port 5000 for AirPlay.

### Demo login

| Email | Password |
| --- | --- |
| `demo@payoffpilot.app` | `demo1234` |

The login page also has a "Try the demo account" button. The demo user has five debts:

| Debt | Balance | APR | Minimum |
| --- | --- | --- | --- |
| HDFC credit card | ₹85,000 | 42% | ₹4,250 |
| Personal loan | ₹2,40,000 | 14% | ₹8,200 |
| Education loan | ₹4,10,000 | 9.5% | ₹6,100 |
| Bike loan | ₹62,000 | 11% | ₹3,100 |
| Phone EMI | ₹18,000 | 16% | ₹2,000 |

`npm run seed` can be run any number of times: it resets the demo user's debts and saved plans to this state.

With a budget of ₹30,000 a month starting January 2027:

| Strategy | Debt-free | Total interest |
| --- | --- | --- |
| Minimums only | Jan 2035 | ₹3,04,710 |
| Avalanche | Aug 2029 (32 months) | ₹1,37,880 |
| Snowball | Sep 2029 (33 months) | ₹1,49,529 |
| Smart | Aug 2029, same as Avalanche | ₹1,37,880 |

### Environment variables

`server/.env` (see `server/.env.example`). They are checked with zod when the server starts, and it refuses to start with a clear list of problems.

| Name | Default | Meaning |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` also serves `client/dist` |
| `PORT` | `5050` | API port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/payoff-pilot` | Must start with `mongodb://` or `mongodb+srv://` |
| `JWT_SECRET` | none, required | At least 16 characters |
| `JWT_EXPIRES_IN` | `7d` | How long a login lasts |
| `CLIENT_URL` | `http://localhost:5173` | The only origin CORS allows |
| `AUTH_RATE_LIMIT` | `20` | Login/register attempts per IP per 15 minutes |

`client/.env` is optional: `VITE_API_URL` is only needed if the API runs on a different address.

### API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Log in |
| GET | `/api/auth/me` | The logged-in user |
| GET, POST | `/api/debts` | List or add debts |
| GET, PUT, DELETE | `/api/debts/:id` | One debt |
| POST | `/api/plan` | Full plan `{ budget, startMonth? }` |
| POST | `/api/plan/what-if` | `{ budget, extra, strategy?, startMonth? }` |
| POST | `/api/plan/target` | `{ targetMonth, strategy?, startMonth? }` |
| GET, POST | `/api/plans` | List or save plan snapshots |
| DELETE | `/api/plans/:id` | Delete a saved plan |

### Deploying

`render.yaml` describes one free Render web service in Singapore. It installs the server and client, builds the React app, runs the seed and starts Express, which serves both the API and the app. Render asks for `MONGO_URI` (an Atlas connection string) and generates `JWT_SECRET` itself.

## Screenshots

| Dashboard | Validation |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Form validation](docs/screenshots/validation.png) |

| What-if and target date | Month-by-month schedule |
| --- | --- |
| ![What-if slider and budget finder](docs/screenshots/what-if.png) | ![Schedule table](docs/screenshots/schedule.png) |

| Saved plans | Mobile (390px) |
| --- | --- |
| ![Saved plans](docs/screenshots/saved-plans.png) | ![Mobile plan page](docs/screenshots/mobile-plan.png) |

## Testing

```bash
npm test              # all 78 tests (engine + API)
npm run test:engine   # only the 42 engine tests, no database needed
npm run lint          # ESLint on server and client
npm run build         # production build of the client
```

API tests start a throwaway in-memory MongoDB (mongodb-memory-server), so they never touch real data.

**Engine (42 tests)**

- A ₹10,000 loan at 12% paid ₹5,000 a month, worked out by hand month by month (interest ₹100, ₹51, ₹1.51).
- A single loan matches the standard EMI schedule (₹1,00,000 at 12% for 12 months and ₹5,00,000 at 10.5% for 60 months): every month's interest within 1 paisa of the textbook value, the right number of months, and total interest within ₹1 of `n × EMI - P`.
- Rollover of freed minimums, spillover inside a month, the full budget being spent each month.
- Avalanche and Snowball ordering and tie-breaks; Avalanche cheaper than Snowball when the big debt is the costly one.
- Smart equals the brute-force minimum over every order; Smart reports `sameAs: "avalanche"` on the demo data; a crafted case where Smart beats Avalanche; pruning on 8 debts; fallback above 8.
- What-if: correct savings, and more money never takes longer or costs more, for all three strategies.
- Budget finder: the answer meets the date and ₹100 less misses it, for three dates and a fixed strategy; minimums already enough; target in the first month; target in the past; target too far.
- Every guard case, plus money, month and Indian number formatting helpers.

**API (36 tests)**

- Auth: register (password hashed, not returned), field errors, duplicate email 409, wrong password 401, protected routes, rate limit 429, broken JSON, unknown routes, helmet headers.
- Debts: full CRUD, field-level validation messages, paisa precision, duplicate names 409, another user's debt is 404 for read/update/delete, malformed ids, Mongoose rules as a second layer.
- Plans: no debts 422, full plan shape, default start month, budget below minimums 422, body validation 400, only the owner's debts are used, what-if, target budget.
- Saved plans: snapshot computed on the server, newest first, delete, validation, privacy between users.
- Env checking: defaults and a readable list of every problem.
- Error responses: a debt deleted while it is being edited (404, not 500), a body sent with the wrong Content-Type (415), an unknown Content-Encoding, a broken %-escape in the URL, a signed token with a bad user id (401), and odd values thrown inside the app still getting the normal JSON 500.

## Known limitations

- **Fixed APR.** Real credit card and floating-rate loans change rates; the simulation keeps each APR constant.
- **Fixed minimums.** Card minimums are usually a percentage of the balance (often 5%). Here the minimum is a fixed amount, so the minimum-only baseline for cards is a little optimistic.
- **Monthly compounding approximation.** Interest is charged once a month on the opening balance. Banks often use daily balances and the actual days in the month, so real numbers can differ by small amounts.
- **No fees or penalties.** No prepayment or foreclosure charges, late fees, GST on interest, or processing fees.
- **Smart search limit.** Smart tries every order only for up to 8 debts; above that it uses the Avalanche order and says so. It does not compare against Snowball in that case, which can occasionally score better on months.
- **Long passwords.** The password limit is 72 characters, but bcrypt reads only the first 72 bytes, so a long password with non-English characters can be cut short.
- **Same budget every month.** No one-off lump sums (like a Diwali bonus) or changing budgets yet.
- **Saved plans are snapshots.** They store inputs and summary numbers, not the full schedule. "Open" rebuilds the plan with today's debts.
- **Render cold start.** On the free plan the service sleeps after 15 minutes without traffic, so the first request can take around a minute. The seed also resets the shared demo account on every start.

## Code0 usage

I used the Code0 VS Code extension on this repo for four tasks. Here is what I asked, what it did, and what I checked myself.

### 1. Understanding the Smart search

**Asked:** explain how `server/src/engine/smartSearch.js` finds the best payoff order, why pruning a branch early is safe, and what happens above 8 debts.

**What it did:** read `smartSearch.js`, `simulate.js`, `plan.js` and `guards.js` and walked through the depth-first branch and bound search. The pruning argument it gave: a partial order fixes the state up to that point, interest never goes down because APR can't be negative (`guards.js` rejects it), and interest is compared first, so once the interest so far is above the best total, nothing below that node can win. It also pointed out that the check is strictly greater than on purpose, so 0% debts with equal interest can still win on months.

**What I took from it:** two real gaps I hadn't thought about. The bound only uses interest already paid, so it is safe but loose. And above 8 debts Smart is just Avalanche without even comparing against Snowball. I added the second one to Known limitations instead of changing the engine right before submission.

### 2. Tests for the target date budget finder

**Asked:** add tests for a target in the past, a one month target, and a case where no budget can make it.

**What it did:** before writing anything it checked `server/tests/engine.plan.test.js` and found the first two cases were already covered. It also showed that the third case can't happen with the current code: the finder's upper bound is enough to clear every balance in month 1, so the only failures are a past target and a target more than 50 years away (both already tested). It listed smaller gaps it could fill instead and asked which I wanted.

**What I checked:** I opened the tests it pointed to and the upper bound in `plan.js`, and it was right. I liked that it didn't write duplicate tests just because I asked for them.

### 3. Download CSV button (planned, not built)

**Asked:** add a "Download CSV" button on the plan page that exports the month by month schedule for the selected strategy.

**What it did:** treated it as a feature and wrote a plan first: build the CSV in the browser (the plan response already has the schedule, so no server change), one row per debt per month, plain numbers so spreadsheets can add them up, RFC 4180 quoting, and a leading `'` on names starting with `=`, `+`, `-` or `@` to stop spreadsheet formula injection. I approved the plan.

**What happened:** Run all stopped because Code0 runs plans only against repositories it has indexed, and this repo wasn't added to the team's graph yet. It refused to guess and use an unrelated indexed repo, and changed no files. So the button is not in this version. The formula injection point is something I would keep when I build it.

### 4. Finding requests that return a 500 or an unclear error

**Asked:** review `server/src/middleware/validate.js` and `errorHandler.js`, find any request that could still return a 500 or a confusing error, fix it and prove it with a test.

**What it did:** sent odd requests to a test copy of the app first, then fixed what actually broke:

| Request | Before | After |
| --- | --- | --- |
| Edit a debt while another tab deletes it | 500 | 404 "This was deleted in the meantime. Refresh and try again" |
| JSON sent as `text/plain` | 400 with every field marked missing | 415 "Send the request body as JSON" |
| Unknown `Content-Encoding` | 415 with a raw library message | 415 in plain English |
| Broken %-escape in the URL | 400 "Failed to decode param" | 400 "The address contains invalid characters" |
| Signed token with an invalid user id | 400 "Invalid id" on every request | 401 "Your session has expired" |

It also made the error handler safe when something odd is thrown (`null`, a string, an error with a bad `status`), so it always sends the usual JSON 500. The tests are in `server/tests/errors.test.js`, one per fix, plus one that checks a request with no body still gets the per-field messages.

**What I checked:** ran `npm test` (78 pass, up from 71) and `npm run lint` (clean), and read each change. It also flagged the bcrypt 72 byte password issue, which I listed under Known limitations.

### Overall

Code0 was most useful for reading across files and for pushing back: it found that half of my test request was already done and that the other half was impossible. Its weak spot for me was setup, since planned work needs the repo indexed first. I still verified everything it claimed by running the tests and reading the code.

## License

MIT, see [LICENSE](LICENSE).
