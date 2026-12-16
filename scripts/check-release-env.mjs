// Validates required env vars for signed/notarized macOS release packaging.

const requiredVars = [
  'CSC_LINK',
  'CSC_KEY_PASSWORD',
  'APPLE_ID',
  'APPLE_APP_SPECIFIC_PASSWORD',
  'APPLE_TEAM_ID',
  'ELECTRON_UPDATE_BASE_URL',
];

const missing = requiredVars.filter(
  key => !process.env[key] || String(process.env[key]).trim().length === 0
);

if (missing.length > 0) {
  process.stderr.write(
    `${[
      'release env check failed: missing required variables',
      ...missing.map(name => `- ${name}`),
      '',
      'Tip: see docs/product/release-macos.md and .env.release.example',
    ].join('\n')}\n`
  );
  process.exit(1);
}

process.stdout.write('release env check passed\n');
