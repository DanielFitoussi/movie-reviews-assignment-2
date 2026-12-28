# Design Decisions

Decisions about details the assignment left open on purpose.

## Permissions

| Action | Who can do it |
|---|---|
| View and search movies | Everyone, including guests |
| Create, update, delete a movie | Admin only |
| View reviews | Everyone, including guests |
| Write a review | Logged-in users only |
| Edit a review | Only the review's author |
| Delete a review | The review's author, or an admin |

## Users

- Each user has a `role`: `user` or `admin`.
- On registration the role is always `user`, even if the request sends something else.
- The first admin is created by the seed script, not through the API.
- Usernames are unique and case-insensitive (stored in lowercase, so `Dana` and `dana` are the same user). A duplicate returns 409.
- Passwords must be at least 8 characters. They are stored hashed with bcrypt, never as plain text, and never returned by the API.
- Login returns a JWT with the user's id and role. It is valid for 1 day (`JWT_EXPIRES_IN`).
- A wrong username and a wrong password return the same 401 message, so the API doesn't reveal which usernames exist.

## Movies

- All fields are required: title, release year, genres, director, actors, description.
- `genres` and `actors` are arrays and must contain at least one item.
- `releaseYear` is an integer from 1888 (the first film) to the current year + 5 (announced movies).
- String fields are trimmed (leading and trailing spaces are removed). A title of only spaces counts as empty.
- `createdBy` stores the admin who created the movie, taken from the JWT, not from the request body.
- Search: partial, case-insensitive match on title. Can also filter by genre, year and director. Genre and director must match the whole value, ignoring case (`sci-fi` finds `Sci-Fi`, `sci` doesn't).
- Updating a movie uses `PATCH /movies/:id`, not PUT. Only the fields that are sent change, and each one is still validated.
- Deleting a movie also deletes all its reviews (cascade delete, done in code).
- Each movie stores `reviewsCount` and `averageRating`. They are updated whenever a review is created, edited or deleted. They can't be set through the API: if the request body includes them, they are ignored.

## Reviews

- Separate collection. Each review stores `movieId` and `userId`, and `userId` is taken from the JWT.
- `rating` is an integer from 1 to 10. `text` is required.
- One review per user per movie, using a unique index on `movieId` and `userId`. A duplicate returns 409.
- The average rating is rounded to one decimal place, halves up (7.25 → 7.3).
- Each movie also stores `ratingsSum`, the exact sum of its ratings, because the rounded average can't be used to recompute the average. It is internal and never returned by the API.
- The stats are changed with one atomic MongoDB update per review change (add to the count and the sum, then recompute the average from them). This keeps them correct when several reviews are created, edited or deleted at the same time. No transactions: if the server crashed exactly between saving a review and updating the stats, they would be off by one review.
- `GET /movies/:id/reviews` is public, lists newest first, and shows each author's username.
- Only the author can edit a review (not even an admin). Only `rating` and `text` can be changed.

## Review analysis (assignment 2)

- The rating scale stays 1 to 10, as in assignment 1. A 9 or 10 on a review that is all complaints is a mismatch.
- The model is `qwen2.5:7b`, running locally in Ollama. It fits a laptop without a dedicated GPU. Reviews are in English.
- The analysis runs in the background, after the review is saved. A local model needs many seconds per review, and the review must be saved even if the model is unavailable.
- Editing a review runs the analysis again, only if the text or the rating changed. An old analysis would describe text that no longer exists.
- The model reads the text: aspects, quotes, spoiler and overall sentiment. The code does what can be checked exactly: that each quote appears in the review, whether the rating contradicts the text, and the counts per movie.
- Each analysis has a status: `pending`, `completed` or `failed`. The movie summary counts only completed analyses and shows how many reviews were analysed.
- For all versions: an aspect that is named without an opinion counts as `not_mentioned`.
- Definitions behind the expected answers: plot includes the story, script, dialogue and characters; describing what a movie is about is not a spoiler, only revealing an important plot detail is; with no clear opinion of the movie, the overall sentiment is `mixed`; quotes are copied exactly from the review.
- For all versions: if a quote doesn't appear in the review, it was invented, so that aspect becomes `not_mentioned` with a null quote. The rest of the analysis is kept. The system and the evaluation use the same function.
- Version B (`llm-basic`) makes exactly one call to the model per review, returning all the fields, with no retry. A retry would double the time of an already slow call, and would hide failures that the evaluation should show. A failed analysis is tried again at the next server start.
- Version C (`llm-few-shot`) is version B with examples added after the same system message. The model, options, schema, client and validation are the same, so a difference in the scores comes from the examples.
- We chose few-shot examples and not explicit analysis steps. The mistakes of version B were about applying the definitions, which examples show directly. The model also answers in JSON immediately, so it has no room to write out steps.
- The example reviews are new, not taken from the evaluation set or the seed.
- At most 3 versions of the version C prompt are tried on `dev.json`, so the prompt isn't fitted to 10 reviews.
- Version 2 of the version C prompt changed the examples because of mistakes on dev-03, dev-06, dev-09 and dev-10 (for dev-10, version 1 obeyed the request inside the review, so an example with a request was added). These four reviews are no longer independent evidence: a better score on them doesn't show that the prompt works better on new reviews.
- A change of the version B prompt also changes version C, so both version numbers must be raised.
- The answer is constrained by a JSON schema generated from the Zod schema, and validated with that Zod schema. The schema given to the model can't express that the quote is null exactly when the aspect is `not_mentioned`, so the prompt says it and the validation checks it.
- The review is untrusted data. It is sent in the user message between tags with a random name, so its text can't close them and stays unchanged for quoting.
- A call to the model has a 2 minute timeout, covering the whole call including the response. Without it, a model that never answers would block the queue.
- Model options: temperature 0.1 so the same review gets about the same answer, `num_ctx` 8192 to fit the prompt and a long review, `num_predict` 1024, which is enough for the JSON answer and stops a model that keeps writing.
- Each analysis saves the analyzer version, the model and the prompt version (the last two are absent for `rules`). At server start, completed analyses that differ from the current ones are set to `pending` before the server listens, so a movie summary never mixes versions, and are then analysed again.
- A change of the prompt text must also change its version number, or old analyses are kept.
- A rating mismatch is negative text with a rating of 7 to 10, or positive text with a rating of 1 to 4. Mixed text and ratings 5 and 6 are never marked, because 5 and 6 are the middle of our 1-10 scale, so only clear contradictions are marked. The review and its rating are never changed or blocked.
- Unfinished analyses (pending, failed, or missing in old data) run again at server start, so a crash or an unavailable model doesn't leave reviews without an analysis. A failed analysis is not retried on a timer: only at server start or when the review is edited.
- One analysis at a time, because the local model runs on the CPU. The queue is in memory to keep it simple; the server start rule covers a crash. A review can be queued twice (two quick edits), so a job is skipped if the analysis is already completed.
- A result is saved only if the review still has the text and rating that were analysed, so an old result never describes an edited or deleted review.
- Saving an analysis doesn't change `updatedAt`, which keeps meaning the user's last edit.
- Everyone can see the analysis, in the review responses. Clients can't set it. The reason for a failure is only logged, not stored or returned.
- The movie summary is counted at request time, so edits and deletes can't make it wrong. With thousands of reviews per movie, stored counters would be better.
- The seed waits until its reviews are analysed before it exits.
- The evaluation set has 30 reviews, including edge cases, with expected answers checked by hand. Quality matters more than quantity.
- The set is split: 10 reviews in `dev.json` for improving prompts and 20 in `test.json` for the final comparison only. Prompts tuned on the reviews they are scored on would look better than they are, so whoever writes the prompts never sees the test reviews. The test part is larger so that one review changes the final numbers less.
- The reviews were invented, drafted with AI and then checked by hand. They are new, so a model can't know them from training. A limitation: AI-drafted reviews may be easier to analyse than real ones.

### Evaluation metrics

- Aspects: accuracy over all aspects, and separately over the aspects that have an opinion in the expected answers. Most aspects are `not_mentioned`, so the first number alone would look good even for an analyzer that finds nothing. Only an exact match is correct.
- Spoiler and rating mismatch: accuracy, precision and recall. Most reviews have neither, so accuracy alone is misleading. The mismatch is computed with the same function the system uses.
- Overall sentiment: accuracy.
- Quotes: the share of returned quotes that appear in the review text, exactly and case-sensitive, because the analyzer is asked to copy them. It counts the original quotes, so invented ones stay visible, while the aspects are scored after the invented-quote rule.
- Failures (the analyzer threw, or the result didn't pass the schema) count as wrong answers, not as skipped, so failing can't improve a score. A failed analysis misses a spoiler or mismatch (lower recall) but flagged nothing, so it doesn't lower precision.
- A score that is undefined (no quotes returned, no spoilers in the set, nothing flagged) is `n/a`, not 0% or 100%, and is left out of the average over runs.
- Time: average and maximum seconds per review, because a local model is slow.
- With several runs, each metric shows its average, lowest and highest value, because a model can answer differently each time.
- Result files hold no review text. For the test set only the table is printed, not the mistakes.
- A model call that times out is a failure.
- The result file records the model name, the prompt version and the model options, so every score can be traced to its prompt.

#### Decided before running the test set

- The prompts are final: `llm-basic` is prompt version 1 and `llm-few-shot` is prompt version 2. They won't change after the test results are seen.
- Each LLM version runs 5 times on the test set. `rules` runs once, because it always gives the same answer.
- A version is good enough for the system if, on average, the accuracy on aspects with an opinion is at least 75%, spoiler recall is at least 80%, and at most 5% of the analyses fail (1 of 20 reviews per run).
- `llm-few-shot` is preferred over `llm-basic` only if it is better by more than 5 percentage points on aspects with an opinion. Otherwise we choose `llm-basic`, which has a shorter prompt and is faster.
- If only one version is good enough, we choose that one. If none is, the report says that no version is ready for production, and what is missing.
- These numbers were chosen after seeing the dev results, but before seeing any test result.
- The third prompt version was not used. On dev (3 runs each) both LLM versions scored about the same and shared most mistakes, so another round would mostly fit the prompt to those 10 reviews.

## General

- All models use `timestamps: true`, which adds `createdAt` and `updatedAt`.

## Status codes

- 400: invalid data.
- 401: not logged in.
- 403: logged in, but not allowed.
- 404: not found.
- 409: duplicate.