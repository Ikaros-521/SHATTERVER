// 验证 Toy bundle：暗示句清零、合规台词在场。用法：node verify-dialogue.mjs <bundle.js>
import fs from 'node:fs';

const s = fs.readFileSync(process.argv[2], 'utf8');
const gone = ['再深一点', '全貌'];
const present = ['继续吧', '樱园的主人', '占上一卦'];

let ok = true;
for (const w of gone) {
  if (s.includes(w)) {
    console.log(`BAD 暗示句残留: ${w}`);
    ok = false;
  }
}
for (const w of present) {
  if (!s.includes(w)) {
    console.log(`BAD 合规台词缺失: ${w}`);
    ok = false;
  }
}
console.log(ok ? 'dialogue verification ✓' : 'dialogue verification FAILED');
process.exit(ok ? 0 : 1);
