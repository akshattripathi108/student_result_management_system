const express = require('express');
const fs = require('fs');
const path = require('path');
const bodyParser = require('body-parser');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA = {
  students: path.join(__dirname, 'students.json'),
  sections: path.join(__dirname, 'sections.json'),
  results: path.join(__dirname, 'results.json')
};

app.use(bodyParser.json());
app.use(express.static(__dirname));

function readFile(p){
  try{
    if(!fs.existsSync(p)) fs.writeFileSync(p, JSON.stringify([], null, 2));
    const raw = fs.readFileSync(p, 'utf8') || '[]';
    return JSON.parse(raw);
  } catch(e){ console.error('readFile error', e); return []; }
}
function writeFile(p, data){ fs.writeFileSync(p, JSON.stringify(data, null, 2)); }

const DEFAULT_SECTIONS = [
  { id: 'sec-A', name: 'Section A', description: '' },
  { id: 'sec-B', name: 'Section B', description: '' },
  { id: 'sec-C', name: 'Section C', description: '' },
  { id: 'sec-D', name: 'Section D', description: '' }
];

function ensureDefaultSections(){
  const p = DATA.sections;
  let arr = readFile(p);
  if(!arr || arr.length === 0){ writeFile(p, DEFAULT_SECTIONS); return; }
  const names = new Set(arr.map(x=>x.name));
  let changed = false;
  DEFAULT_SECTIONS.forEach(def => {
    if(!names.has(def.name)){
      let newId = def.id;
      const ids = new Set(arr.map(x=>x.id));
      if(ids.has(newId)) newId = def.id + '-' + Date.now();
      arr.push({ id: newId, name: def.name, description: def.description });
      changed = true;
    }
  });
  if(changed) writeFile(p, arr);
}
ensureDefaultSections();

function gradeFromMarksNum(m){
  if (m === null || m === undefined) return '';
  const s = String(m).trim();
  if (s === '') return '';
  const n = parseFloat(s);
  if (!isFinite(n)) return '';
  if (n >= 90) return 'A';
  if (n >= 80) return 'B';
  if (n >= 70) return 'C';
  if (n >= 60) return 'D';
  return 'F';
}
function gradeNumeric(g){
  if (g === 'A') return 4;
  if (g === 'B') return 3;
  if (g === 'C') return 2;
  if (g === 'D') return 1;
  if (g === 'F') return 0;
  return null;
}

/* STUDENTS */
app.get('/api/students', (req, res) => {
  const students = readFile(DATA.students);
  const sections = readFile(DATA.sections);
  const out = students.map(s => ({ ...s, sectionName: (sections.find(x=>String(x.id)===String(s.sectionId))||{}).name || '' }));
  res.json(out);
});
app.get('/api/students/:id', (req, res) => {
  const s = readFile(DATA.students).find(x => String(x.id) === String(req.params.id));
  if(!s) return res.status(404).json({ message:'Not found' });
  res.json(s);
});
app.post('/api/students', (req, res) => {
  const { name, email, sectionId, enrollmentDate } = req.body;
  if(!name || !email) return res.status(400).json({ message:'Name and email required' });
  const arr = readFile(DATA.students);
  const id = Date.now().toString();
  arr.push({ id, name, email, sectionId: sectionId || '', enrollmentDate: enrollmentDate || '' });
  writeFile(DATA.students, arr);
  res.status(201).json(arr[arr.length-1]);
});
app.put('/api/students/:id', (req, res) => {
  const arr = readFile(DATA.students);
  const idx = arr.findIndex(s => String(s.id) === String(req.params.id));
  if(idx === -1) return res.status(404).json({ message:'Not found' });
  const { name, email, sectionId, enrollmentDate } = req.body;
  arr[idx] = { ...arr[idx], name, email, sectionId: sectionId || '', enrollmentDate: enrollmentDate || '' };
  writeFile(DATA.students, arr);
  res.json(arr[idx]);
});
app.delete('/api/students/:id', (req, res) => {
  let arr = readFile(DATA.students);
  const before = arr.length;
  arr = arr.filter(s => String(s.id) !== String(req.params.id));
  if(arr.length === before) return res.status(404).json({ message:'Not found' });
  writeFile(DATA.students, arr);
  res.json({ message: 'Deleted' });
});

/* SECTIONS */
app.get('/api/sections', (req, res) => res.json(readFile(DATA.sections)));
app.get('/api/sections/:id', (req, res) => {
  const s = readFile(DATA.sections).find(x => String(x.id) === String(req.params.id));
  if(!s) return res.status(404).json({ message:'Not found' });
  res.json(s);
});
app.post('/api/sections', (req, res) => {
  const { name, description } = req.body;
  if(!name) return res.status(400).json({ message:'Name required' });
  const arr = readFile(DATA.sections);
  const id = Date.now().toString();
  arr.push({ id, name, description: description || '' });
  writeFile(DATA.sections, arr);
  res.status(201).json(arr[arr.length-1]);
});
app.put('/api/sections/:id', (req, res) => {
  const arr = readFile(DATA.sections);
  const idx = arr.findIndex(s => String(s.id) === String(req.params.id));
  if(idx === -1) return res.status(404).json({ message:'Not found' });
  const { name, description } = req.body;
  arr[idx] = { ...arr[idx], name, description: description || '' };
  writeFile(DATA.sections, arr);
  res.json(arr[idx]);
});
app.delete('/api/sections/:id', (req, res) => {
  let arr = readFile(DATA.sections);
  const before = arr.length;
  arr = arr.filter(s => String(s.id) !== String(req.params.id));
  if(arr.length === before) return res.status(404).json({ message:'Not found' });
  writeFile(DATA.sections, arr);
  res.json({ message: 'Deleted' });
});

/* RESULTS: server computes and stores grade from marks ONLY */
app.get('/api/results', (req, res) => {
  const arr = readFile(DATA.results);
  const students = readFile(DATA.students);
  const sections = readFile(DATA.sections);
  const enriched = arr.map(r => {
    const stu = students.find(s => String(s.id) === String(r.studentId));
    const sec = sections.find(s => String(s.id) === String(r.sectionId));
    const marksVal = (r.marks === null || r.marks === undefined) ? null : parseFloat(String(r.marks));
    const computed = gradeFromMarksNum(marksVal);
    const grade = computed || '';
    return { ...r, studentName: stu ? stu.name : '(deleted)', sectionName: sec ? sec.name : '', grade };
  });
  res.json(enriched);
});
app.get('/api/results/:id', (req, res) => {
  const r = readFile(DATA.results).find(x => String(x.id) === String(req.params.id));
  if(!r) return res.status(404).json({ message:'Not found' });
  const students = readFile(DATA.students);
  const sections = readFile(DATA.sections);
  const stu = students.find(s => String(s.id) === String(r.studentId));
  const sec = sections.find(s => String(s.id) === String(r.sectionId));
  const marksVal = (r.marks === null || r.marks === undefined) ? null : parseFloat(String(r.marks));
  const grade = gradeFromMarksNum(marksVal) || '';
  res.json({ ...r, studentName: stu ? stu.name : '(deleted)', sectionName: sec ? sec.name : '', grade });
});

app.post('/api/results', (req, res) => {
  const { studentId, sectionId, subject, marks, date } = req.body;
  if(!studentId || !subject) return res.status(400).json({ message:'student and subject required' });
  const marksVal = (marks === null || marks === undefined || String(marks).trim() === '') ? null : parseFloat(String(marks).trim());
  if (marksVal === null || !isFinite(marksVal)) return res.status(400).json({ message:'marks must be a numeric value' });
  const arr = readFile(DATA.results);
  const id = Date.now().toString();
  const finalGrade = gradeFromMarksNum(marksVal) || '';
  const rec = { id, studentId, sectionId: sectionId || '', subject, marks: marksVal, grade: finalGrade, date: date || '' };
  arr.push(rec);
  writeFile(DATA.results, arr);
  res.status(201).json(rec);
});

app.put('/api/results/:id', (req, res) => {
  const arr = readFile(DATA.results);
  const idx = arr.findIndex(x => String(x.id) === String(req.params.id));
  if(idx === -1) return res.status(404).json({ message:'Not found' });
  const { studentId, sectionId, subject, marks, date } = req.body;
  const marksVal = (marks === null || marks === undefined || String(marks).trim() === '') ? null : parseFloat(String(marks).trim());
  if (marksVal === null || !isFinite(marksVal)) return res.status(400).json({ message:'marks must be a numeric value' });
  const finalGrade = gradeFromMarksNum(marksVal) || '';
  arr[idx] = { ...arr[idx], studentId, sectionId: sectionId || '', subject, marks: marksVal, grade: finalGrade, date: date || '' };
  writeFile(DATA.results, arr);
  res.json(arr[idx]);
});

app.delete('/api/results/:id', (req, res) => {
  let arr = readFile(DATA.results);
  const before = arr.length;
  arr = arr.filter(x => String(x.id) !== String(req.params.id));
  if(arr.length === before) return res.status(404).json({ message:'Not found' });
  writeFile(DATA.results, arr);
  res.json({ message: 'Deleted' });
});

/* ANALYTICS */
app.get('/api/analytics', (req, res) => {
  const results = readFile(DATA.results);
  const sections = readFile(DATA.sections);
  const map = new Map();
  results.forEach(r => {
    const sid = r.sectionId || '';
    if(!map.has(sid)) map.set(sid, []);
    map.get(sid).push(r);
  });
  const averages = [];
  for (const [sid, arr] of map.entries()){
    const sec = sections.find(s => String(s.id) === String(sid));
    const sectionName = sec ? sec.name : (sid === '' ? '(none)' : sid);
    const numericVals = arr.map(a => {
      const g = gradeFromMarksNum(a.marks);
      return gradeNumeric(g);
    }).filter(n => n !== null);
    const count = numericVals.length;
    const avgNumeric = count ? numericVals.reduce((s,x)=>s+x,0)/count : 0;
    const avgLetter = avgNumeric >= 3.5 ? 'A' : avgNumeric >= 2.5 ? 'B' : avgNumeric >= 1.5 ? 'C' : avgNumeric >= 0.5 ? 'D' : 'F';
    averages.push({ sectionId: sid, sectionName, count, avgNumeric, avgLetter });
  }
  sections.forEach(sec => {
    if (!averages.find(a => String(a.sectionId) === String(sec.id))) {
      averages.push({ sectionId: sec.id, sectionName: sec.name, count: 0, avgNumeric: 0, avgLetter: 'N/A' });
    }
  });
  averages.sort((a,b) => (a.sectionName||'').localeCompare(b.sectionName||''));
  res.json({ averages });
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
