import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

// Local source scan only. It never uploads files or prints matched credential text.
const names = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const included = names.filter(name => /^(app\.config\.js|app\.json|eas\.json|index\.js|metro\.config\.js|src\/|plugins\/|assets\/)/.test(name));
const patterns = [
  ['private key block', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['private service token', /\b(?:sk_live_|rk_live_|whsec_|clerk_sk_)[A-Za-z0-9_-]{12,}/],
  ['inline secret assignment', /(?:CLERK_SECRET_KEY|REVENUECAT_SECRET_KEY|SENTRY_AUTH_TOKEN|CLOUDFLARE_API_TOKEN)\s*[:=]\s*['"][^'"\s]{12,}['"]/],
];
const issues = [];
for (const name of included) {
  if (!/\.(?:js|json|ts|tsx|mjs|cjs|txt)$/.test(name) || statSync(name).size > 2_000_000) continue;
  const contents = readFileSync(name, 'utf8');
  for (const [label, pattern] of patterns) if (pattern.test(contents)) issues.push(`${name}: ${label}`);
}
if (issues.length) {
  console.error(`Release source scan found ${issues.length} suspicious location(s):`);
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
} else console.log(`Release source scan: ${included.length} candidate paths checked; no private credential patterns found.`);
