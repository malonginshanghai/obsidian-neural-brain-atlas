const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the same source order as the plugin build, without the Obsidian runtime.
const source = ['05_utils.js', '10_regions.js']
  .map(file => readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'))
  .join('\n');
const classifyNote = vm.runInNewContext(source + '\nclassifyNote;');

const fixtures = [
  ['bien', 'parietal'],       // BI inside a French word
  ['rapide', 'motor'],        // API inside a French word
  ['santé', 'brainstem'],     // no matching default keyword
  ['PowerBI', 'parietal'],
  ['ERP对接', 'parietal'],
];

for (const [title, expected] of fixtures) {
  test('default primary region for ' + title, () => {
    assert.equal(classifyNote([], title, '').region, expected);
  });
}
