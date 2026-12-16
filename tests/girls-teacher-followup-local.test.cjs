// «متابعة إدخال المعلمات» في موقع البنات — 2026-12-15: التعديل الخامس للبنات (البطاقة، القسم 13).
// المرجع: D:\المهره\notes\features\teacher-entry-followup-card.md
// يقرأ index.html كما يُنشر للبنات، ويشغّل دوال القسم في vm بالثابت كما هو في الملف (بلا أي قلب)،
// بالحزام وبيانات أمثلة القبول نفسها في tests/teacher-followup-local.test.cjs.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function source(name) {
    const start = html.search(new RegExp(`(?:async )?function ${name}\\(`));
    assert.ok(start >= 0, 'الدالة غير موجودة: ' + name);
    for (let end = html.indexOf('}', start); end >= 0; end = html.indexOf('}', end + 1)) {
        const candidate = html.slice(start, end + 1);
        try { new vm.Script(`(${candidate})`); return candidate; } catch {}
    }
    throw Error(name);
}
function between(startMark, endMark) {
    const start = html.indexOf(startMark), end = html.indexOf(endMark, start);
    assert.ok(start >= 0 && end > start, 'المقطع غير موجود: ' + startMark);
    return html.slice(start, end);
}

// بيانات أمثلة القبول: 5 حلقات بأعداد 18 و20 و16 و18 و20، اليوم الثلاثاء 2026-12-15.
const TODAY = '2026-12-15';
const IDS = ['a', 'b', 'c', 'd', 'e'], NAMES = ['أ', 'ب', 'ج', 'د', 'هـ'], COUNTS = [18, 20, 16, 18, 20];
const PAST_DATES = ['2026-12-01', '2026-12-02', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-13', '2026-12-14'];
const at = (date, hhmm) => Date.parse(`${date}T${hhmm}:00+03:00`);
function fixture() {
    const list = [];
    IDS.forEach((halaqaId, h) => {
        for (let i = 0; i < COUNTS[h]; i++) {
            const history = {};
            for (const date of PAST_DATES) history[date] = { attended: true };
            list.push({ id: list.length + 1, name: `${NAMES[h]} طالبة ${String(i + 1).padStart(2, '0')}`, halaqaId, history });
        }
    });
    const of = id => list.filter(s => s.halaqaId === id);
    of('a').slice(-2).forEach(s => { delete s.history['2026-12-14']; });
    of('b').slice(0, 8).forEach((s, i) => {
        s.history[TODAY] = i === 7 ? { attended: false, absence: 'excused' }
            : { attended: true, entries: { e1: { kind: 'new', grade: 'excellent', spec: { from: [78, 1], to: [78, 20] }, at: at(TODAY, i === 3 ? '21:40' : '19:05') } } };
    });
    of('c').slice(0, 12).forEach(s => { s.history[TODAY] = { attended: true }; });
    [...of('d'), ...of('e')].forEach(s => { s.history[TODAY] = { attended: true }; });
    return list;
}

// الجولتان 2 و3 (دمج 5d3ba1d): الحزام يقبل قائمة ويوماً وبداية فصل وحلقات اختيارية؛ الافتراضي كما كان تماماً.
function harness({ list = fixture(), today = TODAY, termStart = '2026-12-01', halaqaIds = IDS } = {}) {
    const state = { navigation: [], writes: [], selected: [], toasts: [],
        season: { id: 'season-1', termStart, termEnd: '2027-01-28', calendar: [], frozenWeeks: { '2026-11-29': true, '2026-12-06': true } },
        settings: { workingDays: [0, 1, 2, 3], stages: [], grades: [{ id: 'excellent', name: 'ممتاز' }],
            teachers: IDS.map((id, i) => ({ id: 't' + id, name: 'معلمة ' + NAMES[i] })),
            halaqas: IDS.map((id, i) => ({ id, name: NAMES[i], teacherId: 't' + id, active: true })).filter(h => halaqaIds.includes(h.id)) } };
    const elements = new Map();
    const element = id => {
        if (!elements.has(id)) elements.set(id, { id, style: {}, dataset: {}, innerHTML: '', textContent: '', title: '', contains: () => true, querySelectorAll: () => [] });
        return elements.get(id);
    };
    const reads = new Set(['getCurrentProgramId', 'isCurrentSeasonArchived', 'getSettings', 'getCurrentSeason', 'getCurrentSeasonId', 'getCurrentProgram']);
    const programs = new Proxy({
        getCurrentProgramId: () => 'general', isCurrentSeasonArchived: () => false, getSettings: () => state.settings,
        getCurrentSeason: () => state.season, getCurrentSeasonId: () => state.season.id, getCurrentProgram: () => ({ id: 'general', settings: state.settings })
    }, { get: (target, key) => reads.has(key) ? target[key] : () => { state.writes.push(String(key)); return { success: true }; } });
    const ctx = vm.createContext({ console, Date, Intl, Map, Set, Number, String, Object, Array, JSON, Math, Promise, encodeURIComponent,
        document: { getElementById: element, querySelectorAll: () => [] },
        window: { almahraPrograms: programs, addEventListener() {}, almahraData: { isReady: () => true } },
        measureReady: () => true, canWriteView: () => true, showToast: (...args) => state.toasts.push(args),
        getProgramSettings: () => state.settings, goHome: id => state.navigation.push(id), renderStudentsGrid: () => state.selected.push('render'),
        saveData: () => state.writes.push('saveData'), openGeneralAbsenceModal: () => state.writes.push('openGeneralAbsenceModal'),
        getFollowupAbsentees: () => [], generalStalledMemorization: () => [], generalRecitationSupport: () => [],
        getGeneralSchoolDates: () => [], generalHomeFollowupCard: () => '', renderGeneralPerformance() {},
        quranMeta: { surahs: { references: Array.from({ length: 114 }, (_, i) => ({ name: { 77: 'سورة النبإ' }[i] || 'سورة ' + (i + 1) })) } },
        fixtures: list });
    const run = code => vm.runInContext(code, ctx);
    run(`let students = fixtures, todayStr = '${today}'; const weekKnightsState = new Map();
        let generalStudentsHalaqa = ''; let generalHomeExpanded = { context: '', stalled: false, support: false };
        const ALL_DAY_NAMES = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];`);
    run(html.match(/const teacherDisplaySurah = .*;/)[0]);
    run(html.match(/const teacherNearSurah = .*;/)[0]);
    for (const name of ['isGeneralProgram', 'getStudentHalaqa', 'escapeHTML', 'schoolCivilDate', 'formatDateLocal', 'getWeekStartDate',
        'addDaysToDateStr', 'isSeasonCalendarComplete', 'isWorkingDay', 'getSchoolDayInfo', 'getAttendanceState', 'generalAttendanceStart',
        'generalTodaySummary', 'generalTodayCardHtml', 'renderGeneralHome', 'knightsStoredSeason', 'selectGeneralStudentsHalaqa',
        'teacherRangeLabel', 'teacherSavedEntryLabel', 'teacherFollowupWeekModel', 'countLabel', 'checkWeekKnightsOnLoad'])
        run(source(name));
    run('async function ensureWeekKnightsFrozen() { return { ok: true }; }');
    // مقطع الخريطة والثابت كما هو في ملف البنات، بلا أي استبدال.
    run(between('let teacherFollowupView', 'function teacherFollowupHalaqaWord('));
    for (const name of ['teacherFollowupHalaqaWord', 'teacherFollowupReminderText', 'teacherFollowupCellHtml', 'teacherFollowupDetailHtml',
        'teacherFollowupHtml', 'teacherFollowupStudentStart', 'teacherFollowupModelNow', 'teacherFollowupRender', 'teacherFollowupAction'])
        run(source(name));
    const content = () => element('teacherFollowupContent').innerHTML;
    return { state, element, content,
        render: () => { run('renderGeneralHome()'); return content(); },
        act: data => { run(`teacherFollowupAction(${JSON.stringify(data)})`); return content(); } };
}
const detailOf = markup => (markup.match(/<tr class="gef-detail-row">[\s\S]*?<\/tr>/g) || []);
const text = markup => markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([،:)]|$)/g, '$1').replace(/\( /g, '(').trim();

test('ب1 ثابت التأنيث في ملف البنات true في سطر مستقل مرة واحدة', () => {
    assert.equal(html.split('const TEACHER_FOLLOWUP_FEMININE = true; // البنات: true').length - 1, 1);
    assert.equal(html.includes('const TEACHER_FOLLOWUP_FEMININE = false;'), false);
});

test('ب2 العرض المولَّد مؤنث: العنوان و«باقي 34 طالبة» و«سُجّلت 8 من 20 (سمّعت 7، غابت 1)» و«رسالة تذكير للمعلمة» و«افتحي الإنجاز والتحضير ←»', () => {
    const h = harness();
    const markup = h.render();
    assert.equal(h.element('teacherFollowupSection').style.display, '', 'القسم ظاهر');
    assert.equal(h.element('teacherFollowupTitleText').textContent, 'متابعة إدخال المعلمات');
    assert.match(text(markup), /اليوم: باقي 34 طالبة في 3 حلقات/);
    const detail = detailOf(h.act({ gef: 'cell', halaqa: 'b', date: TODAY }))[0];
    assert.ok(text(detail).includes('سُجّلت 8 من 20 (سمّعت 7، غابت 1)'), text(detail));
    assert.match(detail, /<a class="gef-remind" href="[^"]+">رسالة تذكير للمعلمة<\/a>/);
    const past = detailOf(h.act({ gef: 'cell', halaqa: 'a', date: '2026-12-14' }))[0];
    assert.match(past, /data-gef="go" data-halaqa="a">افتحي الإنجاز والتحضير ←<\/button>/);
    assert.deepEqual(h.state.writes, []);
});

test('ب3 لا يظهر «متابعة إدخال المعلمين» في الصفحة: لا في العرض المولَّد، ولا في الكود إلا خانة المذكر في الخريطة', () => {
    const h = harness();
    const shown = [h.render(), h.act({ gef: 'cell', halaqa: 'b', date: TODAY }), h.element('teacherFollowupTitleText').textContent, h.element('teacherFollowupHelp').title];
    for (const part of shown) assert.equal(part.includes('متابعة إدخال المعلمين'), false);
    const code = html.split('\n').filter(line => line.includes('متابعة إدخال المعلمين') && !/^\s*(\/\/|\/\*)/.test(line));
    assert.deepEqual(code.map(line => line.trim()), ["title: ['متابعة إدخال المعلمين', 'متابعة إدخال المعلمات'],"]);
});

// الجولة 3 (fix3) والجولة 3-ب (fix3b) بثابت البنات كما هو في الملف.
const girl = (name, halaqaId, joinedOn, history = {}) => ({ id: name, name, halaqaId, joinedOn, history });

test('ب4 الجولة 3: خانة يوم ماضٍ بلا إدخال ⇒ «بلا إدخال»، وخانة بلا محسوبات ⇒ «لا طالبات» لا «لا طلاب»', () => {
    const list = fixture();
    list.filter(s => s.halaqaId === 'a').forEach(s => { delete s.history['2026-12-14']; });
    const markup = harness({ list }).render();
    assert.match(markup, /class="gef-cell gef-none-past"[^>]*aria-label="أ · الإثنين: بلا إدخال"><span>بلا إدخال<\/span>/);
    const empty = harness({ list: [girl('طالبة جديدة', 'a', '2026-12-14')], halaqaIds: ['a'] }).render();
    assert.deepEqual(empty.match(/<span class="gef-cell gef-empty">[^<]*<\/span>/g), ['<span class="gef-cell gef-empty">لا طالبات</span>']);
    assert.equal(empty.includes('لا طلاب'), false);
});

test('ب5 الجولة 3-ب: حلقة فيها 3 طالبات ناقصات في يومين ماضيين (5 خانات) ⇒ «من أيام سابقة: باقي 3 طالبات في حلقة واحدة»', () => {
    const list = [girl('طالبة 1', 'a', '2026-12-10'), girl('طالبة 2', 'a', '2026-12-10'), girl('طالبة 3', 'a', '2026-12-10', { '2026-12-15': { attended: true } })];
    const markup = harness({ list, today: '2026-12-16', termStart: '2026-12-14', halaqaIds: ['a'] }).render();
    assert.ok(text(markup).includes('من أيام سابقة: باقي 3 طالبات في حلقة واحدة'), text(markup));
    assert.equal(/باقي 5|طلاب/.test(text(markup)), false, 'يعدّ الطالبات المختلفات لا الخانات، وبصيغة البنات');
});
