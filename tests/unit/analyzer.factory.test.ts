import { createAnalyzer } from '../../src/analysis/analyzer.factory';
import { fewShotPrompt } from '../../src/analysis/llm/prompts/fewShot.prompt';

describe('createAnalyzer', () => {
  it('returns a working analyzer for "rules"', async () => {
    const analysis = await createAnalyzer('rules').analyze('The acting was great.');

    expect(analysis.aspects.acting.sentiment).toBe('positive');
  });

  it('returns an Ollama analyzer for "llm-basic", without calling it', () => {
    expect(createAnalyzer('llm-basic')).toMatchObject({ promptVersion: 1 });
  });

  it('returns an Ollama analyzer with the few-shot prompt for "llm-few-shot"', () => {
    expect(createAnalyzer('llm-few-shot')).toMatchObject({ prompt: fewShotPrompt });
  });

  it.each(['gpt', 'toString'])('throws a clear error for "%s"', (version) => {
    expect(() => createAnalyzer(version)).toThrow(
      `Unknown ANALYZER_VERSION "${version}". Allowed values: rules, llm-basic, llm-few-shot.`,
    );
  });
});
