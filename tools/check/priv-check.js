// 비공개로 옮긴 글이 공개 파일에 다시 들어오지 않았는지 — node tools/check/priv-check.js
// 글 자체를 여기에 적으면 뜻이 없으므로 「말 그대로」 칸(say)이 있는지만 본다.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..'), bad = [], J = (f) => JSON.parse(fs.readFileSync(path.join(R, f), 'utf8'));
Object.entries(J('data/sig-field.json').spots).forEach(([k, v]) => { if (v.say) bad.push('sig-field ' + k); });
J('data/sig-field-check.json').checks.forEach((q) => { if (q.say) bad.push('sig-field-check ' + q.no); });
const cat = fs.readFileSync(path.join(R, 'data/ai-catalog.json'), 'utf8'), i = cat.indexOf('"file": "sig-field.json"'); if (i >= 0 && /\\"say\\"/.test(cat.slice(i, cat.indexOf('"file"', i + 10)))) bad.push('ai-catalog 표본(ai-guide-bake 를 다시 돌린다)');
console.log(bad.length ? '❌ ' + bad.join(' · ') : '✅ 비공개 글이 공개 파일에 없다'); process.exit(bad.length ? 1 : 0);
