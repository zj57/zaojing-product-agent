import { saveApiKey } from '../lib/secrets.mjs';
process.stdout.write('Enter Dify app key (input hidden): ');
if (process.stdin.isTTY) process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
let input = '';
for await (const chunk of process.stdin) {
  for (const char of chunk) {
    if (char === '\u0003') process.exit(130);
    if (char === '\r' || char === '\n') {
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      await saveApiKey(input.trim().replace(/^<|>$/g, ''));
      process.stdout.write('\nSaved encrypted server credential.\n');
      process.exit(0);
    }
    if (char === '\u007f') input = input.slice(0, -1); else input += char;
  }
}
