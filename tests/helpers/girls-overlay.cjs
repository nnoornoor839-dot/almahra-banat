'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const row = require('../rules/design-expectation-audit.json').girlsOverlay;
const sha = data => crypto.createHash('sha256').update(data).digest('hex');

function beforeGirlsOverlay(text, file = 'index.html') {
    if (file !== row.file) return text;
    assert.equal(sha(text), row.sha256, 'girls overlay: index.html current hash mismatch');
    const lines = text.split('\n');
    for (const h of row.hunks) {
        assert.deepEqual(lines.slice(h.newLine - 1, h.newLine - 1 + h.after.length), h.after,
            `girls overlay: index.html line ${h.newLine} mismatch`);
    }
    for (const h of [...row.hunks].reverse()) {
        lines.splice(h.newLine - 1, h.after.length, ...h.before);
    }
    const reversed = lines.join('\n');
    assert.equal(sha(reversed), row.beforeSha256, 'girls overlay: boys baseline hash mismatch');
    return reversed;
}

function assertGirlsPrivateFiles() {
    for (const entry of row.privateFiles) {
        const file = path.join(root, entry.file);
        assert.ok(fs.existsSync(file), `girls overlay: missing ${entry.file}`);
        assert.equal(sha(fs.readFileSync(file)), entry.sha256, `girls overlay: ${entry.file} hash mismatch`);
    }
}

function withoutGirlsPrivateFiles(files) {
    assertGirlsPrivateFiles();
    const privateFiles = new Set(row.privateFiles.map(entry => entry.file));
    return files.filter(file => !privateFiles.has(file));
}

function assertAuditEdits() {
    for (const entry of row.auditEdits || []) {
        const file = path.join(root, entry.file);
        assert.ok(fs.existsSync(file), `girls overlay: missing audit edit ${entry.file}`);
        assert.equal(sha(fs.readFileSync(file)), entry.sha256, `girls overlay: audit edit ${entry.file} hash mismatch`);
    }
}

function auditText(file) {
    const raw = fs.readFileSync(path.join(root, file), 'utf8');
    if (file === row.file) return beforeGirlsOverlay(raw, file);
    const edit = (row.auditEdits || []).find(entry => entry.file === file);
    if (!edit) return raw;
    assert.equal(sha(raw), edit.sha256, `girls overlay: audit edit ${file} hash mismatch`);
    return cp.execFileSync('git', ['show', `f55f5cd:${file}`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
}

function historicalFilesSince(base) {
    assertGirlsPrivateFiles();
    assertAuditEdits();
    const changed = cp.execFileSync('git', ['diff', '--name-only', base, 'f55f5cd'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/);
    const untracked = cp.execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/);
    const privateFiles = new Set(row.privateFiles.map(entry => entry.file));
    return [...new Set([...changed, ...untracked])].filter(file => file && !privateFiles.has(file)).sort();
}

function historicalModifiedSince(base) {
    assertGirlsPrivateFiles();
    assertAuditEdits();
    const changed = cp.execFileSync('git', ['diff', '--name-only', '--diff-filter=M', base, 'f55f5cd'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/);
    const privateFiles = new Set(row.privateFiles.map(entry => entry.file));
    return changed.filter(file => file && !privateFiles.has(file));
}

module.exports = { beforeGirlsOverlay, assertGirlsPrivateFiles, withoutGirlsPrivateFiles, assertAuditEdits, auditText, historicalFilesSince, historicalModifiedSince };
