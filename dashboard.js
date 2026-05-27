
const SUPABASE_URL = 'https://woarkemwoixfrtdytdvm.supabase.co';
const SUPABASE_KEY = 'sb_publishable_h4UYTe2VNID9qCOFB0yKEQ_S2RU-zAk';
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

let allStudents = [];
let currentFilter = 'all';
let editingId = null;


async function doLogin() {
    const email = document.getElementById('emailIn').value.trim();
    const pass = document.getElementById('passIn').value.trim();
    const err = document.getElementById('loginErr');
    err.style.display = 'none';
    const btn = document.querySelector('.btn-login');
    btn.textContent = 'جاري الدخول...';
    btn.disabled = true;

    const { data, error } = await db.auth.signInWithPassword({ email, password: pass });

    btn.textContent = 'دخول إلى لوحة التحكم';
    btn.disabled = false;

    if (error) {
        err.style.display = 'block';
        return;
    }
    document.getElementById('loginPage').style.display = 'none';
    document.getElementById('dashPage').style.display = 'block';
    loadStudents();
}

async function doLogout() {
    await db.auth.signOut();
    document.getElementById('loginPage').style.display = 'flex';
    document.getElementById('dashPage').style.display = 'none';
    document.getElementById('emailIn').value = '';
    document.getElementById('passIn').value = '';
}

db.auth.onAuthStateChange((event, session) => {
    if (session) {
        document.getElementById('loginPage').style.display = 'none';
        document.getElementById('dashPage').style.display = 'block';
        loadStudents();
    }
});

document.getElementById('passIn').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });


async function loadStudents() {
    document.getElementById('studentsList').innerHTML = '<div class="spinner">جاري التحميل...</div>';
    const { data } = await db.from('students').select('*').order('created_at', { ascending: false });
    allStudents = data || [];
    renderStats();
    renderList();
}

function calcPct(student) {
    const grades = student.grades || [];
    let total = 0, max = 0;
    grades.forEach(g => { if (!g.subject.includes('★')) { total += g.score; max += g.max; } });
    return max > 0 ? Math.round(total / max * 100) : 0;
}

function renderStats() {
    document.getElementById('stTotal').textContent = allStudents.length;
    document.getElementById('stBlk').textContent = allStudents.filter(s => s.blocked).length;
    const active = allStudents.filter(s => !s.blocked);
    document.getElementById('stPass').textContent = active.filter(s => calcPct(s) >= 50).length;
    document.getElementById('stFail').textContent = active.filter(s => calcPct(s) < 50).length;
}

function filterBy(f, el) {
    currentFilter = f;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    renderList();
}

function renderList() {
    let list = allStudents;
    if (currentFilter === 'blocked') list = list.filter(s => s.blocked);
    else if (currentFilter !== 'all') list = list.filter(s => s.grade === currentFilter);

    if (!list.length) {
        document.getElementById('studentsList').innerHTML = '<div class="spinner">لا يوجد طلاب في هذا الفلتر</div>';
        return;
    }
    const gname = g => g === '1' ? 'الأول' : g === '2' ? 'الثاني' : 'الثالث';
    let html = '';
    list.forEach(s => {
        const pct = calcPct(s);
        const parts = s.name.split(' ');
        const av = (parts[0]?.[0] || '') + (parts[1]?.[0] || '');
        const badge = s.blocked
            ? `<span class="sbadge sb-blk">محجوب</span>`
            : pct >= 50
                ? `<span class="sbadge sb-pass">${pct}%</span>`
                : `<span class="sbadge sb-fail">راسب</span>`;
        html += `<div class="student-row" onclick="openEdit('${s.id}')">
        <div class="av">${av}</div>
        <div class="si"><div class="sn">${s.name}</div><div class="sc">${s.code} · الصف ${gname(s.grade)}</div></div>
        ${badge}
    </div>`;
    });
    document.getElementById('studentsList').innerHTML = html;
}

let subCount = 0;
function addSubjectRow(name = '', score = '', max = '100', star = false) {
    subCount++;
    const id = 'sub_' + subCount;
    const row = document.createElement('div');
    row.className = 'subject-row';
    row.id = id;
    row.innerHTML = `
    <div class="fg"><label>اسم المادة</label><input type="text" class="sub-name" value="${name}" placeholder="مثال: الرياضيات" /></div>
    <div class="fg"><label>الدرجة</label><input type="number" class="sub-score" value="${score}" placeholder="0" min="0" /></div>
    <div class="fg"><label>من</label><input type="number" class="sub-max" value="${max}" placeholder="100" min="1" /></div>
    <button class="btn-del-sub" onclick="document.getElementById('${id}').remove()">🗑</button>
    `;
    document.getElementById('subjectsList').appendChild(row);
}

function getSubjectsFromRows(container) {
    const rows = container.querySelectorAll('.subject-row');
    const grades = [];
    rows.forEach(row => {
        const name = row.querySelector('.sub-name').value.trim();
        const score = parseInt(row.querySelector('.sub-score').value) || 0;
        const max = parseInt(row.querySelector('.sub-max').value) || 100;
        if (name) grades.push({ subject: name, score, max });
    });
    return grades;
}

async function addStudent() {
    const name = document.getElementById('nName').value.trim();
    const code = document.getElementById('nCode').value.trim().toUpperCase();
    const grade = document.getElementById('nGrade').value;
    const blocked = document.getElementById('nBlocked').checked;
    const grades = getSubjectsFromRows(document.getElementById('subjectsList'));
    const ok = document.getElementById('addOk');
    const err = document.getElementById('addErr');
    ok.style.display = 'none'; err.style.display = 'none';

    if (!name || !code) { err.textContent = '⚠️ يرجى إدخال الاسم والكود.'; err.style.display = 'block'; return; }
    if (!grades.length) { err.textContent = '⚠️ يرجى إضافة مادة واحدة على الأقل.'; err.style.display = 'block'; return; }

    const { error } = await db.from('students').insert([{ name, code, grade, blocked, grades }]);
    if (error) { err.textContent = '❌ خطأ: ' + (error.message.includes('unique') ? 'الكود مستخدم بالفعل.' : error.message); err.style.display = 'block'; return; }

    ok.style.display = 'block';
    document.getElementById('nName').value = '';
    document.getElementById('nCode').value = '';
    document.getElementById('nBlocked').checked = false;
    document.getElementById('subjectsList').innerHTML = '';
    subCount = 0;
    setTimeout(() => ok.style.display = 'none', 3000);
    loadStudents();
}


let editSubCount = 0;
function addEditSubRow(name = '', score = '', max = '100') {
    editSubCount++;
    const id = 'esub_' + editSubCount;
    const row = document.createElement('div');
    row.className = 'subject-row';
    row.id = id;
    row.innerHTML = `
    <div class="fg"><label>اسم المادة</label><input type="text" class="sub-name" value="${name}" placeholder="مثال: الرياضيات" /></div>
    <div class="fg"><label>الدرجة</label><input type="number" class="sub-score" value="${score}" placeholder="0" min="0" /></div>
    <div class="fg"><label>من</label><input type="number" class="sub-max" value="${max}" placeholder="100" min="1" /></div>
    <button class="btn-del-sub" onclick="document.getElementById('${id}').remove()">🗑</button>
    `;
    document.getElementById('editSubsList').appendChild(row);
}

function openEdit(id) {
    const s = allStudents.find(x => x.id === id);
    if (!s) return;
    editingId = id;
    document.getElementById('eeName').value = s.name;
    document.getElementById('eeCode').value = s.code;
    document.getElementById('eeGrade').value = s.grade;
    document.getElementById('eeBlocked').checked = s.blocked;
    document.getElementById('editSubsList').innerHTML = '';
    editSubCount = 0;
    (s.grades || []).forEach(g => addEditSubRow(g.subject, g.score, g.max));
    document.getElementById('editModal').classList.add('open');
}

function closeModal() {
    document.getElementById('editModal').classList.remove('open');
    editingId = null;
}

async function saveEdit() {
    const name = document.getElementById('eeName').value.trim();
    const code = document.getElementById('eeCode').value.trim().toUpperCase();
    const grade = document.getElementById('eeGrade').value;
    const blocked = document.getElementById('eeBlocked').checked;
    const grades = getSubjectsFromRows(document.getElementById('editSubsList'));
    if (!name || !code) { alert('يرجى إدخال الاسم والكود'); return; }
    const { error } = await db.from('students').update({ name, code, grade, blocked, grades }).eq('id', editingId);
    if (error) { alert('خطأ: ' + error.message); return; }
    closeModal();
    loadStudents();
}

async function deleteStudent() {
    if (!confirm('هل أنت متأكد من حذف هذا الطالب؟')) return;
    await db.from('students').delete().eq('id', editingId);
    closeModal();
    loadStudents();
}

document.getElementById('editModal').addEventListener('click', e => {
    if (e.target === document.getElementById('editModal')) closeModal();
});
