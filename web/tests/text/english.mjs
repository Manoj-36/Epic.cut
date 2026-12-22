// Packs the word list of the text reader: the commoner English words of SCOWL (sizes 10, 20 and 35, all spellings), by way of the npm
// package `wordlist-english` (MIT; SCOWL has a free licence of its own, its notice is kept in src/ai/text/english.LICENCE.txt).
// node tests/text/english.mjs FOLDER_OF_THE_PACKAGE     Writes src/ai/text/english.txt: three lists, each word without what it shares with the one before.
import fs from 'node:fs';
import path from 'node:path';
const from = process.argv[2], to = path.join(import.meta.dirname, '../../src/ai/text'), had = new Set();
const MORE = 'youtube instagram whatsapp facebook google tiktok netflix iphone android reel reels vlog vlogs vlogger podcast podcasts selfie selfies hashtag influencer subscribe subscribed subscriber subscribers follower followers unboxing tutorial tutorials hustle startup startups freelancer freelancing freelance gonna wanna gotta kinda lets thats whats dont cant wont didnt isnt im ive youre theyre untill okay ok lol omg wifi app apps online offline website websites blog blogs email emails india indian karnataka bangalore bengaluru mysore mysuru mumbai delhi chennai hyderabad kerala goa rupee rupees lakh lakhs crore crores'.split(' ');
const front = (ws) => { let p = ''; return ws.sort().map((w) => { let k = 0; while (k < 35 && w[k] && w[k] === p[k]) k++; p = w; return k.toString(36) + w.slice(k); }).join('\n'); };
const out = [10, 20, 35].map((n) => { const ws = ['english', 'american', 'australian', 'british', 'canadian'].flatMap((l) => JSON.parse(fs.readFileSync(path.join(from, `${l}-words-${n}.json`), 'utf8'))).map((w) => w.toLowerCase()).concat(n === 20 ? MORE : []).filter((w) => /^[a-z]+$/.test(w) && (w.length > 1 || /[ai]/.test(w)) && !had.has(w)); const u = [...new Set(ws)]; for (const w of u) had.add(w); return front(u); });
fs.writeFileSync(path.join(to, 'english.txt'), out.join('\n\n')); fs.copyFileSync(path.join(from, 'Copyright'), path.join(to, 'english.LICENCE.txt'));
console.log(had.size, 'words');
