export function voiceChoice(args: string[], interactive: boolean) {
  if (!args.length) { return interactive ? 'ask' : 'skip'; }
  if (args.length === 1 && args[0] === '--f5') { return 'install'; }
  if (args.length === 1 && args[0] === '--no-f5') { return 'skip'; }
  throw new Error('Usage: npm run setup -- [--f5 | --no-f5]');
}

export function pythonCommands(platform: string) {
  const launchers = platform === 'win32' ? [['py', '-3.11'], ['py', '-3.12']] : [];
  return [...launchers, ['python3.11'], ['python3.12'], ['python3'], ['python']];
}
