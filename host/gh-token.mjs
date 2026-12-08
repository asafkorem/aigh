// Chrome's native messaging host: answers the extension with the GitHub CLI's token for github.com.
// Chrome starts it per message with stdin/stdout framed as a 4-byte little-endian length and a JSON body.
import { execFile } from 'node:child_process';

const GH = process.env.AIGH_GH ?? 'gh';

function reply(message) {
  const body = Buffer.from(JSON.stringify(message));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(body.length);
  process.stdout.write(Buffer.concat([length, body]), () => process.exit(0));
}

let input = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  input = Buffer.concat([input, chunk]);
  if (input.length < 4 || input.length < 4 + input.readUInt32LE(0)) return;
  execFile(GH, ['auth', 'token', '--hostname', 'github.com'], (error, stdout, stderr) => {
    const token = stdout.trim();
    if (error || !token) reply({ error: (stderr || error?.message || 'gh returned no token').trim() });
    else reply({ token });
  });
});
