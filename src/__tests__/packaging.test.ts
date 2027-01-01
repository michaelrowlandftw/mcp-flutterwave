import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (name: string) => readFileSync(fileURLToPath(new URL(`../../${name}`, import.meta.url)), 'utf8');

describe('packaging', () => {
  // The server reads spec/flutterwave-v3.runtime.json at start-up, outside build/. The image left it out until 2027-01-01.
  it('ships the runtime spec in the Docker image and the npm package', () => {
    const runtimeStage = read('Dockerfile').split(/^FROM /m).at(-1);
    expect(runtimeStage).toMatch(/^COPY spec\/ \.\/spec\/$/m);
    expect((JSON.parse(read('package.json')) as { files: string[] }).files).toContain('spec');
  });
});
