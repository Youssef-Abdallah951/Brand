import fs from 'fs';
const p = 'src/pages/AdminDashboard.tsx';
let s = fs.readFileSync(p, 'utf8');
s = s.replace(
  `tags: (p.tags ?? []).filter((t): t is "new" | "bestseller" => t === "new" || t === "bestseller"),`,
  `tags: (Array.isArray(p.tags) ? p.tags : []).filter((t): t is "new" | "bestseller" => t === "new" || t === "bestseller"),`
);
fs.writeFileSync(p, s);
console.log('ok');
