// أداة «التسجيلات» في موقع البنات — 2026-12-15: التعديل الرابع للبنات (البطاقة، القسم 8-5).
// المرجع: D:\المهره\notes\features\supervisor-edit-card.md
// يقرأ index.html كما يُنشر للبنات (بلا عكس طبقة البنات).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('ب1 سطر الإرشاد في نافذة التسجيلات بصيغة المؤنث: «اختاري يوماً لعرض تسجيلاته»', () => {
    const hints = html.match(/<p id="supervisorEditDayHint"[^>]*>[^<]*<\/p>/g) || [];
    assert.equal(hints.length, 1);
    assert.equal(hints[0], '<p id="supervisorEditDayHint" class="hidden text-lg text-emerald-900 mb-2">اختاري يوماً لعرض تسجيلاته</p>');
    assert.equal(html.includes('اختر يوماً لعرض تسجيلاته'), false);
});

test('ب2 في الصفحة نافذة الأداة وزر «التسجيلات» في سطر الطالبة', () => {
    assert.equal((html.match(/<div id="supervisorEditModal"[^>]*>/g) || []).length, 1);
    const block = html.slice(html.indexOf('id="supervisorEditModal"'), html.indexOf('id="generalAbsenceModal"'));
    assert.ok(block.includes('id="supervisorEditDayHint"'));
    assert.match(html, /<div class="gs-actions">[^\n]*<button type="button"[^>]*onclick="openSupervisorEditModal\(\$\{Number\(student\.id\)\}\)">التسجيلات<\/button>/);
    assert.match(html, /function openSupervisorEditModal\(id\) \{/);
});
