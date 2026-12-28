// The analyzer is asked to copy its quotes from the review, so the match is exact.
export const quoteAppears = (quote: string, text: string): boolean => text.includes(quote);
