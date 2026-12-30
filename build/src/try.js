// The playable roster: the parser from EGCA Pro, with the app's airport table.
import { parseLines, minutes, hours } from './roster.js';
import AIRPORTS from './airports.json';

const $ = s => document.querySelector(s), text = $('#roster-text'), body = $('#log'), total = $('#log-total'), note = $('#log-note'), fill = $('.fill'), bar = $('.bar'), book = $('.logbook');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, ROWS = 6, PROBE = 'ZZ1234 00:00 - 00:01 AAA - BBB FO Flight Time: 00:01';
let filled = false, run = 0;

const isDate = line => parseLines([line, PROBE]).length === 1;
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const place = code => AIRPORTS[code] || `${code}?`;
const block = f => (minutes(f.arrTime) - minutes(f.depTime) + 1440) % 1440;
const cells = f => [f.date, f.flightNumber, place(f.departure), f.depTime, place(f.arrival), f.arrTime + (f.arrivesNextDay ? ' +1' : ''), f.dgcaRole, f.flightTime];

function row(values) {
  const tr = document.createElement('tr');
  values.forEach((v, i) => { const td = document.createElement('td'), s = document.createElement('span'); if (i === 0 && v) { const y = document.createElement('i'); y.textContent = v.slice(5); s.append(v.slice(0, 5), y); } else s.textContent = v; s.style.setProperty('--c', i); td.append(s); tr.append(td); });
  return tr;
}
function read() {
  const lines = text.value.split('\n'), written = lines.filter(l => l.trim()), flights = parseLines(lines);
  return { lines, flights, skipped: written.length - written.filter(isDate).length - flights.length };
}
function say({ flights, skipped }) {
  const said = [flights.length ? `${count(flights.length, 'flight')} logged.` : 'No flights found. A flight needs a date above it and a line like the others.'];
  if (skipped > 0) said.push(`${count(skipped, 'line')} skipped, because ${skipped === 1 ? 'it isn’t' : 'they aren’t'} a flight.`);
  for (const f of flights) {
    if (block(f) !== minutes(f.flightTime)) said.push(`${f.flightNumber}: the clock times add up to ${hours(block(f))}, but the roster says ${f.flightTime}.`);
    for (const code of [f.departure, f.arrival]) if (!AIRPORTS[code]) said.push(`${code} isn’t in the airport table.`);
  }
  if (flights.some(f => f.arrivesNextDay)) said.push('“+1” means it landed after midnight.');
  note.textContent = said.join(' ');
}
function pad() { while (body.rows.length < ROWS) body.append(row(Array(8).fill(''))); }
function draw(result, animate) {
  const old = [...body.rows].map(r => [...r.cells].map(c => c.textContent));
  body.replaceChildren(...result.flights.map((f, y) => { const tr = row(cells(f)); if (animate) tr.className = 'typed'; else [...tr.cells].forEach((c, x) => { if (old[y]?.[x] !== c.textContent) c.className = 'new'; }); return tr; }));
  pad(); total.textContent = hours(result.flights.reduce((t, f) => t + minutes(f.flightTime), 0)); say(result);
}
const wait = ms => new Promise(r => setTimeout(r, ms));

async function play() {
  const mine = ++run, result = read(); filled = true; book.classList.add('on'); fill.blur();
  if (calm) return draw(result, false);
  body.replaceChildren(); pad(); total.textContent = ''; note.textContent = 'Reading the roster';
  const high = parseFloat(getComputedStyle(text).lineHeight); let sum = 0, n = 0; bar.classList.add('on'); text.scrollTop = 0;
  for (let i = 0; i < result.lines.length; i++) {
    if (mine !== run) return;
    if (!result.lines[i].trim()) continue;
    bar.style.transform = `translateY(${i * high}px)`; await wait(170); if (mine !== run) return;
    const f = parseLines(result.lines.slice(0, i + 1))[n]; if (!f) continue;
    const tr = row(cells(f)); tr.className = 'typed'; if (body.rows[n]) body.rows[n].replaceWith(tr); else body.append(tr); n++;
    sum += minutes(f.flightTime); total.textContent = hours(sum); await wait(420);
  }
  if (mine === run) { bar.classList.remove('on'); say(result); fill.textContent = 'Fill it again'; }
}

let timer;
text.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { run++; bar.classList.remove('on'); if (!filled) { filled = true; book.classList.add('on'); } draw(read(), false); }, 180); });
fill.addEventListener('click', play);
pad();
