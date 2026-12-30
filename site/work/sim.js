// Two copies of the same webhook: one is frozen after it answers, the other is kept awake.
const box = document.querySelector('[data-sim]'), button = box.querySelector('button');
const wait = ms => new Promise(r => setTimeout(r, ms));
const lanes = [...box.querySelectorAll('.lane')].map(el => ({ chat: el.querySelector('.chat'), state: el.querySelector('.state'), kept: el.dataset.lane === 'after' }));
const say = (lane, text, kind = '') => lane.chat.append(Object.assign(document.createElement('p'), { textContent: text, className: kind }));
const set = (lane, kind, text) => { lane.state.className = `state ${kind}`; lane.state.querySelector('span').textContent = text; };

button.addEventListener('click', async () => {
  button.disabled = true;
  for (const lane of lanes) { lane.chat.replaceChildren(); set(lane, '', 'Function asleep'); }
  await wait(400);
  for (const text of ['hi', '2 BHK chahiye Noida mein', 'under 80 lakh']) {
    for (const lane of lanes) { say(lane, text); set(lane, 'run', 'Function running, message saved'); }
    await wait(450);
    set(lanes[0], 'ice', 'Function frozen, its timer too');
    set(lanes[1], 'run', 'Kept awake, waiting for more messages');
    await wait(650);
  }
  await wait(1700);
  say(lanes[1], 'Yes, 2 BHK in Noida under 80 lakh. Is it to live in, or to invest?', 'bot');
  set(lanes[1], 'run', 'Reply sent');
  await wait(900);
  say(lanes[0], 'No reply ever comes.', 'none');
  set(lanes[1], '', 'Function asleep');
  button.disabled = false; button.textContent = 'Send them again';
});
