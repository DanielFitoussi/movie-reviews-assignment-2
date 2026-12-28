# Movie Reviews API

A REST API for a movie reviews system. Guests can browse and search movies and read reviews. Logged-in users can write reviews with a rating from 1 to 10 and free text. Admins manage the movies. Each movie shows its average rating and number of reviews. Every review is also analysed automatically in the background: what it says about different aspects of the movie, whether it contains spoilers, and whether the rating contradicts the text.

Built with Node.js, Express 5, TypeScript, MongoDB with Mongoose, JWT authentication, Swagger documentation and Jest tests.

## Requirements

- Node.js 20 or newer
- A local MongoDB install, running on your machine (needed for the server and the seed script; the tests use an in-memory MongoDB and don't need it)
- Only for `ANALYZER_VERSION=llm-basic` or `llm-few-shot`: [Ollama](https://ollama.com) running locally, with the model downloaded (`ollama pull qwen2.5:7b`). The tests don't need it.

## Installation

```bash
npm install
cp .env.example .env
```

Then edit `.env`:

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string, for example `mongodb://localhost:27017/movie-reviews-a2` |
| `JWT_SECRET` | Yes | Secret used to sign the tokens. Use a long random string. |
| `PORT` | No | Server port. Defaults to `3000`. |
| `JWT_EXPIRES_IN` | No | How long a token is valid. Defaults to `1d`. |
| `ANALYZER_VERSION` | No | Which review analyzer to use. `rules` (keywords, no LLM), `llm-basic` (local model with a basic prompt) or `llm-few-shot` (the same model and prompt, plus examples). Defaults to `rules`; an unknown value stops the server at startup. |
| `OLLAMA_BASE_URL` | No | Where Ollama runs. Defaults to `http://localhost:11434`. |
| `OLLAMA_MODEL` | No | The model `llm-basic` and `llm-few-shot` use. Defaults to `qwen2.5:7b`. |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Only for the seed | The admin account the seed script creates. |

## Running

**Server** (restarts automatically on save):

```bash
npm run dev
```

The API runs at `http://localhost:3000`. Check it with `GET /health`.

**Seed script** (sample data):

```bash
npm run seed
```

It **deletes** all users, movies and reviews, then creates an admin, a few sample users, movies and reviews, and waits until the reviews are analysed. With an LLM version this takes a long time, because the model reads the reviews one by one.

- **Admin:** the username and password come from `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env`.
- **Sample users:** `dana`, `yossi`, `noa`, `avi`, `maya`, all with the password `password123` (demo accounts only).

It refuses to run when `NODE_ENV=production`, unless you run `npm run seed -- --force`.

**Tests:**

```bash
npm test                          # all tests
npx jest tests/api/movies.test.ts # one file
npx jest -t "health"              # tests whose name matches
```

The first run downloads a MongoDB binary for the in-memory database, so it takes longer.

**API documentation (Swagger):** with the server running, open `http://localhost:3000/api-docs`. To call protected routes, log in with `POST /auth/login`, copy the token, and paste it in the **Authorize** button.

## Architecture

Each request goes through the same layers:

- **Routes** (`src/routes/`): map a URL and method to a controller, and add the auth middleware where needed.
- **Controllers** (`src/controllers/`): read the request, call a service, send the response.
- **Services** (`src/services/`): the business logic and permission checks.
- **Models** (`src/models/`): Mongoose schemas and validation.

Middleware:

- `authenticate` checks the JWT and sets `req.user`. `requireAdmin` allows only admins.
- `errorHandler` is registered last. Services throw errors like `NotFoundError` or `ForbiddenError`, and it turns them into a JSON response with the right status code.

`src/app.ts` builds the Express app and `src/server.ts` connects to MongoDB and starts listening. They are separate so tests can import the app without opening a port.

### Request flow

Example: a user writes a review with `POST /movies/:id/reviews`.

```
request
  │
  ▼
route          review.routes.ts
  │            authenticate → 401 if there's no valid token
  ▼
controller     review.controller.ts → reads movie id, body and req.user
  │
  ▼
service        review.service.ts → checks the movie exists,
  │            saves the review, updates the movie's stats,
  │            queues the analysis (runs after the response)
  ▼
model          Review / Movie → validation, saved in MongoDB
  │
  ▼
response       201 + the new review

Any error thrown along the way → errorHandler → { error, details? }
```

### Folder structure

```
src/
  app.ts            builds the Express app
  server.ts         entry point: connects to MongoDB, starts the server
  config/           environment variables and database connection
  routes/           one router per resource
  controllers/      request and response handling
  services/         business logic
  analysis/         review analyzers and the background queue
  llm/              client for the local model (Ollama)
  evaluation/       scoring of the analyzers against labelled reviews
  models/           Mongoose schemas
  middleware/       authentication and error handling
  docs/             OpenAPI (Swagger) spec
  scripts/          seed and evaluation scripts
  utils/            error classes
tests/
  unit/             no database
  integration/      services with a database
  api/              HTTP requests with a database
  setup/            in-memory database, env, and auth helpers
evals/
  data/             labelled reviews for the evaluation (dev and test sets)
  results/          saved evaluation results
docs/
  decisions.md      design decisions
  report.md         comparison of the analyzer versions
```

## Review analysis

Every review gets an automatic analysis of its text: the sentiment about acting, plot, directing, cinematography and music (with a quote), whether it contains spoilers, the overall sentiment, and whether the rating contradicts the text (`ratingMismatch`). `ANALYZER_VERSION` chooses how: `rules` uses keyword lists, and `llm-basic` and `llm-few-shot` ask a local model through Ollama, with one call per review. The only difference between the two is that `llm-few-shot` adds example reviews with their answers to the prompt. An aspect whose quote isn't in the review is dropped to `not_mentioned`.

- Creating a review returns at once with `analysis.status: "pending"`. The analysis runs in the background, one review at a time, and ends as `completed` or `failed`. A failure never affects the review itself.
- Editing the text or the rating sets it back to `pending` and analyses again.
- At server start, every review that isn't `completed` is analysed again, and so is every completed one made with another analyzer version, model or prompt version.
- `GET /movies/:id` includes `analysisSummary`: for each aspect the number of positive, negative and mixed reviews, and how many reviews were analysed out of the total.

Clients can't set the analysis through the API.

## Evaluation

The evaluation script scores an analyzer version against labelled reviews. It doesn't need a database.

```bash
npm run eval -- --version rules --set dev --runs 1
```

| Option | Default | Description |
|---|---|---|
| `--version` | `ANALYZER_VERSION`, else `rules` | The analyzer to score. |
| `--set` | `dev` | `dev` (10 reviews, for improving prompts) or `test` (20 reviews, for the final comparison only). |
| `--runs` | `1` | With several runs, the table shows the average, lowest and highest score. |

For the LLM versions Ollama must be running, and the result file also records the model, the prompt version and the model options.

It prints a table of the scores (for `dev` also the mistakes) and saves a JSON file in `evals/results/`. **Whoever writes the prompts must not open `test.json` or the test result files.** The metrics are explained in [docs/decisions.md](docs/decisions.md).

## Comparison report

[docs/report.md](docs/report.md) compares the three analyzer versions on the test set. Version B (`llm-basic`) was chosen for production.

## Endpoints

| Method | Path | Description | Who can call it |
|---|---|---|---|
| GET | `/health` | Server status | Everyone |
| POST | `/auth/register` | Create an account | Everyone |
| POST | `/auth/login` | Log in, get a JWT | Everyone |
| GET | `/movies` | List and search movies (`title`, `genre`, `year`, `director`) | Everyone |
| GET | `/movies/:id` | Movie details | Everyone |
| POST | `/movies` | Create a movie | Admin |
| PATCH | `/movies/:id` | Update a movie | Admin |
| DELETE | `/movies/:id` | Delete a movie and its reviews | Admin |
| GET | `/movies/:id/reviews` | List a movie's reviews | Everyone |
| POST | `/movies/:id/reviews` | Write a review | Logged-in user |
| PATCH | `/reviews/:id` | Edit a review | The review's author |
| DELETE | `/reviews/:id` | Delete a review | The review's author or an admin |

Protected routes need the header `Authorization: Bearer <token>`. Full request and response details are in Swagger.

## Main design decisions

- There are two roles, `user` and `admin`. Registration always creates a `user`; the first admin is created by the seed script.
- Movies are updated with `PATCH` (only the sent fields change). Clients can't set `reviewsCount` or `averageRating`.
- One review per user per movie, enforced by a unique index. A second review returns 409.
- The movie stats are updated with one atomic MongoDB update per review change, using a hidden `ratingsSum`. This keeps them correct when several reviews change at the same time.
- Deleting a movie also deletes its reviews.
- Reviews are analysed in the background, so saving a review never waits for the analyzer.
- A wrong username and a wrong password return the same error, so the API doesn't reveal which usernames exist.

The full list is in [docs/decisions.md](docs/decisions.md).

## Known limitations

- **The analysis queue is in memory.** A restart empties it; the server start rule queues the unfinished reviews again.
- **A very long review may be cut off.** With the LLM versions, Ollama silently drops what doesn't fit in the model's context (8192 tokens, including the prompt), so the analysis may miss part of the text.
- **Changing the version with Ollama down.** After a change of version, model or prompt, the old analyses are redone at server start. If Ollama isn't available then, they are marked `failed` until a later start succeeds.
- **No transactions for review stats.** Saving a review and updating the movie's stats are two separate operations. If the server crashed exactly between them, the stats would be off by one review. Transactions in MongoDB need a replica set, and I chose to keep a simple local MongoDB setup.
- **A token keeps its old role.** The role is stored inside the JWT, so if a user's role changes, their existing token keeps the old role until it expires (1 day by default).

## How it was built

This project was built with [Claude Code](https://claude.com/claude-code), following a plan-first, TDD workflow: for each feature, a plan was written and approved first, then failing tests were written, then the code to make them pass. Each feature was developed on its own branch and merged with a pull request.

I also used Claude (chat) for planning, explanations, reviewing plans and code, and drafting the labelled reviews and the comparison report. I checked the expected answers of all 30 reviews by hand, approved the decisions, and ran the tests and evaluations myself.

## Demo video

[Watch the demo video](https://drive.google.com/file/d/1agtyYB-E52u0EG5JNREUqafzJUxoth-P/view?usp=sharing)
