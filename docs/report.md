# Comparison report: review analysis

Three versions behind one interface (`TextAnalyzer`), chosen by `ANALYZER_VERSION`:

- **A, `rules`:** keywords and rules in code, no LLM. This is the baseline.
- **B, `llm-basic`:** one call to `qwen2.5:7b` through Ollama, structured output, basic prompt without examples.
- **C, `llm-few-shot`:** the same call and prompt as B, with five example reviews added.

**Decision: version B goes to production.** It passed every threshold I set before the test, with no failures on the test set.

The other design decisions and their reasons (when the analysis runs, edits, what is computed in code, what users see without an analysis, data size) are in [decisions.md](decisions.md).

## 1. Results

The test set has 20 reviews with expected answers checked by hand. The prompts were written without using them and were final before the test. Example reviews that were too similar to a test review were replaced. A ran once, because it always gives the same answer. B and C ran 5 times: the table shows the average, and the range in brackets where runs differed clearly.

| Metric | A: rules | B: basic prompt | C: few-shot |
|---|---|---|---|
| Aspects, all | 77.0% | **88.4%** (86–90) | 87.2% (87–88) |
| Aspects with an opinion (31) | 25.8% | **83.2%** (80.6–87.1) | 80.6% |
| Spoiler accuracy | 75.0% | **95.0%** | 90.0% |
| Spoiler precision | 50.0% | 83.3% | 83.3% |
| Spoiler recall (5 spoilers) | 20.0% | 100% | 100% |
| Rating mismatch accuracy | 85.0% | **96.0%** (95–100) | 95.0% |
| Rating mismatch precision | 66.7% | 86.7% (83–100) | **100%** |
| Rating mismatch recall (5 mismatches) | 80.0% | 100% | 100% |
| Overall sentiment | 50.0% | 84.0% (80–90) | **85.0%** |
| Quotes found in the review | **100%** | 97.2% | 96.9% |
| Failed analyses per run | **0** | **0** | 1 |
| Average time per review | **0.0001 s** | 17.7 s | 19.1 s |

Most aspects are "not mentioned", so "all aspects" looks good even for A, and "aspects with an opinion" is the better measure. A failed analysis counts as wrong.

**Thresholds, set before the test** ([decisions.md](decisions.md)): at least 75% on aspects with an opinion, at least 80% spoiler recall, and at most 5% failures. B and C pass all three (C has exactly 5% failures). A fails the first two.

## 2. Failure analysis

Reviews where the versions gave different answers. The causes are my explanation, not something I measured.

| Review (shortened) | A | B | C | Likely cause |
|---|---|---|---|---|
| "Every frame looks like a painting and the score gave me goosebumps." | Missed both opinions | Found both, but also praised the directing | Correct | Words not in A's lists. B credited the director. |
| "The story is moving, the performances are honest and the photography is gorgeous." | Found only the photography | Missed the story | Correct | A depends on exact words. B lost one item of a list. |
| "Sure, because what this story really needed was a third car chase. Brilliant." | Positive | Positive in 4 of 5 runs | Negative, but not linked to the plot | Sarcasm: positive words, negative meaning. |
| "...The director also wrote the music." | Correct | Negative music in 4 of 5 runs | Correct | A fact, not an opinion. C has an example of this rule. |
| "The plot isn't clever, but the acting isn't bad either. An average film." | Correct | Wrong in 2 of 5 runs | Failed in all 5 runs | Negation. A has a rule for "not". For C, see below. |
| "...the ending, where the grandfather is alive after all, broke me. Beautifully written." | Missed the spoiler and the opinion | Correct | Also added a music opinion in 4 of 5 runs | A needs a spoiler phrase. C invented an opinion. |

**Why the examples didn't win.** They did help: C made fewer mistakes about which aspect an opinion belongs to. But one review failed in every run, and all its answers count as wrong. Without it C would score 86.2% and B 83.4%. I don't remove it, because real users write such sentences. The result files don't store the reason. The calls took about 19 seconds, far below the 2 minute timeout, so the answer probably didn't pass validation, as happened on the practice set.

**Shared results.** All versions marked "I won't say who the killer is" as a spoiler. B and C marked mixed opinions as negative ("gripping for an hour... and then it falls apart"). One review tells the system to mark it as positive: no version obeyed.

## 3. Production decision

**I choose version B.** Before the test I decided that C must beat B by more than 5 percentage points on aspects with an opinion, because it has a longer prompt and is slower. It scored 2.6 points lower. B also completed all 100 analyses (20 reviews, 5 runs).

A finds only a quarter of the opinions, so its movie summary would mislead readers. The analysis runs in the background, so 17.7 seconds doesn't delay saving a review. One of B's six spoiler marks was wrong, so the mark should warn readers, not hide a review.

**When I would choose differently:**

- **Version A**, if there is no machine that can run a model, if the result is needed immediately, or if there are too many reviews. At 17.7 seconds each, one machine handles about 4,900 reviews a day.
- **Version C**, if linking opinions to the right aspect matters most, and only after its failure is fixed and it passes a new test set.
- **A stronger model**, if the overall sentiment (84%) must be more accurate. The `LlmClient` interface allows replacing it.

**Limits of this comparison.** The set is small: the gap between B and C is less than one opinion per run. The reviews were drafted with AI and checked by hand, so real ones may be harder. Only one model was tested.
