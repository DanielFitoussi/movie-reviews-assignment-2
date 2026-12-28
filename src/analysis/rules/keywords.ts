import { Aspect } from '../analysis.schema';

// All words are lowercase.
export const ASPECT_WORDS: Record<Aspect, string[]> = {
  acting: ['acting', 'acted', 'actor', 'actors', 'actress', 'cast', 'performance', 'performances'],
  plot: ['plot', 'story', 'storyline', 'script', 'writing'],
  directing: ['directing', 'direction', 'director', 'directed'],
  cinematography: ['cinematography', 'camerawork', 'visuals', 'photography'],
  music: ['music', 'soundtrack', 'score'],
};

export const POSITIVE_WORDS = [
  'good', 'great', 'excellent', 'amazing', 'brilliant', 'superb', 'wonderful', 'fantastic',
  'beautiful', 'stunning', 'gorgeous', 'outstanding', 'masterful', 'perfect', 'strong',
  'powerful', 'compelling', 'gripping', 'enjoyable', 'enjoyed', 'love', 'loved', 'liked',
  'best', 'memorable', 'impressive', 'clever', 'fun', 'solid', 'awesome',
];

export const NEGATIVE_WORDS = [
  'bad', 'terrible', 'awful', 'horrible', 'poor', 'weak', 'boring', 'dull', 'bland', 'worst',
  'disappointing', 'disappointed', 'mess', 'messy', 'flat', 'wooden', 'forgettable',
  'predictable', 'confusing', 'slow', 'annoying', 'hate', 'hated', 'ugly', 'stupid',
  'ridiculous', 'lazy', 'waste', 'unconvincing',
];

// Words ending in "n't" (wasn't, didn't) count as negations too.
export const NEGATION_WORDS = ['not', 'no', 'never', 'cannot', 'hardly', 'without'];

// Words that usually separate two different opinions.
export const CONTRAST_WORDS = ['but', 'although', 'though', 'while', 'however', 'whereas', 'yet'];

export const SPOILER_PHRASES = [
  'spoiler alert',
  'turns out',
  'dies at the end',
  'the killer is',
  'the twist is',
  'the twist at the end is',
  'in the final scene',
];
