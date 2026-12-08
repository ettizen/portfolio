/* This script picks the words and sets a few values the CSS reads:
   data-phase (time of day), --tuck (duvet height), --hr / --mn (clock hands).
   Everything you see is drawn by the CSS above. */
const root = document.documentElement;
const $ = id => document.getElementById(id);
const ROUNDS = 99;
const opened = Date.now();

/* ---------- words ---------- */

// one pair of lines for every hour of the day; {t} = the time, {tmrw} = tomorrow's weekday
const HOURS = [
  ["It's {t}. Technically it's already {tmrw}. You're arguing with tomorrow.", "Midnight came and went. It didn't even say goodbye. Neither should you."],
  ["It's {t}. Nothing productive has ever happened at 1 AM. Except this website.", "1 AM is when your brain suggests learning Portuguese. Don't."],
  ["It's {t}. Only raccoons and regrets are up right now.", "2 AM thoughts are free, but they come with very small print."],
  ["It's {t}. This is the official hour of the existential crisis. Reschedule it for daylight.", "3 AM: technically morning, emotionally a cave."],
  ["It's {t}. The birds are stretching. You are not a bird.", "At this point you're not staying up late, you're getting up early. Badly."],
  ["It's {t}. This hour belongs to bakers and fishermen. Are you holding bread?", "It's {t}. If you just woke up, go back. If you never slept, that's a yes."],
  ["It's {t}. The sun is clocking in. You can clock out.", "It's {t}. A nap right now is basically a time machine to lunch."],
  ["It's {t}. Alarms all over the world are going off. Yours doesn't have to.", "It's {t}. Breakfast can wait. Pillows can't."],
  ["It's {t}. Everyone's commuting. You could commute to dreamland. No traffic.", "It's {t}. A perfectly respectable time to be horizontal."],
  ["It's {t}. Medieval people had a 'second sleep'. Be medieval.", "It's {t}. Your bed is still warm. Probably. Go check."],
  ["It's {t}. Even brunch people are tired.", "It's {t}. A 10 AM nap: bold, misunderstood, correct."],
  ["It's {t}. Almost noon. The perfect time to rest your eyes 'for one second'.", "It's {t}. The morning is nearly over. Celebrate with a lie-down."],
  ["It's {t}. High noon. Draw... the curtains.", "It's {t}. Lunch, then a siesta. Half the world agrees with me."],
  ["It's {t}. The 1 PM slump is your body asking nicely.", "It's {t}. Post-lunch brain is just regular brain asking for a pillow."],
  ["It's {t}. 2 PM is the sleepiest hour of the afternoon. I read that somewhere. Probably while tired.", "It's {t}. A 20-minute nap now is a free personality upgrade."],
  ["It's {t}. Too late for coffee, perfect for a nap.", "It's {t}. The day is long. You're allowed a short intermission."],
  ["It's {t}. Tea time or nap time? Why not tea, then nap.", "It's {t}. A 4 PM nap is risky. You might wake up in a different decade. Worth it."],
  ["It's {t}. Golden hour is coming. Imagine sleeping in golden light.", "It's {t}. Done for the day? Then be done for the day."],
  ["It's {t}. Dinner first, sure. Dessert can be in a dream.", "It's {t}. The early bird gets the worm. The early sleeper gets the whole night."],
  ["It's {t}. If you went now, you'd get a truly heroic amount of sleep.", "It's {t}. Pajamas are just evening wear with ambition."],
  ["It's {t}. Toddlers are already asleep, and they're thriving.", "It's {t}. Prime time TV is overrated. Prime time pillow is not."],
  ["It's {t}. The night is young. You are not getting any younger.", "It's {t}. Go brush your teeth. I'll wait right here."],
  ["It's {t}. Your bed has been waiting all day. It's getting emotional.", "It's {t}. Close the tabs. Including this one. Especially this one."],
  ["It's {t}. Last call before midnight. Sleep is the after-party.", "It's {t}. Tomorrow-you is watching. Disappointed, but hopeful."]
];

const DAYS = {
  Monday: "It's Monday. Mondays are hard enough awake.",
  Tuesday: "It's Tuesday. Nobody has ever said 'I'm so glad I stayed up on a Tuesday.'",
  Wednesday: "It's Wednesday. Halfway through the week, all the way into bed.",
  Thursday: "It's Thursday. Friday-you would like a word. The word is 'sleep'.",
  Friday: "It's Friday. Going to bed early on a Friday is the most rebellious thing you can do.",
  Saturday: "It's Saturday. Sleeping in starts with sleeping.",
  Sunday: "It's Sunday, the day of rest. Take it literally."
};

const ANYTIME = [
  "Your phone will still be there tomorrow. It has no legs.",
  "Every great idea you're having right now is worse than it feels.",
  "The group chat will survive until morning.",
  "Tomorrow-you called. They're begging.",
  "Sleep is free. Name one other free thing this good.",
  "The episode ends on a cliffhanger. It always does. That's the trap.",
  "Your brain tidies itself while you sleep. It's a mess in there.",
  "You've yawned twice since you opened this. I can't see you, but I know.",
  "Dreams are free movies. Tonight's might have a dragon in it.",
  "The internet will still be weird tomorrow. Promise.",
  "Even the moon takes half the month off.",
  "The scroll has no bottom. You will never reach it. Stop digging.",
  "Koalas sleep 20 hours a day and nobody calls them lazy. Be a koala.",
  "Your blanket is warm right now. That's a limited-time offer.",
  "Nobody has ever won an argument with a duvet.",
  "You're not missing anything. Everyone else is asleep. That's why it's quiet.",
  "Somebody, somewhere, is already dreaming about cake. Go join them.",
  "Your bed is the only place where doing nothing counts as doing great.",
  "The fridge will still have snacks in the morning. Probably.",
  "Your plants went to sleep hours ago. Follow the plants.",
  "Rest is productive. Ask any phone that's been charged.",
  "Your to-do list is shortest while you're asleep. It's zero.",
  "Tired brains make typos. Go reread your last text. See?",
  "Fun fact: this button does nothing except make the blanket taller.",
  "Sleep: 10/10, eight billion five-star reviews.",
  "Your pillow was fluffed for this exact moment. Don't waste the fluff.",
  "You can't be tired tomorrow if you sleep today. That's just math.",
  "Your socks have been off for a while now. The body knows.",
  "If you fall asleep in the next five minutes, you win. Nobody else is playing, so it's easy.",
  "Your eyelids weigh about as much as a paperclip. Somehow they're winning.",
  "The sheep are lined up and ready. They've been waiting.",
  "A sleeping otter holds hands so it doesn't drift away. Hold your pillow.",
  "Bedtime stories only work in bed. That's the rule.",
  "Your future self has left a warm pillow for you. Don't make it go cold.",
  "Every 'but' you press is a lullaby you skipped.",
  "Nothing in your inbox is urgent enough to beat a pillow.",
  "Your dreams have a full schedule tonight. Don't be late.",
  "The duvet doesn't argue. It just waits. And climbs.",
  "Sleeping is the only hobby you're already an expert at.",
  "Somewhere, a cat is asleep in a sunbeam. Be the cat.",
  "The blue light from your screen is lying to you. It's not daytime.",
  "Your bed misses you in a very non-dramatic, slightly dramatic way.",
  "You don't have to solve your whole life tonight. Just this one tiny part: sleep.",
  "Shut eye now. Open eyes later. It's a great deal.",
  "Brains run on sleep. Right now yours is running on vibes.",
  "Even the alarm clock up there is yawning.",
  "Pillow forts are for later. Pillow sleep is for now.",
  "Close your eyes and count backwards from 99. Oh look, that's this game.",
  "You're one good night away from being a slightly better person."
];

// little bits of live math, all based on the current time
function liveLines(d, n) {
  const T = timeText(d);
  const alarm = new Date(d); alarm.setHours(7, 30, 0, 0);
  if (alarm <= d) alarm.setDate(alarm.getDate() + 1);
  const left = Math.round((alarm - d) / 60000);
  const cycles = Math.floor((left - 15) / 90);
  const toMidnight = 1440 - (d.getHours() * 60 + d.getMinutes());
  const dayGone = Math.round((d.getHours() * 60 + d.getMinutes()) / 14.4);
  const secs = Math.round((Date.now() - opened) / 1000);
  const out = [
    `Sleep right now and you'd get ${Math.floor(left / 60)} hours and ${left % 60} minutes before a 7:30 alarm. Every "but" shaves a few seconds off.`,
    `${dayGone}% of today is already used up. The rest is best spent unconscious.`,
    `You've been on this page for ${secs} seconds. That's ${secs} seconds of not sleeping.`
  ];
  if (cycles > 0) out.push(`It's ${T}. That's room for ${cycles} full 90-minute sleep cycles. Start one.`);
  if (toMidnight < 300) out.push(`Midnight is ${toMidnight} minutes away. Beat it to bed.`);
  if (n > 3) out.push(`That's ${n} excuses. Counting sheep instead would have gotten you to ${n * 9} sheep by now.`);
  return out;
}

// lines that only exist at certain minutes
function minuteLines(d) {
  const h = d.getHours(), m = d.getMinutes(), out = [];
  if (m === 0) out.push(`It's exactly ${h % 12 || 12} o'clock. The universe loves a round number. So does your pillow.`);
  if (m === 30) out.push("It's half past. Half of you is already asleep. Bring the other half.");
  if (m === 59) out.push("It's one minute to a brand-new hour. Spend it horizontally.");
  if (h % 12 === 11 && m === 11) out.push("It's 11:11. Make a wish. (It was sleep. I checked.)");
  if (h % 12 === 12 % 12 && m === 34) out.push("It's 12:34. Even the clock is counting: one, two, three, four... sheep.");
  return out;
}

const MILESTONES = {
  10: "Ten excuses already. That's a personal best. Still yes.",
  25: "That's 25. A quarter of the way to bed. The blanket is gaining on you.",
  42: "42 excuses. The answer to life, the universe and everything is still: bed.",
  50: "Halfway. The duvet has never felt more confident.",
  69: "Nice. Still yes.",
  75: "75 times. At this point you're just playing with the blanket.",
  90: "Nine more excuses and the duvet wins. It always wins.",
  98: "Last one. Choose your words carefully. (Kidding. It's yes.)"
};

const OPENING_ANSWERS = ["Yes.", "Still yes.", "Yes!", "Mhm. Yes.", "YES."];
const ANSWERS = ["Yes, love.", "Yep.", "Yup.", "Oui.", "Sí.", "Ja.", "Hai.", "Da.", "Sim.", "Evet.", "Ndiyo.",
  "Bed.", "Pillow.", "Shhh.", "Zzz.", "Duh.", "Obviously.", "Totally.", "Correct.", "Big yes.", "Yes yes.",
  "Yesss.", "Ya.", "Nope. Yes.", "100%.", "Mm-hmm.", "Lights out.", "Snooze.", "Nap.", "Blanket.", "Sleep.",
  "Y E S.", "Yeah.", "Again: yes.", "Yes, babe.", "Bedtime.", "Certainly.", "Go.", "Dream.", "Night."];

const OPENING_BUTS = ["But…", "But I'm not tired", "One more episode?"];
const BUTS = ["I'm answering one text", "It's not even that late", "Five more minutes", "I just got comfy",
  "My brain is doing a podcast", "I'm hydrating", "The playlist isn't over", "I'm about to be productive",
  "I'm reorganizing my apps", "I'm reading about octopuses", "This thread is important", "I'll sleep when I'm famous",
  "My cat isn't asleep yet", "One more level", "I'm researching sleep, actually", "I'm planning tomorrow",
  "Tomorrow is basically a weekend", "I'm a night person", "I had coffee at 6", "The moon is pretty",
  "My charger is far away", "I'm waiting for a reply", "I need a snack first", "I'm not sleepy, just horizontal",
  "Let me finish this chapter", "I'm thinking about life", "I'm almost done scrolling", "My bed is too far",
  "I just had a great idea", "Just one more video", "I'm bored, not tired", "I'm on a roll", "My pillow is cold",
  "What if I miss something?", "I'm debugging my life", "I have to text my mom back", "My feet aren't cold yet",
  "Wait, what does this button do?", "I'm stretching first", "I'm not done overthinking", "My horoscope said stay up"];

/* ---------- helpers ---------- */
const phaseFor = h => h >= 1 && h < 5 ? "late" : h >= 5 && h < 9 ? "dawn" : h >= 9 && h < 17 ? "day" : h >= 17 && h < 21 ? "dusk" : "night";
const timeText = d => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const weekday = d => d.toLocaleDateString("en-US", { weekday: "long" });

// draw from a shuffled deck so nothing repeats until everything has been used
function deck(items) {
  let pile = [];
  return () => {
    if (!pile.length) pile = items().slice().sort(() => Math.random() - .5);
    return pile.pop();
  };
}
const nextAnswer = deck(() => ANSWERS);
const nextBut = deck(() => BUTS);
const said = new Set();

function nextReason(n) {
  const d = new Date();
  if (MILESTONES[n]) return MILESTONES[n];
  const tmrw = weekday(new Date(d.getTime() + 864e5));
  const pool = [
    ...minuteLines(d), ...minuteLines(d),                  // rare ones get extra weight
    ...HOURS[d.getHours()], ...HOURS[d.getHours()],
    DAYS[weekday(d)], `Tomorrow is ${tmrw}. Show up to ${tmrw} with a full battery.`,
    ...liveLines(d, n),
    ...ANYTIME
  ].map(r => r.replaceAll("{t}", timeText(d)).replaceAll("{tmrw}", tmrw));
  let fresh = pool.filter(r => !said.has(r));
  if (!fresh.length) { said.clear(); fresh = pool; }
  const r = fresh[Math.floor(Math.random() * fresh.length)];
  said.add(r);
  return r;
}

// wrap each letter in a span so CSS can color, tilt and animate them one by one
function paperLetters(el, text) {
  el.textContent = "";
  el.setAttribute("aria-label", text);
  text.split(" ").forEach(word => {
    const w = document.createElement("span");
    w.className = "word"; w.setAttribute("aria-hidden", "true");
    for (const ch of word) { const l = document.createElement("span"); l.className = "l"; l.textContent = ch; w.append(l); }
    el.append(w, " ");
  });
  el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
}

/* ---------- state ---------- */
let n = 0;   // excuses used so far

function tick() {
  const d = new Date(), h = d.getHours(), m = d.getMinutes();
  root.dataset.phase = phaseFor(h);
  root.style.setProperty("--hr", ((h % 12) + m / 60) * 30 + "deg");
  root.style.setProperty("--mn", m * 6 + "deg");
  $("clock").setAttribute("aria-label", "Clock showing " + timeText(d));
}

function render() {
  root.style.setProperty("--tuck", Math.min(n, ROUNDS - 1));
  root.dataset.tucked = n >= 70 ? "deep" : "";
  const last = n === ROUNDS - 1;
  paperLetters($("answer"), last ? "Bed." : n < OPENING_ANSWERS.length ? OPENING_ANSWERS[n] : nextAnswer());
  $("butLabel").textContent = last ? "Okay. Fine." : n < OPENING_BUTS.length ? OPENING_BUTS[n] : nextBut();
  $("tally").textContent = n ? `Arguments lost: ${n} of ${ROUNDS}` : "";
  const bed = document.querySelector(".bed");
  bed.classList.remove("tug"); void bed.offsetWidth; bed.classList.add("tug");
}

$("but").addEventListener("click", () => {
  if (n === ROUNDS - 1) {                  // the 99th click: "Okay. Fine." → lights out
    root.classList.add("is-asleep");
    paperLetters($("gn"), "Goodnight.");
    $("wake").focus({ preventScroll: true });
    return;
  }
  n++;
  $("reason").textContent = nextReason(n);
  render();
});
$("wake").addEventListener("click", () => {
  root.classList.remove("is-asleep");
  n = 0; said.clear();
  $("reason").textContent = nextReason(0);
  render();
  $("but").focus({ preventScroll: true });
});

tick();
setInterval(tick, 20000);
$("reason").textContent = nextReason(0);
render();
paperLetters($("gn"), "Goodnight.");
