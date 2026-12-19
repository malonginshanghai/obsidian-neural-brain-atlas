#!/usr/bin/env node
// Checks the interface languages: every locale has the same keys, variables and
// tags as French, language detection, plural rules, and that the interface
// language never changes classification.   Usage: node tools/test-i18n.js
const fs = require('fs'), path = require('path'), Module = require('module');
const file = path.join(__dirname, '..', 'main.js');
const src = fs.readFileSync(file, 'utf8') +
  '\nmodule.exports._t = { LOCALES, REGION_L10N, REGIONS, resolveLocale, setLocale, t, tn, classifyNote };';
let lang = 'en';
const stub = { Plugin: class {}, ItemView: class {}, Setting: class {}, PluginSettingTab: class {}, Notice: class {}, getLanguage: () => lang };
const load = Module._load;
Module._load = (r, ...a) => (r === 'obsidian' ? stub : load(r, ...a));
const m = new Module(file); m.filename = file; m.paths = []; m._compile(src, file);
const T = m.exports._t;
let fail = 0;
const ok = (c, msg) => { console.log((c ? 'ok    ' : 'FAIL  ') + msg); if (!c) fail++; };

const marks = (s) => (String(s).match(/\{\w+\}|<\/?\w+>/g) || []).sort().join();
const frKeys = Object.keys(T.LOCALES.fr).sort();
const enKeys = Object.keys(T.LOCALES.en).filter((k) => k !== 'plural.zero').sort();
ok(JSON.stringify(frKeys) === JSON.stringify(enKeys), 'en has the same keys as fr (' + enKeys.length + ')');
ok(Object.keys(T.LOCALES.zh).every((k) => k in T.LOCALES.en && k in T.LOCALES.fr), 'every zh key exists in fr and en');
ok(frKeys.every((k) => marks(T.LOCALES.fr[k]) === marks(T.LOCALES.en[k])), 'same variables and tags in fr and en');
for (const code of Object.keys(T.REGION_L10N)) {
  const tr = T.REGION_L10N[code];
  ok(T.REGIONS.every((r) => tr[r.id] && tr[r.id].name && tr[r.id].short && tr[r.id].role && tr[r.id].desc), code + ': all regions translated');
}

const auto = (l) => { lang = l; return T.resolveLocale('auto'); };
ok(auto('en') === 'en' && auto('en-GB') === 'en' && auto('de') === 'en', 'auto: English and other languages -> en');
ok(auto('fr') === 'fr' && auto('zh') === 'zh' && auto('zh-TW') === 'zh', 'auto: fr -> fr, zh / zh-TW -> zh');
ok(T.resolveLocale('en') === 'en' && T.resolveLocale('fr') === 'fr' && T.resolveLocale('zh') === 'zh', 'forced language is respected');

T.setLocale('en');
ok(T.tn('tip.synapses', 0) === '0 synapses' && T.tn('tip.synapses', 1) === '1 synapse' && T.tn('tip.synapses', 2) === '2 synapses', 'en plurals for 0 / 1 / 2');
ok(T.REGIONS[0].name === 'Prefrontal cortex' && T.REGIONS[0].short === 'PREFRONTAL', 'en region names');
T.setLocale('fr');
ok(T.tn('tip.synapses', 0) === '0 synapse' && T.tn('tip.synapses', 2) === '2 synapses' && T.REGIONS[0].name === 'Cortex préfrontal', 'fr unchanged');
T.setLocale('zh');
ok(T.tn('search.hits', 1) === '1 个匹配' && T.REGIONS[0].name === '前额叶', 'zh unchanged');

const cases = [[['sante'], 'x', 'a/x.md'], [['apprentissage'], 'x', 'a/x.md'], [[], 'Bien rapide', 'a/b.md'], [['决策'], 'x', 'a/x.md']];
const run = () => JSON.stringify(cases.map((c) => [T.classifyNote(c[0], c[1], c[2], true).region, T.classifyNote(c[0], c[1], c[2], false).region]));
const byLocale = ['zh', 'fr', 'en'].map((l) => { T.setLocale(l); return run(); });
ok(byLocale[0] === byLocale[1] && byLocale[1] === byLocale[2], 'classification is the same in zh, fr and en');

console.log(fail ? fail + ' check(s) failed' : 'all checks passed');
process.exit(fail ? 1 : 0);
