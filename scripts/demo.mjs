/*
  npm run demo
  Bina MongoDB URL ke app chalakar dekhne ke liye. Database sirf memory me banta hai,
  band karte hi mit jata hai. Pehli baar MongoDB ka program download hota hai.
*/
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server-core";

const root = new URL("../", import.meta.url);
const port = process.env.PORT ?? "3000";
const origin = `http://localhost:${port}`;
const password = "deewangi123";

const free = await new Promise((done) => {
  const probe = createServer().once("error", () => done(false));
  probe.listen(Number(port), () => probe.close(() => done(true)));
});
if (!free) {
  console.error(`Port ${port} par pehle se kuch chal raha hai. Use band karo, ya aise chalao: PORT=3100 npm run demo`);
  process.exit(1);
}

console.log("Demo database shuru ho raha hai (pehli baar thoda time lagega)…");
const mongo = await MongoMemoryServer.create();
const next = fileURLToPath(new URL("node_modules/next/dist/bin/next", root));
const app = spawn(process.execPath, [next, process.env.DEMO_BUILD ? "start" : "dev", "-p", port], {
  cwd: fileURLToPath(root),
  stdio: "inherit",
  env: {
    ...process.env,
    MONGODB_URI: mongo.getUri(),
    MONGODB_DB: "demo",
    SESSION_SECRET: "demo-secret-".padEnd(40, "x"),
    ADMIN_USERNAME: "admin",
    ADMIN_PASSWORD: password,
  },
});
const stop = async () => {
  app.kill();
  await mongo.stop();
  process.exit();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
app.on("exit", stop);

const send = async (path, body, cookie, method = "POST") => {
  const res = await fetch(origin + path, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie && { cookie }) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: ${await res.text()}`);
  return { data: await res.json(), cookie: res.headers.getSetCookie()[0]?.split(";")[0] };
};
const login = async (username) => (await send("/api/auth/login", { username, password })).cookie;

for (let i = 0; ; i++) {
  try {
    await fetch(origin + "/login");
    break;
  } catch (err) {
    if (i > 60) throw err;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

const admin = await login("admin");
for (const name of ["neha", "rohit"])
  await send("/api/users", { username: name, name: name === "neha" ? "नेहा" : "रोहित", password, role: "member" }, admin);

const story = async (form) => (await send("/api/stories", form, admin)).data.id;
const main = await story({ title: "दीवानगी", tagline: "Pratha & Reyansh Ki Love Story", cover: "haldi" });
const ids = [];
for (const [i, title] of ["झील के किनारे", "परी", "बरसी"].entries()) {
  const text = await readFile(new URL(`demo/${i + 1}.txt`, root), "utf8");
  ids.push((await send(`/api/stories/${main}/episodes`, { order: i + 1, title, text }, admin)).data.id);
}

// Doosri kahani sirf neha (aur admin) ko dikhti hai, rohit ko nahi.
const people = (await (await fetch(origin + "/api/users", { headers: { cookie: admin } })).json()).users;
const second = await story({
  title: "आखिरी ट्रेन",
  tagline: "दूसरी कहानी का नमूना",
  cover: "neela",
  everyone: false,
  members: [people.find((u) => u.username === "neha").id],
});
await send(`/api/stories/${second}/episodes`, { order: 1, title: "", text: await readFile(new URL("demo/train.txt", root), "utf8") }, admin);

// Thode namune ke note aur badlav, taaki sab khali na lage.
const neha = await login("neha");
const rohit = await login("rohit");
const get = async (path) => (await fetch(origin + path, { headers: { cookie: admin } })).json();
const { blocks } = await get(`/api/episodes/${ids[0]}`);
const find = (words) => blocks.find((b) => b.text.includes(words));
const note = async (words, kind, text, cookie) => {
  const block = find(words);
  return (await send(`/api/episodes/${ids[0]}/notes`, { blockId: block.id, quote: words, start: block.text.indexOf(words), kind, text }, cookie)).data.note;
};
await note("धीरे से मुस्कुराए", "voice", "यहां 2 सेकंड रुकना, फिर अगली लाइन बहुत धीमी आवाज में।", neha);
const ask = await note("शंकर को चॉकलेट केक बिल्कुल पसंद नहीं है", "ask", "शंकर काका का नाम पहले आ चुका है ना? नए सुनने वाले को समझ आएगा?", rohit);
await send(`/api/notes/${ask.id}/replies`, { text: "हां, पार्ट 17 में वही बक्सा लेकर आए थे।" }, neha);
await note("सौ कदम पीछे", "idea", "यह लाइन बहुत अच्छी है। थंबनेल पर भी लगा सकते हैं।", rohit);
const photo = find("पॉकेट से फोटो");
await send(`/api/episodes/${ids[0]}/blocks/${photo.id}`, { text: "उसने अपनी पॉकेट से वह पुरानी फोटो निकाली और बेंच पर दोनों के बीच में रख दी।", rev: 1 }, neha, "PATCH");
await send(`/api/episodes/${ids[0]}`, { status: "review" }, admin, "PATCH");

console.log(`
  Demo taiyar hai: ${origin}

  Admin:   admin / ${password}
  Member:  neha  / ${password}
  Member:  rohit / ${password}

  Band karne ke liye Ctrl+C
`);
