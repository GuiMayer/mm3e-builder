import { readFileSync, writeFileSync } from 'node:fs';

const { numPassedTests: count } = JSON.parse(readFileSync('test-results.json', 'utf8'));
if (!Number.isSafeInteger(count) || count < 1) throw new Error('Missing Vitest pass count');

const label = count.toLocaleString('en-US') + ' passed';
const width = 53 + label.length * 7;
writeFileSync('dist/tests.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="tests: ${label}">
  <title>tests: ${label}</title>
  <clipPath id="box"><rect width="100%" height="20" rx="3"/></clipPath>
  <g clip-path="url(#box)">
    <rect width="100%" height="20" fill="#555"/>
    <rect x="41" width="100%" height="20" fill="#26834a"/>
  </g>
  <g fill="white" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle">
    <text x="20.5" y="14">tests</text>
    <text x="${(width + 41) / 2}" y="14">${label}</text>
  </g>
</svg>\n`);
