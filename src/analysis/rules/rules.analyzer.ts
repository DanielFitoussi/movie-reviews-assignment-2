import { Aspect, AspectAnalysis, OverallSentiment, TextAnalysis } from '../analysis.schema';
import { TextAnalyzer } from '../analyzer';
import {
  ASPECT_WORDS,
  CONTRAST_WORDS,
  NEGATION_WORDS,
  NEGATIVE_WORDS,
  POSITIVE_WORDS,
  SPOILER_PHRASES,
} from './keywords';

// How many words before a sentiment word a negation can be.
const NEGATION_WINDOW = 3;
// A part this short with no opinion ("The acting") belongs to the part next to it.
const SHORT_PART_WORDS = 3;
// The overall sentiment is one side only if it has this many times more words than the other.
const DOMINANCE_RATIO = 2;

// Some words and the number of positive and negative words in them.
interface Part {
  words: string[];
  positive: number;
  negative: number;
}

const toWords = (text: string): string[] =>
  text.toLowerCase().replace(/’/g, "'").match(/[a-z']+/g) ?? [];

const isNegation = (word: string): boolean =>
  NEGATION_WORDS.includes(word) || word.endsWith("n't");

const readPart = (text: string): Part => {
  const words = toWords(text);
  const part: Part = { words, positive: 0, negative: 0 };

  words.forEach((word, i) => {
    const isPositive = POSITIVE_WORDS.includes(word);
    if (!isPositive && !NEGATIVE_WORDS.includes(word)) return;

    const negated = words.slice(Math.max(0, i - NEGATION_WINDOW), i).some(isNegation);
    // A negation flips the side: "not good" is negative, "not bad" is positive.
    if (isPositive !== negated) part.positive++;
    else part.negative++;
  });

  return part;
};

const join = (a: Part, b: Part): Part => ({
  words: [...a.words, ...b.words],
  positive: a.positive + b.positive,
  negative: a.negative + b.negative,
});

const hasOpinion = (part: Part): boolean => part.positive + part.negative > 0;

// Splits a clause at commas and "and", then puts lists back together, so that
// "The acting and the music were great" stays one part.
const splitClause = (clause: string): Part[] => {
  const parts: Part[] = [];
  let pending: Part | undefined; // short part waiting for the next one

  for (const next of clause.split(/,|\band\b/i).map(readPart)) {
    // Checked before joining, so a long list of short parts keeps waiting.
    const isShort = !hasOpinion(next) && next.words.length <= SHORT_PART_WORDS;
    const part = pending ? join(pending, next) : next;

    pending = isShort ? part : undefined;
    if (!isShort) parts.push(part);
  }

  // A short part at the end has no next one, so it joins the previous one.
  if (pending) {
    const previous = parts.pop();
    parts.push(previous ? join(previous, pending) : pending);
  }
  return parts;
};

const contrastPattern = new RegExp(`;|\\b(?:${CONTRAST_WORDS.join('|')})\\b`, 'i');

const splitSentences = (text: string): string[] =>
  text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

const analyzeAspect = (
  aspect: Aspect,
  sentences: { text: string; parts: Part[] }[],
): AspectAnalysis => {
  let positive = 0;
  let negative = 0;
  let quote: string | null = null;

  for (const sentence of sentences) {
    for (const part of sentence.parts) {
      const mentioned = part.words.some((word) => ASPECT_WORDS[aspect].includes(word));
      // Naming an aspect without an opinion doesn't count.
      if (!mentioned || !hasOpinion(part)) continue;

      positive += part.positive;
      negative += part.negative;
      quote ??= sentence.text;
    }
  }

  if (quote === null) return { sentiment: 'not_mentioned', quote };
  if (positive > 0 && negative > 0) return { sentiment: 'mixed', quote };
  return { sentiment: positive > 0 ? 'positive' : 'negative', quote };
};

const overallSentiment = (parts: Part[]): OverallSentiment => {
  const { positive, negative } = parts.reduce(join, { words: [], positive: 0, negative: 0 });

  if (positive > 0 && positive >= DOMINANCE_RATIO * negative) return 'positive';
  if (negative > 0 && negative >= DOMINANCE_RATIO * positive) return 'negative';
  return 'mixed';
};

const detectSpoiler = (text: string): TextAnalysis['spoiler'] => {
  const normalized = ` ${toWords(text).join(' ')} `; // spaces so only whole words match
  const phrase = SPOILER_PHRASES.find((candidate) => normalized.includes(` ${candidate} `));

  return phrase
    ? { isSpoiler: true, reason: `The review contains the spoiler phrase "${phrase}".` }
    : { isSpoiler: false, reason: 'No spoiler phrase was found.' };
};

// Version A: keyword lists and simple rules, no LLM. It is the baseline.
export class RulesAnalyzer implements TextAnalyzer {
  async analyze(text: string): Promise<TextAnalysis> {
    const sentences = splitSentences(text).map((sentence) => ({
      text: sentence,
      parts: sentence.split(contrastPattern).flatMap(splitClause),
    }));

    return {
      aspects: {
        acting: analyzeAspect('acting', sentences),
        plot: analyzeAspect('plot', sentences),
        directing: analyzeAspect('directing', sentences),
        cinematography: analyzeAspect('cinematography', sentences),
        music: analyzeAspect('music', sentences),
      },
      spoiler: detectSpoiler(text),
      overallSentiment: overallSentiment(sentences.flatMap((sentence) => sentence.parts)),
    };
  }
}
