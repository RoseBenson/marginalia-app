// Marginalia: all the logic. No DOM and no storage in here, so every rule can be tested on its own.
// Dates are "YYYY-MM-DD" strings in the person's own calendar. Nothing here talks to a network.

export const GENRES = { fiction: "Fiction", classic: "Classic", mystery: "Mystery or thriller", fantasy: "Fantasy or sci-fi", romance: "Romance", memoir: "Memoir or biography", nonfiction: "Non-fiction", other: "Something else" };
export const GAPS = [2, 3, 4, 5, 6, 8];
export const LIMITS = { club: 60, member: 40, title: 120, author: 80, note: 400, place: 100, text: 500, members: 60, books: 500, meetings: 400, questions: 1000, maxPages: 5000 };

// ---- dates -----------------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, "0");
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const isIso = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
export const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const daysBetween = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
export const isTime = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
let counter = 0;
export const makeId = () => Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 6);

export const newData = () => ({ v: 1, club: null, members: [], books: [], meetings: [], vote: null, questions: [], progress: {}, meta: {} });
const clean = (s, max) => (typeof s === "string" ? s.trim().slice(0, max) : "");

// ---- the club and its members ------------------------------------------------------------------
export function validateClub(c) {
  const errors = {};
  const name = clean(c.name, LIMITS.club + 1);
  if (!name) errors.name = "Give your club a name.";
  else if (name.length > LIMITS.club) errors.name = `Keep the name to ${LIMITS.club} characters or fewer.`;
  const gap = Number(c.gap);
  if (!GAPS.includes(gap)) errors.gap = "Choose how often you meet.";
  const place = clean(c.place, LIMITS.place + 1);
  if (place.length > LIMITS.place) errors.place = `Keep the usual place to ${LIMITS.place} characters or fewer.`;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { name, gap, place } };
}
export function addMember(data, name) {
  const n = clean(name, LIMITS.member + 1);
  if (!n) return { ok: false, error: "Type a name." };
  if (n.length > LIMITS.member) return { ok: false, error: `Keep names to ${LIMITS.member} characters or fewer.` };
  if (data.members.some((m) => m.name.toLowerCase() === n.toLowerCase())) return { ok: false, error: `${n} is already in the club.` };
  if (data.members.length >= LIMITS.members) return { ok: false, error: "That is the most members this planner holds." };
  return { ok: true, value: { ...data, members: [...data.members, { id: makeId(), name: n }] } };
}
export function removeMember(data, id) {
  const ballots = data.vote ? Object.fromEntries(Object.entries(data.vote.ballots).filter(([k]) => k !== id)) : null;
  const progress = Object.fromEntries(Object.entries(data.progress).filter(([k]) => !k.startsWith(id + ":")));
  const meetings = data.meetings.map((m) => ({ ...m, host: m.host === id ? "" : m.host, snacks: m.snacks === id ? "" : m.snacks, ratings: Object.fromEntries(Object.entries(m.ratings ?? {}).filter(([k]) => k !== id)) }));
  const books = data.books.map((b) => (b.suggestedBy === id ? { ...b, suggestedBy: "" } : b));
  return { ...data, members: data.members.filter((m) => m.id !== id), vote: data.vote ? { ...data.vote, ballots } : null, progress, meetings, books };
}
export const nameOf = (data, id) => data.members.find((m) => m.id === id)?.name ?? "";

// ---- books -------------------------------------------------------------------------------------
export function validateBook(b, data, existingId) {
  const errors = {};
  const title = clean(b.title, LIMITS.title + 1), author = clean(b.author, LIMITS.author + 1), note = clean(b.note, LIMITS.note + 1);
  if (!title) errors.title = "Enter the book's title.";
  else if (title.length > LIMITS.title) errors.title = `Keep the title to ${LIMITS.title} characters or fewer.`;
  else if (data.books.some((x) => x.id !== existingId && x.title.toLowerCase() === title.toLowerCase() && x.author.toLowerCase() === author.toLowerCase())) errors.title = "That book is already on your list.";
  if (author.length > LIMITS.author) errors.author = `Keep the author to ${LIMITS.author} characters or fewer.`;
  let pages = null;
  if (String(b.pages ?? "").trim() !== "") {
    const n = Number(b.pages);
    if (!Number.isInteger(n) || n < 1 || n > LIMITS.maxPages) errors.pages = `Pages should be a whole number from 1 to ${LIMITS.maxPages}, or leave it blank.`;
    else pages = n;
  }
  const genre = b.genre in GENRES ? b.genre : "other";
  if (note.length > LIMITS.note) errors.note = `Keep the note to ${LIMITS.note} characters or fewer.`;
  const suggestedBy = data.members.some((m) => m.id === b.suggestedBy) ? b.suggestedBy : "";
  if (!existingId && data.books.length >= LIMITS.books) errors.title = "That is the most books this planner holds.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { title, author, pages, genre, note, suggestedBy } };
}
export const bookOf = (data, id) => data.books.find((b) => b.id === id);

// ---- voting: instant runoff ----------------------------------------------------------------------
// Everyone ranks the books they would be happy to read, best first. The book with the fewest first choices drops out and its
// votes move to each person's next choice, until one book has more than half. This avoids a split vote picking something few want.
export function runoff(candidates, ballots) {
  const ballotList = Object.values(ballots).map((b) => b.filter((id) => candidates.includes(id))).filter((b) => b.length > 0);
  if (!candidates.length || !ballotList.length) return { winner: null, rounds: [], ballots: 0, tiebreak: false };
  // Borda points are only used to break ties: last place on a ballot of n books scores 0, first scores n-1
  const borda = Object.fromEntries(candidates.map((c) => [c, 0]));
  for (const b of ballotList) b.forEach((id, i) => (borda[id] += candidates.length - 1 - i));
  const alive = new Set(candidates); const rounds = []; let tiebreak = false;
  for (;;) {
    const counts = Object.fromEntries([...alive].map((c) => [c, 0])); let active = 0;
    for (const b of ballotList) { const first = b.find((id) => alive.has(id)); if (first) { counts[first]++; active++; } }
    const top = Math.max(...Object.values(counts));
    const leaders = [...alive].filter((c) => counts[c] === top);
    if (top * 2 > active || alive.size === 1) { rounds.push({ counts, active, eliminated: [], winner: leaders[0] }); return { winner: leaders[0], rounds, ballots: ballotList.length, tiebreak }; }
    const low = Math.min(...Object.values(counts));
    let out = [...alive].filter((c) => counts[c] === low);
    if (out.length === alive.size) { // everyone is level: the book with the most Borda points wins, then the earlier-listed book
      const best = [...alive].sort((a, b) => borda[b] - borda[a] || candidates.indexOf(a) - candidates.indexOf(b))[0];
      rounds.push({ counts, active, eliminated: [], winner: best, tiebreak: true }); return { winner: best, rounds, ballots: ballotList.length, tiebreak: true };
    }
    if (out.length > 1) { tiebreak = true; const worst = [...out].sort((a, b) => borda[a] - borda[b] || candidates.indexOf(b) - candidates.indexOf(a))[0]; out = [worst]; }
    rounds.push({ counts, active, eliminated: out, winner: null });
    out.forEach((c) => alive.delete(c));
  }
}
export function startVote(data, candidateIds) {
  const ids = [...new Set(candidateIds)].filter((id) => bookOf(data, id)?.status === "nominated");
  if (ids.length < 2) return { ok: false, error: "Pick at least two books to vote between." };
  if (data.members.length < 2) return { ok: false, error: "Add at least two members first, so there is someone to vote." };
  return { ok: true, value: { ...data, vote: { candidates: ids, ballots: {}, closed: false, result: null } } };
}
export function setBallot(data, memberId, ranking) {
  if (!data.vote || data.vote.closed) return { ok: false, error: "There is no open vote." };
  if (!data.members.some((m) => m.id === memberId)) return { ok: false, error: "Choose who is voting." };
  const seen = new Set(); const clean2 = [];
  for (const id of ranking) if (data.vote.candidates.includes(id) && !seen.has(id)) { seen.add(id); clean2.push(id); }
  const ballots = { ...data.vote.ballots }; if (clean2.length) ballots[memberId] = clean2; else delete ballots[memberId];
  return { ok: true, value: { ...data, vote: { ...data.vote, ballots } } };
}
export function closeVote(data) {
  if (!data.vote || data.vote.closed) return { ok: false, error: "There is no open vote." };
  const r = runoff(data.vote.candidates, data.vote.ballots);
  if (!r.winner) return { ok: false, error: "Nobody has voted yet." };
  return { ok: true, value: { ...data, vote: { ...data.vote, closed: true, result: r } } };
}
export const clearVote = (data) => ({ ...data, vote: null });

// ---- meetings ------------------------------------------------------------------------------------
export function validateMeeting(m, data) {
  const errors = {};
  if (!isIso(m.date)) errors.date = "Choose the date of the meeting.";
  const book = bookOf(data, m.bookId);
  if (!book) errors.bookId = "Choose the book for this meeting.";
  if (m.time && !isTime(m.time)) errors.time = "Enter the time as hours and minutes, like 19:30.";
  const place = clean(m.place, LIMITS.place + 1); if (place.length > LIMITS.place) errors.place = `Keep the place to ${LIMITS.place} characters or fewer.`;
  const notes = clean(m.notes, LIMITS.note + 1); if (notes.length > LIMITS.note) errors.notes = `Keep the notes to ${LIMITS.note} characters or fewer.`;
  let upToPage = null;
  if (String(m.upToPage ?? "").trim() !== "") {
    const n = Number(m.upToPage);
    if (!Number.isInteger(n) || n < 1) errors.upToPage = "Enter a whole page number, or leave it blank to read the whole book.";
    else if (book?.pages && n > book.pages) errors.upToPage = `${book.title} has ${book.pages} pages.`;
    else upToPage = n;
  }
  const member = (id) => (data.members.some((x) => x.id === id) ? id : "");
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { bookId: m.bookId, date: m.date, time: m.time || "", place, host: member(m.host), snacks: member(m.snacks), upToPage, notes } };
}
export function saveMeeting(data, value, id) {
  const meetings = id ? data.meetings.map((m) => (m.id === id ? { ...m, ...value } : m)) : [...data.meetings, { id: makeId(), ratings: {}, ...value }];
  const books = data.books.map((b) => (b.id === value.bookId && b.status === "nominated" ? { ...b, status: "reading" } : b));
  return { ...data, meetings, books };
}
export function nextMeetingDate(data, from = today()) {
  const gap = data.club?.gap ?? 4;
  const last = data.meetings.map((m) => m.date).sort().pop();
  let d = last && last >= from ? addDays(last, gap * 7) : addDays(from, gap * 7);
  return d;
}
export const upcoming = (data, t = today()) => data.meetings.filter((m) => m.date >= t).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
export const past = (data, t = today()) => data.meetings.filter((m) => m.date < t).sort((a, b) => b.date.localeCompare(a.date));
// Who should host next: whoever has hosted least, and of those whoever hosted longest ago (or never)
export function suggestHost(data) {
  if (!data.members.length) return "";
  const stat = (id) => { const mine = data.meetings.filter((m) => m.host === id).map((m) => m.date).sort(); return { n: mine.length, last: mine.pop() ?? "" }; };
  return [...data.members].sort((a, b) => { const x = stat(a.id), y = stat(b.id); return x.n - y.n || x.last.localeCompare(y.last) || a.name.localeCompare(b.name); })[0].id;
}
// Checkpoints so nobody has to guess how far to read: one a week, evenly spread, ending on the meeting
export function readingPlan(pages, startIso, meetingIso, upTo) {
  const total = upTo ?? pages;
  if (!total || !isIso(startIso) || !isIso(meetingIso)) return null;
  const days = Math.max(1, daysBetween(startIso, meetingIso));
  const steps = Math.max(1, Math.ceil(days / 7));
  const checkpoints = [];
  for (let i = 1; i <= steps; i++) checkpoints.push({ date: i === steps ? meetingIso : addDays(startIso, i * 7), upTo: i === steps ? total : Math.round((total * i) / steps) });
  return { total, days, perDay: Math.ceil(total / days), checkpoints };
}
export function rate(data, meetingId, memberId, stars) {
  const n = Number(stars);
  if (!data.members.some((m) => m.id === memberId)) return { ok: false, error: "Choose who is rating." };
  const meetings = data.meetings.map((m) => { if (m.id !== meetingId) return m; const ratings = { ...(m.ratings ?? {}) }; if (!stars) delete ratings[memberId]; else if (Number.isInteger(n) && n >= 1 && n <= 5) ratings[memberId] = n; return { ...m, ratings }; });
  return { ok: true, value: { ...data, meetings } };
}
export function ratingOf(meeting) { const v = Object.values(meeting.ratings ?? {}); return v.length ? { avg: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10, n: v.length } : null; }

// ---- reading progress -----------------------------------------------------------------------------
export function setProgress(data, memberId, bookId, pages) {
  const book = bookOf(data, bookId);
  if (!book || !data.members.some((m) => m.id === memberId)) return { ok: false, error: "Choose who is reading." };
  const raw = String(pages).trim(); const n = Number(raw);
  const key = memberId + ":" + bookId; const progress = { ...data.progress };
  if (raw === "") { delete progress[key]; return { ok: true, value: { ...data, progress } }; }
  if (!Number.isInteger(n) || n < 0) return { ok: false, error: "Enter the page you have reached as a whole number." };
  if (book.pages && n > book.pages) return { ok: false, error: `${book.title} has ${book.pages} pages.` };
  progress[key] = n; return { ok: true, value: { ...data, progress } };
}
export function clubProgress(data, bookId) {
  const book = bookOf(data, bookId);
  return data.members.map((m) => { const pages = data.progress[m.id + ":" + bookId] ?? 0; return { id: m.id, name: m.name, pages, pct: book?.pages ? Math.min(100, Math.round((pages / book.pages) * 100)) : null }; });
}

// ---- the shelf --------------------------------------------------------------------------------------
export function finishBook(data, bookId) { return { ...data, books: data.books.map((b) => (b.id === bookId ? { ...b, status: "read" } : b)) }; }
export function reopenBook(data, bookId) { return { ...data, books: data.books.map((b) => (b.id === bookId && b.status === "read" ? { ...b, status: "reading" } : b)) }; }
export function bookRating(data, bookId) {
  const all = data.meetings.filter((m) => m.bookId === bookId).flatMap((m) => Object.values(m.ratings ?? {}));
  return all.length ? { avg: Math.round((all.reduce((a, b) => a + b, 0) / all.length) * 10) / 10, n: all.length } : null;
}
export function lastMeetingFor(data, bookId) { return data.meetings.filter((m) => m.bookId === bookId).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null; }
export function shelfStats(data) {
  const read = data.books.filter((b) => b.status === "read");
  const rated = read.map((b) => ({ b, r: bookRating(data, b.id) })).filter((x) => x.r);
  const top = [...rated].sort((a, b) => b.r.avg - a.r.avg || b.r.n - a.r.n)[0] ?? null;
  const longest = [...read].filter((b) => b.pages).sort((a, b) => b.pages - a.pages)[0] ?? null;
  const all = rated.flatMap((x) => data.meetings.filter((m) => m.bookId === x.b.id).flatMap((m) => Object.values(m.ratings ?? {})));
  return { count: read.length, pages: read.reduce((s, b) => s + (b.pages ?? 0), 0), avg: all.length ? Math.round((all.reduce((a, b) => a + b, 0) / all.length) * 10) / 10 : null, top: top && { book: top.b, ...top.r }, longest };
}

// ---- discussion questions ---------------------------------------------------------------------------
const GENERAL = ["What was your first reaction when you finished it? Has that changed since?", "Which scene or passage has stayed with you, and why?", "Did the book make you feel differently about anything?", "Who would you recommend it to, and who would you warn off?", "If you could ask the author one question, what would it be?"];
const BY_GENRE = {
  fiction: ["Which character did you understand best, and which one frustrated you?", "Did the ending feel earned? What would you have changed?"],
  classic: ["What feels dated, and what feels fresh? Why do you think it has lasted?", "How does the time it was written shape the story?"],
  mystery: ["When did you first suspect the answer? What gave it away, or kept it hidden?", "Was the solution fair to the reader?"],
  fantasy: ["Which rule of this world was most believable, and which strained belief?", "What does the invented world say about our own?"],
  romance: ["What made the central relationship work, or not?", "How did the obstacles feel: real, or contrived?"],
  memoir: ["How honest did the author seem to be? What might they have left out?", "What would you have wanted to hear more about?"],
  nonfiction: ["What was the central argument, and did it convince you?", "Which claim would you most like to check for yourself?"],
};
export const starterQuestions = (genre) => [...(BY_GENRE[genre] ?? []), ...GENERAL];
export function addQuestion(data, bookId, text) {
  const t = clean(text, LIMITS.text + 1);
  if (!bookOf(data, bookId)) return { ok: false, error: "Choose a book." };
  if (!t) return { ok: false, error: "Type a question." };
  if (t.length > LIMITS.text) return { ok: false, error: `Keep questions to ${LIMITS.text} characters or fewer.` };
  if (data.questions.some((q) => q.bookId === bookId && q.text.toLowerCase() === t.toLowerCase())) return { ok: false, error: "That question is already on the list." };
  if (data.questions.length >= LIMITS.questions) return { ok: false, error: "That is the most questions this planner holds." };
  return { ok: true, value: { ...data, questions: [...data.questions, { id: makeId(), bookId, text: t }] } };
}
export const removeQuestion = (data, id) => ({ ...data, questions: data.questions.filter((q) => q.id !== id) });

// ---- sharing: invitations and calendar files ----------------------------------------------------------
export function inviteText(data, meeting) {
  const book = bookOf(data, meeting.bookId); const host = nameOf(data, meeting.host);
  const when = new Date(meeting.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const plan = book?.pages ? readingPlan(book.pages, today() > meeting.date ? meeting.date : today(), meeting.date, meeting.upToPage) : null;
  return [`${data.club?.name ?? "Book club"}: ${when}${meeting.time ? " at " + meeting.time : ""}`,
    book ? `We are reading ${book.title}${book.author ? " by " + book.author : ""}${meeting.upToPage ? `, up to page ${meeting.upToPage}` : ""}.` : "",
    meeting.place ? `Where: ${meeting.place}` : "", host ? `Hosting: ${host}` : "", nameOf(data, meeting.snacks) ? `Snacks: ${nameOf(data, meeting.snacks)}` : "",
    plan ? `That is about ${plan.perDay} pages a day from today.` : "", meeting.notes ? meeting.notes : ""].filter(Boolean).join("\n");
}
const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (line) => { const out = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); } out.push(s); return out.join("\r\n"); };
export function icsFor(data, meetings) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Marginalia//Book club//EN", "CALSCALE:GREGORIAN"];
  for (const m of meetings) {
    const book = bookOf(data, m.bookId); const d = m.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${m.id}@marginalia`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`);
    if (m.time) { const [h, mi] = m.time.split(":").map(Number); const end = `${pad((h + 2) % 24)}${pad(mi)}00`; lines.push(`DTSTART:${d}T${m.time.replace(":", "")}00`, `DTEND:${h + 2 >= 24 ? addDays(m.date, 1).replace(/-/g, "") : d}T${end}`); }
    else lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(m.date, 1).replace(/-/g, "")}`);
    lines.push(`SUMMARY:${esc(`${data.club?.name ?? "Book club"}: ${book?.title ?? "meeting"}`)}`);
    if (m.place) lines.push(`LOCATION:${esc(m.place)}`);
    lines.push(`DESCRIPTION:${esc(inviteText(data, m))}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// ---- backup and restore -----------------------------------------------------------------------------------
export const exportJson = (data) => JSON.stringify({ app: "marginalia", exportedAt: new Date().toISOString(), data });
const isObj = (o) => o && typeof o === "object" && !Array.isArray(o);
export function parseImport(text) {
  let raw; try { raw = JSON.parse(text); } catch { return { ok: false, error: "That file is not a Marginalia backup." }; }
  const d = raw?.app === "marginalia" ? raw.data : null;
  if (!isObj(d) || d.v !== 1 || !Array.isArray(d.members) || !Array.isArray(d.books) || !Array.isArray(d.meetings)) return { ok: false, error: "That file is not a Marginalia backup." };
  const s = (v, max) => clean(typeof v === "string" ? v : "", max);
  const members = d.members.filter((m) => isObj(m) && typeof m.id === "string" && s(m.name, 40)).slice(0, LIMITS.members).map((m) => ({ id: m.id.slice(0, 40), name: s(m.name, LIMITS.member) }));
  const mids = new Set(members.map((m) => m.id));
  const books = d.books.filter((b) => isObj(b) && typeof b.id === "string" && s(b.title, 1)).slice(0, LIMITS.books).map((b) => ({ id: b.id.slice(0, 40), title: s(b.title, LIMITS.title), author: s(b.author, LIMITS.author), pages: Number.isInteger(b.pages) && b.pages >= 1 && b.pages <= LIMITS.maxPages ? b.pages : null, genre: b.genre in GENRES ? b.genre : "other", note: s(b.note, LIMITS.note), suggestedBy: mids.has(b.suggestedBy) ? b.suggestedBy : "", status: ["nominated", "reading", "read"].includes(b.status) ? b.status : "nominated" }));
  const bids = new Set(books.map((b) => b.id));
  const meetings = d.meetings.filter((m) => isObj(m) && typeof m.id === "string" && isIso(m.date) && bids.has(m.bookId)).slice(0, LIMITS.meetings).map((m) => ({ id: m.id.slice(0, 40), bookId: m.bookId, date: m.date, time: isTime(m.time) ? m.time : "", place: s(m.place, LIMITS.place), host: mids.has(m.host) ? m.host : "", snacks: mids.has(m.snacks) ? m.snacks : "", upToPage: Number.isInteger(m.upToPage) && m.upToPage > 0 ? m.upToPage : null, notes: s(m.notes, LIMITS.note),
    ratings: isObj(m.ratings) ? Object.fromEntries(Object.entries(m.ratings).filter(([k, v]) => mids.has(k) && Number.isInteger(v) && v >= 1 && v <= 5)) : {} }));
  const questions = (Array.isArray(d.questions) ? d.questions : []).filter((q) => isObj(q) && typeof q.id === "string" && bids.has(q.bookId) && s(q.text, 1)).slice(0, LIMITS.questions).map((q) => ({ id: q.id.slice(0, 40), bookId: q.bookId, text: s(q.text, LIMITS.text) }));
  const progress = isObj(d.progress) ? Object.fromEntries(Object.entries(d.progress).filter(([k, v]) => { const [m, b] = k.split(":"); return mids.has(m) && bids.has(b) && Number.isInteger(v) && v >= 0; })) : {};
  let club = null;
  if (isObj(d.club)) { const r = validateClub(d.club); if (r.ok) club = r.value; }
  let vote = null;
  if (isObj(d.vote) && Array.isArray(d.vote.candidates)) {
    const cands = d.vote.candidates.filter((id) => bids.has(id));
    const ballots = isObj(d.vote.ballots) ? Object.fromEntries(Object.entries(d.vote.ballots).filter(([k, v]) => mids.has(k) && Array.isArray(v)).map(([k, v]) => [k, v.filter((id) => cands.includes(id))]).filter(([, v]) => v.length)) : {};
    vote = { candidates: cands, ballots, closed: !!d.vote.closed, result: d.vote.closed ? runoff(cands, ballots) : null };
    if (cands.length < 2) vote = null;
  }
  return { ok: true, data: { v: 1, club, members, books, meetings, vote, questions, progress, meta: { example: !!d.meta?.example, guideSeen: !!d.meta?.guideSeen } } };
}
// Merging a backup adds what is missing and never deletes or overwrites what is already here
export function mergeData(base, incoming) {
  const addNew = (a, b) => { const ids = new Set(a.map((x) => x.id)); return [...a, ...b.filter((x) => !ids.has(x.id))]; };
  const members = addNew(base.members, incoming.members), books = addNew(base.books, incoming.books), meetings = addNew(base.meetings, incoming.meetings), questions = addNew(base.questions, incoming.questions);
  const added = (members.length - base.members.length) + (books.length - base.books.length) + (meetings.length - base.meetings.length) + (questions.length - base.questions.length);
  return { data: { ...base, club: base.club ?? incoming.club, members, books, meetings, questions, progress: { ...incoming.progress, ...base.progress }, vote: base.vote ?? incoming.vote, meta: { ...incoming.meta, ...base.meta } }, added };
}

export function removeBook(data, id) {
  let vote = data.vote ? { ...data.vote, candidates: data.vote.candidates.filter((c) => c !== id) } : null;
  if (vote) vote.ballots = Object.fromEntries(Object.entries(vote.ballots).map(([k, v]) => [k, v.filter((c) => c !== id)]).filter(([, v]) => v.length));
  if (vote && vote.candidates.length < 2) vote = null;
  else if (vote?.closed) vote.result = runoff(vote.candidates, vote.ballots);
  return { ...data, books: data.books.filter((b) => b.id !== id), meetings: data.meetings.filter((m) => m.bookId !== id), questions: data.questions.filter((q) => q.bookId !== id),
    progress: Object.fromEntries(Object.entries(data.progress).filter(([k]) => !k.endsWith(":" + id))), vote };
}
