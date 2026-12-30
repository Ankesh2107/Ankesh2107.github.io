// Writes the three case studies. Run: node pages.mjs
import { mkdirSync, writeFileSync } from 'node:fs';

const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const code = (label, text) => `<figure class="code"><figcaption>${label}</figcaption><pre tabindex="0"><code>${esc(text.trim())}</code></pre></figure>`;
const step = (name, what, kind = '') => `<li${kind && ` class="${kind}"`}><b>${name}</b><span>${what}</span></li>`;

const pages = [
  {
    slug: 'egca-pro', title: 'EGCA Pro', next: ['realty-ai', 'Realty AI'],
    desc: 'How EGCA Pro reads a pilot’s roster and fills in the regulator’s logbook website, which has no API.',
    intro: 'Pilots in India copy every flight into eGCA, the aviation regulator’s website, one form at a time. EGCA Pro reads the roster and fills in the form. The pilot checks it and presses submit.',
    links: [['/#try', 'Try the roster reader'], ['https://github.com/Ankesh2107/egca-pro-mobile-manual', 'App code'], ['https://github.com/Ankesh2107/overlapsai-parser-py', 'Parser code']],
    stack: 'Electron on computers, React Native on phones, Python for the PDF',
    media: '<img src="../../assets/shots/egca.webp" width="1280" height="680" alt="EGCA Pro on a computer. 16 sample flights are in the queue, two are done and the third is being filled in.">',
    caption: 'The computer app with 16 invented flights loaded.',
    body: `
<section><h2>The problem</h2><div class="prose">
<p>The website has no API, so there is nothing official to connect to. The only way in is the form a person uses.</p>
<p>The roster and the form also disagree. A roster says DEL, but the form wants VIDP. A flight that lands at 01:25 belongs to the next day. The pilot’s role is written one way by the airline and another way by the regulator.</p>
</div></section>
<section><h2>How it works</h2><ol class="flow">
${step('Roster PDF', 'A table drawn as loose words on a page')}
${step('Parser', 'Groups words into rows by height, keeps the last date it saw')}
${step('Flight queue', 'The app, with 296 airport codes translated')}
${step('Script in the page', 'Types into the real form and reports back by message')}
${step('The pilot', 'Checks the values, then submits or saves a draft', 'person')}
</ol></section>
<section class="bug"><h2>The hardest bug: a form that wasn’t there yet</h2><div class="prose">
<p>The website loads its form in pieces. My first version looked for a field once and gave up if it was missing. On a slow page the airport stayed empty and nothing told the pilot.</p>
<p>Now the script keeps looking for up to three seconds. If an airport still can’t be filled, the app gets a message and warns the pilot.</p></div>
<div class="pair">${code('Before', `
const sel = el(fieldId);
if (!sel) {
  _log('Airport select not found:', fieldId);
  return false;
}`)}${code('After', `
const waitForEl = async (id, timeout = 3000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const element = document.getElementById(id);
    if (element) return element;
    await sleep(100);
  }
  return null;
};`)}</div>
<div class="prose"><p>There was a second trap. The dropdowns are drawn by a plugin that sits on top of the real field. Setting the real one changes nothing on screen, so the script also has to tell the plugin that something changed.</p></div></section>
<section><h2>Where it stands</h2><div class="prose">
<ul><li>The parser has 14 tests in Python and 5 in JavaScript. Both versions must find the same 16 flights in the same PDF.</li>
<li>The phone app has 4 tests for flight times, formatting, airports and the injected script.</li>
<li>The password stays in the phone’s secure storage. The app has no server.</li></ul>
<p>The weak point is the website itself. If the regulator changes the page, the script needs an update. Next I’d add a saved copy of the form to test against, so a change shows up before a pilot finds it.</p>
</div></section>`,
  },
  {
    slug: 'realty-ai', title: 'Realty AI', next: ['business-os', 'Business OS'],
    desc: 'A multilingual property sales agent for chat and phone, and the serverless bug that made its replies vanish.',
    intro: 'A sales agent for a property agency. It answers on WhatsApp, Instagram, Messenger and the phone, in whatever mix of English and Hindi the customer uses. It finds listings, books visits and calls a person when it should.',
    links: [['https://realestate-lead-management.vercel.app', 'Live site'], ['https://realestate-lead-management.vercel.app/watch-demo', 'Watch the demo'], ['https://github.com/Ankesh2107/realestate_lead_management', 'Code']],
    stack: 'Next.js 16, TypeScript, Gemini, Supabase, Twilio',
    media: '<img src="../../assets/shots/realty.webp" width="1280" height="680" alt="A buyer asks for a three bedroom flat in Noida and the agent asks a follow-up question">',
    caption: 'From the live site. The agency and its 23 listings are made up.',
    body: `
<section><h2>The problem</h2><div class="prose">
<p>Property buyers write the way they talk: “2 BHK chahiye Noida mein, under 80 lakh”. They send it in three messages, on whichever app they have open.</p>
<p>A chatbot with fixed questions loses them. A free-talking model is worse, because it will happily invent a flat, a price or a booking.</p>
</div></section>
<section><h2>How it works</h2><ol class="flow">
${step('Four channels', 'WhatsApp, Instagram, Messenger, phone. Unsigned requests are refused')}
${step('Wait', 'Chat messages sent in a row are joined into one')}
${step('One turn', 'The same code answers every channel')}
${step('Gemini', 'Can only ask for one of six actions, such as “search properties”')}
${step('The action', 'My code runs it on the database and returns the real result')}
${step('A person', 'Takes over when the customer is upset or asks for one', 'person')}
</ol><div class="prose"><p>The model never touches the database. If a search fails, it is told that it failed.</p></div></section>
<section class="bug"><h2>The hardest bug: replies that vanished</h2><div class="prose">
<p>The agent waits a few seconds before it answers, so three quick messages get one reply. That works on an ordinary server. On a serverless host, the function is frozen the moment it answers WhatsApp, and the waiting reply is frozen with it.</p>
<p>Send the messages and watch both versions.</p></div>
<div class="sim" data-sim>
  <div class="lane" data-lane="before"><h3>Before</h3><div class="chat" aria-live="polite"></div><p class="state"><i></i><span>Function asleep</span></p></div>
  <div class="lane" data-lane="after"><h3>After</h3><div class="chat" aria-live="polite"></div><p class="state"><i></i><span>Function asleep</span></p></div>
  <button type="button">Send three messages</button><small>A simulation with a shorter wait. No model is called.</small>
</div>
<div class="pair">${code('Before', `
entry.timer = setTimeout(
  () => flush(k, onReply), DEBOUNCE_MS);
// the webhook returns, the host freezes the timer`)}${code('After', `
waitUntil(
  add(key, text, { ...who, onReply }, messageId));
// the host keeps running until add() is finished,
// and add() finishes after the reply is sent`)}</div>
<div class="prose"><p>Fixing it exposed a quieter one. The history query sorted oldest first and took 24 rows, so in a long chat the agent only ever saw the beginning. Short tests looked perfect.</p></div></section>
<section><h2>Where it stands</h2><div class="prose">
<ul><li>7 tests cover the waiting, the signatures, the login session, the model fallback and prices in lakh and crore.</li>
<li>If a model is retired or busy, the next one in the list takes the turn.</li>
<li>The dashboard shows leads, visits and handovers behind a login.</li></ul>
<p>Messages are joined in memory. If two land on different servers, the customer gets two replies. For a busy agency I’d move the waiting into a shared queue.</p>
</div></section>`,
    script: '../sim.js',
  },
  {
    slug: 'business-os', title: 'Business OS', next: ['egca-pro', 'EGCA Pro'],
    desc: 'A shared spreadsheet with permissions down to the column, and the memory bug that kept crashing its server.',
    intro: 'Business OS is a spreadsheet for a whole company. It works like the ones people already know, and adds roles, history, comments and a record of who changed what.',
    links: [['mailto:ankeshrai2003@gmail.com?subject=Business%20OS%20walkthrough', 'Ask for a walkthrough']],
    stack: 'Next.js, TypeScript, Prisma, PostgreSQL, the Univer spreadsheet engine',
    media: '<video src="../../assets/clips/business-os.mp4" poster="../../assets/clips/business-os.webp" width="1280" height="886" controls muted playsinline preload="none" aria-label="Recording: two stock numbers are changed, the totals and statuses recalculate, and the edits are saved"></video>',
    caption: 'Two stock numbers change, the totals and statuses follow, and each edit is saved. The report is invented. 16 seconds, no sound.',
    body: `
<section><h2>The problem</h2><div class="prose">
<p>A spreadsheet has one lock for the whole file. This client needed staff to edit some columns, see others and not know that a few exist.</p>
<p>It also had to feel like Excel. People would bring their old files and expect the formulas, colours and merged cells to survive.</p>
</div></section>
<section><h2>How it works</h2><ol class="flow">
${step('Your file', 'Excel, CSV, TSV or JSON, checked by its contents and not only its name')}
${step('The sheet', 'Edits show at once and wait in a queue')}
${step('46 API routes', 'Check the session, then the role, for that sheet and column')}
${step('Edit log', 'Every change is a row in PostgreSQL, one of 18 tables')}
${step('Checkpoint', 'A saved version you can go back to')}
${step('Everyone else', 'Sees the change live, if they’re allowed to', 'person')}
</ol></section>
<section class="bug"><h2>The hardest bug: every keystroke rebuilt the workbook</h2><div class="prose">
<p>The server had 512 MB of memory and kept dying when a few people typed at once.</p>
<p>Each edit was saved as one small row, which was right. But afterwards, in the background, the server loaded the last version, replayed every edit since and copied the whole workbook, only to update a second table. Three people typing meant three full workbooks in memory at once.</p></div>
<div class="pair">${code('Before', `
const operation = await operationRepository.append(dto);

// after every cell edit, in the background:
this.loadWorkbook(dto.workbookId).then(loaded => {
  // find the sheet, then write all of its cells again
  worksheetRepository.updateWorksheetCellData(…);
});`)}${code('After', `
const operation = await operationRepository.append(dto);

// loadWorkbook() on every cell edit rebuilds and
// copies the whole workbook, which exhausts 512 MB.
// The second table is updated at a checkpoint.`)}</div>
<div class="prose"><p>The crashes had hidden another problem. When a save was refused for lack of permission, the browser tried again, forever. Now a refused edit is dropped, and only real outages are retried, with longer and longer waits.</p></div></section>
<section><h2>Where it stands</h2><div class="prose">
<ul><li>63 tests pass. They cover permissions, sessions, linked sheets, imports and saving.</li>
<li>A checkpoint can be restored, and admin actions are written to an audit log.</li></ul>
<p>It was a client project, so the code is private. I’m happy to walk you through it on a call. Next I’d load only the rows on screen, so very large workbooks open faster.</p>
</div></section>`,
  },
];

for (const p of pages) {
  const url = `https://ankesh2107.github.io/work/${p.slug}/`, dir = new URL(`../site/work/${p.slug}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL('index.html', dir), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.title}, a case study by Ankesh Rai</title>
<meta name="description" content="${p.desc}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article"><meta property="og:url" content="${url}">
<meta property="og:title" content="${p.title}, a case study by Ankesh Rai"><meta property="og:description" content="${p.desc}">
<meta property="og:image" content="https://ankesh2107.github.io/og.jpg"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#26143a">
<link rel="icon" href="../../icon.svg">
<link rel="preload" href="../../assets/fonts/anek-latin-latin-standard-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../work.css">
</head>
<body>
<a class="skip" href="#main">Skip to the text</a>
<header><a href="../../">Ankesh Rai</a><nav aria-label="Main"><a href="../../#index">Projects</a><a href="../../#contact">Contact</a><a href="../../Ankesh_Rai_Resume.pdf">Resume</a></nav></header>
<main id="main">
<div class="top">
  <h1>${p.title}</h1>
  <div><p class="intro">${p.intro}</p><p class="links">${p.links.map(([h, t]) => `<a href="${h.replace('/#', '../../#')}">${t}</a>`).join('')}</p><p class="stack">${p.stack}</p></div>
</div>
<figure class="cloth">${p.media}<figcaption>${p.caption}</figcaption></figure>
${p.body.trim()}
</main>
<footer><a class="next" href="../${p.next[0]}/">Next: ${p.next[1]}</a><p><a href="mailto:ankeshrai2003@gmail.com">Email me</a><a href="../../">Back to the canyon</a></p></footer>
${p.script ? `<script type="module" src="${p.script}"></script>\n` : ''}</body>
</html>
`);
}
console.log(pages.length, 'pages');
