'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const sha = text => crypto.createHash('sha256').update(text).digest('hex');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const overlay = () => require('./helpers/girls-overlay.cjs');

test('عكس أسطر البنات الأربعة يعيد index.html للبنين بايتاً بايتاً', () => {
    const restored = overlay().beforeGirlsOverlay(read('index.html'), 'index.html');
    assert.equal(sha(restored), 'a2e999a145a4fefc9f3b08aba98b4baba3dc10de02dfa8d82271931adf9c5047');
});

test('طفرة حرف خامس خارج الأسطر الأربعة تُرفض', () => {
    const text = read('index.html');
    const mutated = text.replace('<!DOCTYPE html>', '<!DOCTYPE htmL>');
    assert.notEqual(mutated, text);
    assert.throws(() => overlay().beforeGirlsOverlay(mutated, 'index.html'), /girls overlay|البنات/i);
});

test('تغيير سطر من أسطر البنات الأربعة يُرفض', () => {
    const text = read('index.html');
    const mutated = text.replace('border-radius:20px; background:transparent;', 'border-radius:21px; background:transparent;');
    assert.notEqual(mutated, text);
    assert.throws(() => overlay().beforeGirlsOverlay(mutated, 'index.html'), /girls overlay|البنات/i);
});

test('فروق فرع البنات عن مرجع البنين محصورة ببصمات الملفات الأربعة', () => {
    const expected = {
        '.firebaserc': 'bdfb655c59276223d7ff22bdc727079dd8fb4db50e9db6659fb15d71ee029e36',
        'firebase-config.js': '5d73bc5d783aaa3bfac00838bd8b23dac4645dab2c51d9f4fd61dc94bec1d5ee',
        'index.html': '0839b77b172eb71936fa3a5d124d043db6cb5863943477fc1d7b594a81171429',
        'tests/girls-hide-period-local.test.cjs': '28e466190f81ac95845ec152ad6778465e9aa5c7ecd43266136b1ab4a0b2e2c4'
    };
    const changed = cp.execFileSync('git', ['diff', '--name-only', '086a349', 'e22874d'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/).sort();
    assert.deepEqual(changed, Object.keys(expected).sort());
    const products = cp.execFileSync('git', ['diff', '--name-only', 'f55f5cd', '--', '.', ':!tests'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean).sort();
    assert.deepEqual(products, ['.firebaserc', 'firebase-config.js', 'index.html']);
    for (const [file, hash] of Object.entries(expected)) assert.equal(sha(fs.readFileSync(path.join(root, file))), hash, file);
});

test('ملفات تدقيق الطبقة الجديدة وتعديلاتها مسجلة ببصمات ثابتة', () => {
    const { assertGirlsPrivateFiles, assertAuditEdits } = overlay();
    assertGirlsPrivateFiles();
    assertAuditEdits();
    const row = require('./rules/design-expectation-audit.json').girlsOverlay;
    const expected = [...row.auditEdits.map(e => e.file), 'tests/rules/design-expectation-audit.json',
        'tests/girls-overlay-audit-local.test.cjs', 'tests/helpers/girls-overlay.cjs', 'tests/girls-hide-period-local.test.cjs', 'tests/girls-supervisor-edit-local.test.cjs'].sort();
    const changed = cp.execFileSync('git', ['diff', '--name-only', 'f55f5cd', '--', 'tests'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/);
    const untracked = cp.execFileSync('git', ['ls-files', '--others', '--exclude-standard', '--', 'tests'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/);
    assert.deepEqual([...new Set([...changed, ...untracked])].filter(Boolean).sort(), expected);
});
