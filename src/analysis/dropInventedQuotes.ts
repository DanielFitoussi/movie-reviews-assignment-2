import { Aspect, TextAnalysis } from './analysis.schema';
import { quoteAppears } from './quoteAppears';

// A quote that isn't in the review was made up, so its aspect can't be trusted.
// Returns a new object: the evaluation still needs the original to count quotes.
export const dropInventedQuotes = (analysis: TextAnalysis, text: string): TextAnalysis => {
  const aspects = { ...analysis.aspects };
  for (const name of Object.keys(aspects) as Aspect[]) {
    const { quote } = aspects[name];
    if (quote !== null && !quoteAppears(quote, text)) {
      aspects[name] = { sentiment: 'not_mentioned', quote: null };
    }
  }
  return { ...analysis, aspects };
};
