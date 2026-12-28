import { parseEvalArgs } from '../../src/evaluation/args';

describe('parseEvalArgs', () => {
  it('defaults to the configured version, dev and 1 run', () => {
    expect(parseEvalArgs([], 'rules')).toEqual({ version: 'rules', set: 'dev', runs: 1 });
  });

  it('uses "rules" when no version is configured', () => {
    expect(parseEvalArgs([], undefined).version).toBe('rules');
  });

  it('takes the given values instead of the defaults', () => {
    const argv = ['--version', 'rules', '--set', 'test', '--runs', '3'];

    expect(parseEvalArgs(argv, 'other')).toEqual({ version: 'rules', set: 'test', runs: 3 });
  });

  it('rejects an unknown set', () => {
    expect(() => parseEvalArgs(['--set', 'train'], undefined)).toThrow(
      'Unknown set "train". Allowed values: dev, test.',
    );
  });

  it.each([
    [['--verbose'], '--verbose'],
    [['rules', 'dev', '1'], 'rules'],
  ])('rejects %j and names it', (argv, named) => {
    expect(() => parseEvalArgs(argv, undefined)).toThrow(named);
  });

  it.each(['0', '-1', '1.5', 'abc'])('rejects --runs %s', (runs) => {
    expect(() => parseEvalArgs(['--runs', runs], undefined)).toThrow(/--runs/);
  });

  it('rejects an unknown version', () => {
    expect(() => parseEvalArgs(['--version', 'gpt'], undefined)).toThrow(/"gpt".*rules/);
  });
});
