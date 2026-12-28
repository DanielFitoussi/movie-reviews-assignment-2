import { basicPrompt } from './basic.prompt';
import { Example, examples } from './fewShot.examples';
import { Prompt } from './prompt';

const formatExample = ({ review, answer }: Example): string =>
  `<review>\n${review}\n</review>\nAnswer:\n${JSON.stringify(answer, null, 2)}`;

// Version C: the basic prompt followed by examples, so the examples are the only
// difference from version B. A change to the basic prompt also changes this one:
// raise both versions.
export const fewShotPrompt: Prompt = {
  version: 2,
  system: `${basicPrompt.system}

# Examples
These are other reviews with their correct answers. Analyze only the review in the user message.

${examples.map(formatExample).join('\n\n')}`,
};
