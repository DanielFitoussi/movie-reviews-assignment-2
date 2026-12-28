# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project goal

A REST API for a movie reviews system. The system manages:

- Movies: create, update, delete, search and view details. 
- Reviews: create, update, delete and view, with a numeric rating and free text. 
- Ratings: each movie shows its average rating and number of reviews. 
- Users: registration, login and permissions. 

Required technologies (set by the assignment):

- Backend: Node.js, Express, TypeScript
- Database: MongoDB with Mongoose
- Architecture: separation of concerns (routes, controllers, services, models)
- API documentation: Swagger
- Authentication: JWT
- Testing: unit, integration and API tests, following TDD
- Version control: Git and GitHub

Design decisions are documented in 'docs/decisions.md' . Read it before working on movies, reviews or users. 


## Project state

The project skeleton is in place: TypeScript, an Express server with `GET /health`, a MongoDB connection through Mongoose, and Jest tests. Movies are done (CRUD + search; writes are admin only). Users and JWT authentication are done (register, login, `authenticate`/`requireAdmin` middleware). Reviews are done (CRUD, movie stats, cascade delete). Swagger documentation is done (`GET /api-docs`). The seed script is done (`npm run seed`). Linting isn't set up yet.

Assignment 2 (automatic review analysis with a local LLM through Ollama) is in progress in this repo. The analysis is connected to the system (background queue, movie summary), with three versions: `rules`, `llm-basic` (Ollama, basic prompt) and `llm-few-shot` (the basic prompt plus examples). All three versions are built, the test set was run, and the comparison report is `docs/report.md`. Its decisions are in `docs/decisions.md`, under "Review analysis (assignment 2)".

- The code is TypeScript, written with `import`/`export` and compiled as CommonJS (`"type": "commonjs"`, `module: commonjs` in `tsconfig.json`).
- TypeScript is pinned to `^6`. TypeScript 7 (the native compiler) doesn't expose the JS compiler API that `ts-jest` needs, so don't upgrade it until `ts-jest` supports it.
- There's no build or start script yet. `npm run dev` runs the TypeScript directly with `tsx`.
- `.env` is gitignored. Copy `.env.example` to `.env`. `MONGODB_URI` and `JWT_SECRET` are required, `PORT` defaults to 3000 and `JWT_EXPIRES_IN` to `1d`. The seed also needs `ADMIN_USERNAME` and `ADMIN_PASSWORD`.

## Commands

- `npm install`: install dependencies
- `cp .env.example .env`: create the local env file (needs a running MongoDB)
- `npm run dev`: start the server with auto-restart on save (`tsx watch src/server.ts`)
- `npm run seed`: reset the database and fill it with sample data (refuses when `NODE_ENV=production` unless run as `npm run seed -- --force`)
- `npm test`: run all Jest tests
- `npx jest tests/health.test.ts`: run a single test file
- `npx jest -t "health"`: run tests whose name matches a pattern
- `npx tsc --noEmit`: type-check without emitting files

## Architecture

- **`src/app.ts` vs `src/server.ts`:** `app.ts` only builds the Express app (middleware + routes) and exports it. `server.ts` is the entry point: it connects to MongoDB and only then calls `app.listen`. If the connection fails, it logs the error and exits with code 1. Tests import `app` directly, so they need no port and no database.
- **Layers:** each request goes route → controller → service → model.
  - `src/routes/`: one router file per resource (`*.routes.ts`), all mounted in `src/routes/index.ts`.
  - `src/controllers/`: read the request, call a service, send the response.
  - `src/services/`: business logic.
  - `src/models/`: Mongoose schemas.
  - Health has no logic, so it stops at the controller.
- **Errors:** services throw `AppError` subclasses from `src/utils/errors.ts` (`BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`). `src/middleware/errorHandler.ts` is registered last in `app.ts` and turns them, plus Mongoose `ValidationError`/`CastError`, MongoDB duplicate key errors (409) and invalid JSON, into `{ error, details? }` responses. Express 5 forwards rejected promises there, so controllers have no try/catch.
- **Auth:** `POST /auth/register` and `POST /auth/login` (`auth.service.ts`). The User model hashes the password in a `pre('save')` hook and hides it with `select: false`. `src/middleware/auth.middleware.ts` has `authenticate` (verifies the Bearer JWT, sets `req.user = { id, role }`, else 401) and `requireAdmin` (403 unless admin, use after `authenticate`). Admins are never created through the API.
- **Movies:** update is `PATCH /movies/:id` (partial), not PUT. The service copies only the editable fields, so clients can't set `reviewsCount`/`averageRating`/`createdBy`. `createdBy` comes from `req.user`. `deleteMovie` also deletes the movie's reviews.
- **Reviews:** `GET/POST /movies/:id/reviews`, `PATCH/DELETE /reviews/:id` (`review.service.ts`). Author/admin checks are in the service, since they depend on the review. Every review change calls `updateMovieStats(movieId, countDelta, ratingDelta)` in `movie.service.ts`: one atomic pipeline update (`updatePipeline: true`) on `reviewsCount`, the hidden `ratingsSum` and `averageRating`. Never update the stats by reading the movie, computing in Node and saving: concurrent requests would lose updates. Tests that need the unique `{ movieId, userId }` index call `await Review.init()` first.
- **API docs:** `src/docs/openapi.ts` is a hand-written OpenAPI 3.0 spec, typed with `openapi-types`. Shared schemas, error responses (`errorResponse(...)` with named examples) and the `bearerAuth` scheme live in `src/docs/components.ts`. `app.ts` serves it with `swagger-ui-express` at `/api-docs`. When you add or change a route, update the spec too: `tests/unit/openapi.test.ts` validates the spec, compares the routes Express registered (read from `app.router.stack`) with the documented paths, and checks that `security: [{ bearerAuth: [] }]` is set exactly on the routes that use `authenticate`. All routers must stay mounted at `/` for that test. Every operation documents a 500 (`ref('InternalError')`).
  - `@apidevtools/swagger-parser` is pinned to `^10`: newer versions depend on an ESM-only package that Jest (CommonJS) can't load.
- **Review analysis:** `src/analysis/` has the Zod schema of the text analysis, the `TextAnalyzer` interface every version implements, `computeRatingMismatch`, `dropInventedQuotes` (used by the system and the evaluation) and the versions (`rules/` is version A, keywords only; `llm/` is `llm-basic`: one model call, validated with Zod, no retry) and `llm-few-shot` (the same, with the examples in `llm/prompts/fewShot.examples.ts`; its prompt reuses the basic one, so a change to the basic prompt raises both versions). The LLM versions differ only in the prompt file (`llm/prompts/`); raise its `version` whenever the text changes. `createAnalyzer` picks the version from `ANALYZER_VERSION` (default `rules`), and `server.ts` calls it so an unknown value fails at startup.
- **LLM client:** `src/llm/` has the `LlmClient` interface and `OllamaClient` (2 minute timeout, model options). Its settings come from `src/config/llm.ts`, not `env.ts`, so the evaluation runs without the database and JWT settings. Tests use a mock client or a mocked `fetch`, never a real model.
- **Running the analysis:** `analysis.service.ts` owns the in-memory `AnalysisQueue` (`src/analysis/analysis.queue.ts`, one job at a time). `review.service.ts` queues a review after create, and after an edit that really changes text or rating (a pipeline update resets `analysis` to pending in the same write). A job skips completed reviews, validates the result with Zod, and saves only if text and rating are unchanged (`timestamps: false`). Each completed analysis saves `analyzerVersion`, `llmModel` and `promptVersion`. `server.ts` awaits `resetOutdatedAnalyses()` before `listen` (completed ones that differ from the current three go back to pending), then calls `queueUnfinishedAnalyses()` after `listen`, without awaiting. `getMovieDetails` adds `analysisSummary` to `GET /movies/:id` only.
- **Config:** `src/config/env.ts` loads `.env` with dotenv and throws at import time if `MONGODB_URI` or `JWT_SECRET` is missing. `src/config/db.ts` exports `connectDB(uri)`.
- **Tests:** they live in `tests/` (`jest.config.js` sets `roots` to it) and run through `ts-jest`. API tests use `supertest` against the exported `app`.
  - `tests/unit/` (no DB), `tests/integration/` (services + DB), `tests/api/` (HTTP + DB).
  - Tests that need a DB call `useTestDatabase()` from `tests/setup/db.ts`. It starts an in-memory MongoDB (`mongodb-memory-server`), clears collections after each test, and never touches the `.env` database. The first run downloads the mongod binary.
  - `useTestDatabase()` waits for the analysis queue after each test. To control the analyzer, use `useFakeAnalyzer()` from `tests/setup/analyzer.ts` (call it before `useTestDatabase()`); wait with `waitForAnalyses()`, never with timers.
  - `tests/setup/env.ts` runs before every test file (`setupFiles`) and sets `JWT_SECRET` (and a dummy `MONGODB_URI`), so tests don't need a `.env`.
  - It also sets `ANALYZER_VERSION=rules` and an `OLLAMA_BASE_URL` where nothing listens, so `.env` can never make a test call a real model.
  - `tests/setup/auth.ts`: `createUser(role)` creates a user directly in the DB (the only way to get an admin), `getToken(role)` creates one and logs in through the API.
  - That helper passes `runtimeAdapters: { os }` to `mongoose.connect`. Without it, MongoDB driver 7 fails inside Jest ("Missing required sub-document 'driver'"), because it loads `os` with a dynamic `import()` that Jest's sandbox doesn't support. Keep it in any new connection made in tests.

## Work rules

- Before every task, present a plan and wait for my approval. 
- I start each new task on a new branch. 
- I run all git commands that change the repo (branches, commits, push) myself. You may run read-only ones like git status and git diff.
- After each change, explain simply what you did and why. I am a student and I want to understand the code.
- Don't add anything I didn't ask for.
- **Permanent rule: never open, print, search or diff `evals/data/test.json`, or any result file from a test run (`evals/results/test-*.json`).** Whoever writes the prompts must not see the test reviews. Use `evals/data/dev.json` to learn the format. Searches and diffs over `evals/` must exclude these files. 