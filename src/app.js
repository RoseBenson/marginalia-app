import * as C from "./core.js";
import { load, save, persistent } from "./store.js";
import { exampleData } from "./demo.js";
import { burst, countUp, initLeaves, leavesOn, setLeaves } from "./motion.js";
import { h, icon, put, plural, fmtDate, download, slug, val, field, errorSummary, spine } from "./ui.js";

const main = document.getElementById("main");
const live = document.getElementById("live");
let data = load();
let flash = "";
let celebrate = false;

const say = (msg) => { live.textContent = ""; setTimeout(() => (live.textContent = msg), 30); };
const commit = () => save(data);
const heading = (t) => h("h1", { tabindex: "-1" }, t);
const notice = (kind, ...kids) => h("div", { class: "notice " + kind, role: kind === "bad" ? "alert" : false }, ...kids);
const eyebrow = (t) => h("p", { class: "eyebrow" }, t);
const flashNotice = () => { if (!flash) return document.createDocumentFragment(); const n = notice("", h("p", {}, flash)); say(flash); flash = ""; return n; };
const go = (hash, msg) => { if (msg) flash = msg; if (location.hash === hash) route(true); else location.hash = hash; };
// re-draw the current page without jumping to the top, then put focus where the person was working
function refresh(focusSel) { const y = window.scrollY; route(false); window.scrollTo(0, y); if (focusSel) main.querySelector(focusSel)?.focus(); }
const when = (iso) => { const n = C.daysBetween(C.today(), iso); return n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days ago`; };
const byline = (b) => (b.author ? `by ${b.author}` : "");
const stars = (r) => (r ? `${r.avg} out of 5 (${plural(r.n, "rating")})` : "Not rated yet");

// ---- navigation -------------------------------------------------------------------------------
const NAV = [["#/", "Home"], ["#/books", "Books"], ["#/vote", "Vote"], ["#/meetings", "Meetings"], ["#/shelf", "Shelf"], ["#/club", "Club"]];
function paintTools(current) {
  const t = document.getElementById("tools"); const on = leavesOn();
  put(t, h("button", { class: "motiontoggle", type: "button", "aria-label": "Falling leaves", "aria-pressed": on ? "true" : "false", onclick: () => { setLeaves(!leavesOn()); paintTools(current); say(leavesOn() ? "Falling leaves on." : "Falling leaves off."); t.querySelector(".motiontoggle")?.focus(); } }, icon("leaf"), h("span", {}, "Leaves")),
    h("a", { class: "helpbtn", href: "#/about", "aria-current": current === "about" ? "page" : false }, "About"));
}
function paintNav(current) {
  paintTools(current);
  document.getElementById("clubname").textContent = data.club?.name ?? "";
  const open = data.vote && !data.vote.closed ? 1 : 0;
  document.getElementById("nav").replaceChildren(...NAV.map(([href, label]) => h("li", {}, h("a", { href, "aria-current": href === current ? "page" : false }, icon(href), h("span", {}, label),
    href === "#/vote" && open ? h("span", { class: "dotp" }, h("span", { class: "sr" }, " (a vote is open)")) : null))));
}

// ---- set-up ------------------------------------------------------------------------------------
function clubFields(c, errors) {
  return [field({ id: "name", label: "Club name", value: c.name, required: true, autocomplete: "organization" }, errors),
    field({ id: "gap", label: "How often do you meet?", type: "select", value: String(c.gap), options: C.GAPS.map((g) => [String(g), g === 2 ? "Every 2 weeks" : `Every ${g} weeks`]), hint: "Used to suggest the date of the next meeting. You can always pick any date." }, errors),
    field({ id: "place", label: "Usual place (optional)", value: c.place, hint: "A pub, a living room, a video call link. Shown on invitations." }, errors)];
}
const readClub = (root) => ({ name: val(root, "name"), gap: val(root, "gap"), place: val(root, "place") });

function welcomeView() {
  let errors = {}, draft = { name: "", gap: "4", place: "" };
  const wrap = h("div");
  function paint(focus) {
    const form = h("form", { class: "setup", novalidate: true, onsubmit: (e) => {
      e.preventDefault(); draft = readClub(form); const r = C.validateClub(draft);
      if (!r.ok) { errors = r.errors; paint("#err-summary"); say("The form needs a change."); return; }
      data = { ...data, club: r.value }; commit(); go("#/club", "Your club is set up. Add the members first, then nominate some books.");
    } }, ...clubFields(draft, errors), h("div", { class: "row" }, h("button", { class: "btn", type: "submit" }, "Start my club")));
    put(wrap, bookStack(), eyebrow("Welcome"), heading("Your book club, organised."),
      h("p", { class: "lede" }, "Marginalia helps a book club choose the next book fairly, plan meetings and reading checkpoints, share the hosting, and keep a shelf of everything you have read together."),
      h("p", {}, h("a", { href: "#/about" }, "What is Marginalia?"), " · ", h("a", { href: "#/guide" }, "How it works, in two minutes")), errorSummary(errors, wrap), form,
      h("div", { class: "card" }, h("h2", { class: "sm" }, "Just looking?"), h("p", { class: "hint" }, "Load an invented club with six members and a year of history to see how it looks in use."),
        h("button", { class: "btn ghost", type: "button", onclick: () => { data = exampleData(C.today()); commit(); go("#/", "Example club loaded. Everything here is invented."); } }, "Load the example club")),
      h("div", { class: "card" }, h("h2", { class: "sm" }, "Already use Marginalia?"), h("p", { class: "hint" }, "Restore a backup file to carry on, for example on a new device."),
        h("div", { class: "field" }, h("label", { for: "wfile" }, "Backup file"), h("input", { id: "wfile", type: "file", accept: "application/json,.json", onchange: async (e) => {
          const f = e.target.files[0]; if (!f) return; const r = f.size > 20e6 ? { ok: false, error: "That file is too large to be a Marginalia backup." } : C.parseImport(await f.text());
          if (!r.ok) { errors = { wfile: r.error }; return paint("#err-summary"); }
          data = C.mergeData(data, r.data).data; commit(); go("#/", "Backup restored."); } }))));
    if (focus) wrap.querySelector(focus)?.focus();
  }
  paint();
  return { title: "Welcome", node: wrap };
}

// ---- home --------------------------------------------------------------------------------------
function progressBars(bookId) {
  const rows = C.clubProgress(data, bookId);
  return h("ul", { class: "bars" }, rows.map((r) => h("li", {}, h("span", { class: "bn" }, r.name), h("span", { class: "meter", role: "img", "aria-label": r.pct == null ? `${r.name}: page ${r.pages}` : `${r.name}: ${r.pct} percent` }, h("i", { style: `width:${r.pct ?? 0}%` })), h("span", { class: "pc" }, r.pct == null ? `p. ${r.pages}` : r.pct + "%"))));
}
function progressForm(bookId, onSaved) {
  const book = C.bookOf(data, bookId); let err = "";
  const box = h("form", { class: "pform", novalidate: true });
  function paint(focus) {
    const sel = box.querySelector("select")?.value ?? data.members[0]?.id;
    put(box, h("div", { class: "field" }, h("label", { for: "pm-" + bookId }, "Who is reading?"), h("select", { id: "pm-" + bookId, value: sel }, data.members.map((m) => h("option", { value: m.id }, m.name)))),
      h("div", { class: "field" }, h("label", { for: "pp-" + bookId }, "Page reached"), h("input", { id: "pp-" + bookId, type: "text", inputmode: "numeric", autocomplete: "off", "aria-invalid": err ? "true" : false, "aria-describedby": err ? "pp-err-" + bookId : false }), err && h("p", { class: "err", id: "pp-err-" + bookId }, err)),
      h("button", { class: "btn small", type: "submit" }, "Save progress"));
    const s = box.querySelector("select"); s.value = sel;
    if (focus) box.querySelector(focus)?.focus();
  }
  box.addEventListener("submit", (e) => {
    e.preventDefault(); const r = C.setProgress(data, val(box, "pm-" + bookId), bookId, val(box, "pp-" + bookId));
    if (!r.ok) { err = r.error; return paint("#pp-" + CSS.escape(bookId)); }
    data = r.value; commit(); say("Progress saved."); onSaved();
  });
  paint();
  return data.members.length ? box : null;
}
function homeView() {
  const t = C.today(); const root = h("div");
  root.append(eyebrow(fmtDate(t, true)), heading(data.club.name));
  if (!persistent) root.append(notice("warn", h("p", {}, h("strong", {}, "This browser is blocking storage. "), "Your changes will be lost when you close the tab. Download a backup from ", h("a", { href: "#/club" }, "Club"), " after each session.")));
  root.append(flashNotice());
  if (data.meta.example) root.append(h("div", { class: "callout" }, h("p", {}, "You are looking at an invented example club, so you can see how Marginalia works."), h("button", { class: "btn small", type: "button", onclick: () => { data = C.newData(); commit(); go("#/", "Example removed. Set up your own club."); } }, "Remove the example and start my own")));
  else if (!data.meta.guideSeen) root.append(h("div", { class: "callout" }, h("p", {}, "New here? A two-minute guide shows how it all fits together."), h("div", { class: "row" }, h("a", { class: "btn small", href: "#/guide" }, "Open the guide"), h("button", { class: "btn ghost small", type: "button", onclick: () => { data.meta.guideSeen = true; commit(); refresh(); } }, "Dismiss"))));

  const next = C.upcoming(data, t)[0];
  if (next) {
    const book = C.bookOf(data, next.bookId); const plan = book?.pages ? C.readingPlan(book.pages, t, next.date, next.upToPage) : null;
    const cp = plan?.checkpoints[0];
    const d = new Date(next.date + "T00:00:00");
    root.append(h("section", { class: "next", "aria-labelledby": "h-next" },
      h("div", { class: "when" }, h("span", { class: "dn" }, String(d.getDate())), h("span", { class: "mn" }, d.toLocaleDateString("en-GB", { month: "short" })), h("span", { class: "wd" }, d.toLocaleDateString("en-GB", { weekday: "long" }))),
      h("div", { class: "nb" }, eyebrow("Next meeting · " + when(next.date)), h("h2", { id: "h-next" }, book?.title ?? "Meeting"), book && h("p", { class: "by" }, byline(book)),
        h("ul", { class: "facts" }, next.time && h("li", {}, "At " + next.time), next.place && h("li", {}, next.place), next.host && h("li", {}, "Hosting: " + C.nameOf(data, next.host)), next.snacks && h("li", {}, "Snacks: " + C.nameOf(data, next.snacks))),
        plan && h("p", { class: "plan" }, next.upToPage ? `Read up to page ${next.upToPage}. ` : "", cp && plan.checkpoints.length > 1 ? `By ${fmtDate(cp.date)}, reach page ${cp.upTo}. ` : "", `That is about ${plan.perDay} pages a day.`),
        h("div", { class: "row" }, h("a", { class: "btn", href: "#/meetings/" + next.id }, "Meeting details and invite"), book && h("a", { class: "btn ghost", href: "#/books/" + book.id }, "The book")))));
  } else root.append(h("section", { class: "next empty", "aria-labelledby": "h-next" }, h("div", { class: "nb" }, bookStack(), eyebrow("Next meeting"), h("h2", { id: "h-next" }, "Nothing planned yet"),
    h("p", { class: "lede" }, "Pick a book, then set a date. Marginalia will suggest one based on how often you meet."), h("div", { class: "row" }, h("a", { class: "btn", href: "#/meetings/new" }, "Plan a meeting"), h("a", { class: "btn ghost", href: "#/vote" }, "Choose the book by vote")))));

  const reading = (next && C.bookOf(data, next.bookId)) ?? data.books.find((b) => b.status === "reading");
  const cols = h("div", { class: "cols" });
  if (reading) cols.append(h("section", { class: "card", "aria-labelledby": "h-prog" }, h("h2", { class: "sm", id: "h-prog" }, `Reading now: ${reading.title}`), data.members.length ? progressBars(reading.id) : h("p", { class: "hint" }, "Add members to track progress."), progressForm(reading.id, () => refresh("#pp-" + CSS.escape(reading.id)))));
  const nominated = data.books.filter((b) => b.status === "nominated");
  cols.append(h("section", { class: "card", "aria-labelledby": "h-vote" }, h("h2", { class: "sm", id: "h-vote" }, "Choosing the next book"),
    data.vote && !data.vote.closed ? [h("p", {}, `A vote is open between ${data.vote.candidates.length} books. ${Object.keys(data.vote.ballots).length} of ${data.members.length} members have voted.`), h("a", { class: "btn small", href: "#/vote" }, "Go to the vote")]
    : data.vote?.closed ? [h("p", {}, "The vote chose ", h("strong", {}, C.bookOf(data, data.vote.result.winner)?.title ?? "a book"), "."), h("a", { class: "btn small", href: "#/vote" }, "See the result")]
    : [h("p", {}, nominated.length >= 2 ? `${plural(nominated.length, "book")} nominated. Ready to choose?` : "Nominate at least two books to hold a vote."), h("a", { class: "btn small", href: nominated.length >= 2 ? "#/vote" : "#/books/new" }, nominated.length >= 2 ? "Start a vote" : "Nominate a book")]));
  root.append(cols);
  { const qs = C.starterQuestions(reading?.genre); let qi = Math.floor(Math.random() * qs.length);
    const q = h("p", { class: "spark-q", "aria-live": "polite" }, qs[qi]);
    root.append(h("section", { class: "spark", "aria-labelledby": "h-spark" }, h("h2", { class: "sm", id: "h-spark" }, "A thought for the table"), q,
      h("button", { class: "btn small", type: "button", onclick: () => { qi = (qi + 1) % qs.length; q.classList.remove("swap"); void q.offsetWidth; q.textContent = qs[qi]; q.classList.add("swap"); } }, "Another question"))); }
  const read = data.books.filter((b) => b.status === "read");
  if (read.length) root.append(h("section", { "aria-labelledby": "h-shelf" }, h("div", { class: "top2" }, h("h2", { id: "h-shelf" }, "On your shelf"), h("a", { href: "#/shelf" }, `All ${plural(read.length, "book")}`)), h("div", { class: "shelf small", role: "list" }, read.slice(-12).map((b, i) => h("div", { role: "listitem" }, spine(b, i, { href: "#/books/" + b.id, color: data.books.indexOf(b) }))))));
  return { title: "Home", node: root };
}

// ---- books -------------------------------------------------------------------------------------
function bookItem(b, opts = {}) {
  const r = C.bookRating(data, b.id);
  return h("li", { class: "card item" }, opts.check && h("label", { class: "pick" }, h("input", { type: "checkbox", name: "cand", value: b.id }), h("span", { class: "sr" }, `Include ${b.title} in the vote`)),
    h("div", { class: "ib" }, h("h3", {}, h("a", { href: "#/books/" + b.id }, b.title)), h("p", { class: "by" }, [byline(b), b.pages ? `${b.pages} pages` : "", C.GENRES[b.genre]].filter(Boolean).join(" · ")),
      b.suggestedBy && h("p", { class: "hint" }, `Suggested by ${C.nameOf(data, b.suggestedBy)}`), b.status === "read" && r && h("p", { class: "hint" }, stars(r))));
}
function booksView() {
  const root = h("div", {}, h("div", { class: "top2" }, h("div", {}, eyebrow("Your list"), heading("Books"), h("p", { class: "lede" }, "Nominate books for the club to consider. When you have a few, hold a vote.")), h("a", { class: "btn", href: "#/books/new" }, icon("plus"), "Nominate a book")), flashNotice());
  const by = (s) => data.books.filter((b) => b.status === s);
  const reading = by("reading"), nom = by("nominated"), read = by("read");
  if (!data.books.length) root.append(h("div", { class: "card empty" }, h("h2", {}, "No books yet"), h("p", { class: "lede" }, "Add the books people would like to read. A title is enough; author and pages help with planning.")));
  if (reading.length) root.append(h("section", { "aria-labelledby": "h-r" }, h("h2", { id: "h-r" }, "Reading now"), h("ul", { class: "list" }, reading.map((b) => bookItem(b)))));
  if (nom.length) {
    const form = h("form", { onsubmit: (e) => { e.preventDefault(); const ids = [...form.querySelectorAll("input[name=cand]:checked")].map((x) => x.value); const r = C.startVote(data, ids); if (!r.ok) { err.textContent = r.error; err.hidden = false; return; } data = r.value; commit(); go("#/vote", "Vote started. Collect each member's ranking below."); } });
    const err = h("p", { class: "err", role: "alert", hidden: true });
    form.append(h("ul", { class: "list" }, nom.map((b) => bookItem(b, { check: nom.length > 1 && !data.vote }))), nom.length > 1 && !data.vote ? h("div", { class: "row" }, err, h("button", { class: "btn ghost", type: "submit" }, "Start a vote with the ticked books")) : null);
    root.append(h("section", { "aria-labelledby": "h-n" }, h("h2", { id: "h-n" }, "Nominated"), nom.length > 1 && !data.vote ? h("p", { class: "hint" }, "Tick two or more to hold a vote between them.") : null, form));
  }
  if (read.length) root.append(h("section", { "aria-labelledby": "h-d" }, h("h2", { id: "h-d" }, "Read together"), h("ul", { class: "list" }, read.map((b) => bookItem(b)))));
  return { title: "Books", node: root };
}
function bookForm(existing) {
  let errors = {}, d = existing ? { ...existing, pages: existing.pages ?? "" } : { title: "", author: "", pages: "", genre: "fiction", note: "", suggestedBy: "" };
  const wrap = h("div");
  function paint(focus) {
    const form = h("form", { class: "setup", novalidate: true, onsubmit: (e) => {
      e.preventDefault(); d = Object.fromEntries(["title", "author", "pages", "genre", "note", "suggestedBy"].map((k) => [k, val(form, k)]));
      const r = C.validateBook(d, data, existing?.id);
      if (!r.ok) { errors = r.errors; paint("#err-summary"); say("The form needs a few changes."); return; }
      if (existing) data = { ...data, books: data.books.map((b) => (b.id === existing.id ? { ...b, ...r.value } : b)) };
      else { const id = C.makeId(); data = { ...data, books: [...data.books, { id, ...r.value, status: "nominated" }] }; existing = { id }; }
      commit(); go("#/books/" + existing.id, d.title ? `${r.value.title} saved.` : "Saved.");
    } },
      field({ id: "title", label: "Title", value: d.title, required: true }, errors), field({ id: "author", label: "Author (optional)", value: d.author, autocomplete: "off" }, errors),
      h("div", { class: "inl" }, field({ id: "pages", label: "Pages (optional)", value: String(d.pages), inputmode: "numeric", hint: "Lets Marginalia work out how much to read each week." }, errors), field({ id: "genre", label: "Kind of book", type: "select", value: d.genre, options: Object.entries(C.GENRES) }, errors)),
      data.members.length ? field({ id: "suggestedBy", label: "Suggested by (optional)", type: "select", value: d.suggestedBy, options: [["", "Nobody in particular"], ...data.members.map((m) => [m.id, m.name])] }, errors) : null,
      field({ id: "note", label: "Why this one? (optional)", type: "textarea", rows: 3, value: d.note, hint: "A line or two to help people decide." }, errors),
      h("div", { class: "row" }, h("button", { class: "btn", type: "submit" }, existing ? "Save changes" : "Add to the list"), h("a", { class: "btn ghost", href: existing ? "#/books/" + existing.id : "#/books" }, "Cancel")));
    put(wrap, h("p", {}, h("a", { href: "#/books" }, "← Books")), heading(existing?.title ? "Edit book" : "Nominate a book"), errorSummary(errors, wrap), form);
    if (focus) wrap.querySelector(focus)?.focus();
  }
  paint();
  return { title: existing?.title ? "Edit book" : "Nominate a book", node: wrap };
}
function bookDetail(b) {
  const root = h("div"); let confirming = false; const t = C.today();
  const r = C.bookRating(data, b.id); const ms = data.meetings.filter((m) => m.bookId === b.id).sort((x, y) => y.date.localeCompare(x.date));
  const mine = data.questions.filter((q) => q.bookId === b.id);
  const delBox = h("div");
  const paintDel = () => put(delBox, confirming ? notice("bad", h("p", {}, h("strong", {}, `Delete ${b.title}? `), "This also removes its meetings, ratings, progress and questions. It cannot be undone."), h("div", { class: "row" }, h("button", { class: "btn danger", type: "button", onclick: () => { data = C.removeBook(data, b.id); commit(); go("#/books", "Book deleted."); } }, "Yes, delete it"), h("button", { class: "btn ghost", id: "keep", type: "button", onclick: () => { confirming = false; paintDel(); } }, "Keep it")))
    : h("button", { class: "btn ghost danger", type: "button", onclick: () => { confirming = true; paintDel(); delBox.querySelector("#keep")?.focus(); } }, "Delete this book"));
  paintDel();
  const qErr = h("p", { class: "err", role: "alert", hidden: true });
  const qForm = h("form", { class: "qform", novalidate: true, onsubmit: (e) => { e.preventDefault(); const rr = C.addQuestion(data, b.id, val(qForm, "qtext")); if (!rr.ok) { qErr.textContent = rr.error; qErr.hidden = false; qForm.querySelector("#qtext").setAttribute("aria-invalid", "true"); return; } data = rr.value; commit(); say("Question added."); refresh("#qtext"); } },
    h("div", { class: "field" }, h("label", { for: "qtext" }, "Add your own question"), h("input", { id: "qtext", type: "text", autocomplete: "off", "aria-describedby": "qerr" })), h("div", { id: "qerr" }, qErr), h("button", { class: "btn small", type: "submit" }, "Add question"));
  const statusLabel = { nominated: "Nominated", reading: "Reading now", read: "Read together" }[b.status];
  root.append(h("p", {}, h("a", { href: "#/books" }, "← Books")),
    h("div", { class: "bookhead" }, h("div", { class: "shelf one", "aria-hidden": "true" }, spine(b, 0, { color: data.books.indexOf(b) })), h("div", {}, eyebrow(statusLabel), heading(b.title), h("p", { class: "lede" }, [byline(b), b.pages ? `${b.pages} pages` : "", C.GENRES[b.genre]].filter(Boolean).join(" · ")),
      b.suggestedBy && h("p", { class: "hint" }, `Suggested by ${C.nameOf(data, b.suggestedBy)}`), b.note && h("p", { class: "quote" }, b.note), r && h("p", {}, h("strong", {}, "Club rating: "), stars(r)))),
    flashNotice(),
    h("div", { class: "row" }, h("a", { class: "btn", href: "#/meetings/new/" + b.id }, icon("cal"), ms.some((m) => m.date >= t) ? "Plan another meeting" : "Plan a meeting for it"), h("a", { class: "btn ghost", href: `#/books/${b.id}/edit` }, "Edit"),
      b.status === "reading" && h("button", { class: "btn ghost", type: "button", onclick: () => { data = C.finishBook(data, b.id); commit(); celebrate = true; go("#/books/" + b.id, "Moved to your shelf. Add ratings on its meeting page."); } }, "We have finished it"),
      b.status === "read" && h("button", { class: "btn ghost", type: "button", onclick: () => { data = C.reopenBook(data, b.id); commit(); go("#/books/" + b.id, "Moved back to reading."); } }, "Move back to reading")));
  if (b.status !== "nominated" && data.members.length) root.append(h("section", { class: "card", "aria-labelledby": "h-p" }, h("h2", { class: "sm", id: "h-p" }, "Who is where"), progressBars(b.id), b.status === "reading" ? progressForm(b.id, () => refresh("#pp-" + CSS.escape(b.id))) : null));
  if (ms.length) root.append(h("section", { "aria-labelledby": "h-m" }, h("h2", { id: "h-m" }, "Meetings"), h("ul", { class: "list" }, ms.map((m) => meetingItem(m)))));
  root.append(h("section", { "aria-labelledby": "h-q" }, h("h2", { id: "h-q" }, "Discussion questions"),
    mine.length ? h("ul", { class: "qlist" }, mine.map((q) => h("li", {}, h("span", {}, q.text), h("button", { class: "btn ghost small", type: "button", "aria-label": `Remove the question: ${q.text}`, onclick: () => { data = C.removeQuestion(data, q.id); commit(); say("Question removed."); refresh("#qtext"); } }, "Remove")))) : h("p", { class: "hint" }, "Nothing here yet. Add your own below, or take some of the starters."),
    qForm,
    h("details", { class: "faq" }, h("summary", {}, "Starter questions for this kind of book"), h("ul", { class: "qlist" }, C.starterQuestions(b.genre).filter((s) => !mine.some((q) => q.text === s)).map((s, i) => h("li", {}, h("span", {}, s), h("button", { class: "btn ghost small", type: "button", "aria-label": `Add to our list: ${s}`, onclick: () => { const rr = C.addQuestion(data, b.id, s); if (rr.ok) { data = rr.value; commit(); say("Question added."); refresh(); } } }, "Add"))))), ), delBox);
  return { title: b.title, node: root };
}

// ---- voting ------------------------------------------------------------------------------------
let ballotWho = null; // who is being entered, kept across redraws
function voteView() {
  const root = h("div", {}, eyebrow("Choosing fairly"), heading("Vote"));
  root.append(flashNotice());
  const v = data.vote; const nominated = data.books.filter((b) => b.status === "nominated");
  if (!v) {
    root.append(h("p", { class: "lede" }, "Everyone ranks the books they would be happy to read, best first. If no book has more than half the first choices, the least popular drops out and its votes move to each person's next choice. That way a split vote cannot pick a book most people did not want."));
    if (nominated.length < 2) { root.append(h("div", { class: "card empty" }, h("h2", {}, "Nominate a few books first"), h("p", { class: "lede" }, "You need at least two nominated books to hold a vote."), h("a", { class: "btn", href: "#/books/new" }, "Nominate a book"))); return { title: "Vote", node: root }; }
    const err = h("p", { class: "err", role: "alert", hidden: true });
    const form = h("form", { onsubmit: (e) => { e.preventDefault(); const r = C.startVote(data, [...form.querySelectorAll("input[name=cand]:checked")].map((x) => x.value)); if (!r.ok) { err.textContent = r.error; err.hidden = false; return; } data = r.value; commit(); go("#/vote", "Vote started."); } },
      h("fieldset", {}, h("legend", {}, "Which books are in the running?"), h("ul", { class: "checks" }, nominated.map((b) => h("li", {}, h("label", { class: "chk" }, h("input", { type: "checkbox", name: "cand", value: b.id, checked: true }), h("span", {}, h("strong", {}, b.title), " ", byline(b))))))), err, h("button", { class: "btn", type: "submit" }, "Start the vote"));
    root.append(form); return { title: "Vote", node: root };
  }
  const titleOf = (id) => C.bookOf(data, id)?.title ?? "(removed)";
  if (!v.closed) {
    const voted = new Set(Object.keys(v.ballots)); const box = h("div", { class: "card", id: "ballot" });
    if (!ballotWho || !data.members.some((m) => m.id === ballotWho)) ballotWho = data.members.find((m) => !voted.has(m.id))?.id ?? data.members[0]?.id;
    let berr = "";
    function paintBallot(focus) {
      const who = ballotWho; const existing = v.ballots[who] ?? []; const n = v.candidates.length;
      put(box, h("h2", { class: "sm" }, "Collect a ranking"), h("p", { class: "hint" }, "Pass the device round, or ask each person and type it in. Rank as many books as you like; leave the rest unranked."),
        h("div", { class: "field" }, h("label", { for: "who" }, "Who is voting?"), h("select", { id: "who", onchange: (e) => { ballotWho = e.target.value; berr = ""; paintBallot("#who"); } }, data.members.map((m) => h("option", { value: m.id, selected: m.id === who }, m.name + (voted.has(m.id) ? " (voted)" : ""))))),
        h("ul", { class: "ranks" }, v.candidates.map((id) => { const cur = existing.indexOf(id) + 1; return h("li", {}, h("label", { for: "rk-" + id }, titleOf(id)), h("select", { id: "rk-" + id, "aria-describedby": berr ? "berr" : false, "aria-invalid": berr ? "true" : false }, h("option", { value: "" }, "Not ranked"), Array.from({ length: n }, (_, i) => h("option", { value: String(i + 1), selected: cur === i + 1 }, ["1st choice", "2nd choice", "3rd choice"][i] ?? `${i + 1}th choice`)))); })),
        berr && h("p", { class: "err", id: "berr", role: "alert" }, berr),
        h("div", { class: "row" }, h("button", { class: "btn", id: "saveballot", type: "button", onclick: save1 }, "Save this ranking"), existing.length ? h("button", { class: "btn ghost", type: "button", onclick: () => { data = C.setBallot(data, who, []).value; commit(); say("Ranking removed."); refresh("#who"); } }, "Remove their ranking") : null));
      if (focus) box.querySelector(focus)?.focus();
    }
    function save1() {
      const picks = v.candidates.map((id) => [id, Number(val(box, "rk-" + id))]).filter(([, r]) => r > 0); const ranks = picks.map(([, r]) => r);
      if (!picks.length) { berr = "Rank at least one book, or remove their ranking."; return paintBallot("#berr"); }
      if (new Set(ranks).size !== ranks.length) { berr = "Each place can only be used once. Give each book a different rank."; return paintBallot("#berr"); }
      const r = C.setBallot(data, ballotWho, picks.sort((a, b) => a[1] - b[1]).map(([id]) => id)); data = r.value; commit(); say("Ranking saved.");
      ballotWho = data.members.find((m) => !data.vote.ballots[m.id])?.id ?? ballotWho; refresh("#who");
    }
    paintBallot();
    const left = data.members.filter((m) => !voted.has(m.id));
    root.append(h("p", { class: "lede" }, `Between: ${v.candidates.map(titleOf).join(", ")}.`),
      h("p", { class: "voted" }, h("strong", {}, `${voted.size} of ${data.members.length} have voted. `), left.length ? "Still to vote: " + left.map((m) => m.name).join(", ") + "." : "Everyone has voted."),
      box, h("div", { class: "row" }, h("button", { class: "btn accent", id: "closevote", type: "button", onclick: () => { const r = C.closeVote(data); if (!r.ok) { flash = r.error; return refresh(); } data = r.value; commit(); celebrate = true; go("#/vote", "The vote is closed."); } }, "Close the vote and reveal the result"),
        h("button", { class: "btn ghost", type: "button", onclick: () => { data = C.clearVote(data); commit(); go("#/vote", "Vote cancelled."); } }, "Cancel the vote")));
    return { title: "Vote", node: root };
  }
  const r = v.result; const w = C.bookOf(data, r.winner);
  root.append(h("section", { class: "winner", "aria-labelledby": "h-win" }, eyebrow("The club has chosen"), h("h2", { id: "h-win" }, w?.title ?? "A book"), w && h("p", { class: "by" }, byline(w)),
    h("div", { class: "row" }, w && h("a", { class: "btn", href: "#/meetings/new/" + w.id }, "Plan a meeting for it"), h("button", { class: "btn ghost", type: "button", onclick: () => { data = C.clearVote(data); commit(); go("#/vote", "Ready for a new vote."); } }, "Start a new vote"))),
    h("section", { "aria-labelledby": "h-how" }, h("h2", { id: "h-how" }, "How it was decided"), h("p", { class: "hint" }, `${plural(r.ballots, "ranking")} counted.${r.tiebreak ? " There was a tie along the way, settled by points for higher rankings, then by the order the books were listed." : ""}`),
      r.rounds.map((rd, i) => h("div", { class: "round" }, h("h3", {}, r.rounds.length === 1 ? "First choices" : `Round ${i + 1}`), h("ul", { class: "bars" }, Object.entries(rd.counts).sort((a, b) => b[1] - a[1]).map(([id, n]) => h("li", {}, h("span", { class: "bn wide" }, titleOf(id)), h("span", { class: "meter", role: "img", "aria-label": `${titleOf(id)}: ${plural(n, "vote")}` }, h("i", { style: `width:${rd.active ? (n / rd.active) * 100 : 0}%` })), h("span", { class: "pc" }, String(n))))),
        rd.eliminated.length ? h("p", { class: "hint" }, `${rd.eliminated.map(titleOf).join(", ")} had the fewest first choices and dropped out. Those votes moved to each person's next choice.`) : h("p", { class: "hint" }, rd.winner ? `${titleOf(rd.winner)} won.` : "")))));
  return { title: "Vote", node: root };
}

// ---- meetings ----------------------------------------------------------------------------------
function meetingItem(m) {
  const b = C.bookOf(data, m.bookId); const r = C.ratingOf(m); const past = m.date < C.today();
  return h("li", { class: "card item row-item" }, h("div", { class: "ib" }, h("h3", {}, h("a", { href: "#/meetings/" + m.id }, `${fmtDate(m.date, true)}${m.time ? " at " + m.time : ""}`)), h("p", { class: "by" }, [b?.title, m.place, m.host ? "Host: " + C.nameOf(data, m.host) : ""].filter(Boolean).join(" · "))),
    h("span", { class: "badge " + (past ? "none" : "soon") }, past ? (r ? `${r.avg} / 5` : "Past") : when(m.date)));
}
function meetingsView() {
  const t = C.today(); const up = C.upcoming(data, t), pa = C.past(data, t);
  const root = h("div", {}, h("div", { class: "top2" }, h("div", {}, eyebrow("The calendar"), heading("Meetings")), h("div", { class: "row" }, up.length ? h("button", { class: "btn ghost", type: "button", onclick: () => download(`${slug(data.club.name)}-meetings.ics`, C.icsFor(data, up), "text/calendar") }, icon("cal"), "Add all to my calendar") : null, h("a", { class: "btn", href: "#/meetings/new" }, icon("plus"), "Plan a meeting"))), flashNotice());
  if (!data.meetings.length) root.append(h("div", { class: "card empty" }, h("h2", {}, "No meetings yet"), h("p", { class: "lede" }, "Plan the first one and Marginalia will suggest dates after that.")));
  if (up.length) root.append(h("section", { "aria-labelledby": "h-u" }, h("h2", { id: "h-u" }, "Coming up"), h("ul", { class: "list" }, up.map(meetingItem))));
  if (pa.length) root.append(h("section", { "aria-labelledby": "h-p" }, h("h2", { id: "h-p" }, "Past meetings"), h("ul", { class: "list" }, pa.map(meetingItem))));
  return { title: "Meetings", node: root };
}
function meetingForm(existing, preBook) {
  const t = C.today(); let errors = {};
  const pre = preBook && C.bookOf(data, preBook) ? preBook : "";
  let d = existing ? { ...existing, upToPage: existing.upToPage ?? "" } : { bookId: pre || (data.books.find((b) => b.status === "reading")?.id ?? ""), date: C.nextMeetingDate(data, t), time: "19:30", place: data.club.place, host: C.suggestHost(data), snacks: "", upToPage: "", notes: "" };
  const wrap = h("div"); const pick = data.books.filter((b) => b.status !== "read" || b.id === d.bookId);
  function paint(focus) {
    const members = [["", "Not decided"], ...data.members.map((m) => [m.id, m.name])];
    const form = h("form", { class: "setup", novalidate: true, onsubmit: (e) => {
      e.preventDefault(); d = Object.fromEntries(["bookId", "date", "time", "place", "host", "snacks", "upToPage", "notes"].map((k) => [k, val(form, k)]));
      const r = C.validateMeeting(d, data);
      if (!r.ok) { errors = r.errors; paint("#err-summary"); say("The form needs a few changes."); return; }
      data = C.saveMeeting(data, r.value, existing?.id); commit();
      go("#/meetings/" + (existing?.id ?? data.meetings.at(-1).id), "Meeting saved.");
    } },
      field({ id: "bookId", label: "Book", type: "select", value: d.bookId, required: true, options: [["", "Choose a book"], ...pick.map((b) => [b.id, `${b.title}${b.author ? " (" + b.author + ")" : ""}`])], hint: pick.length ? false : "Add a book first." }, errors),
      h("div", { class: "inl" }, field({ id: "date", label: "Date", type: "date", value: d.date, required: true }, errors), field({ id: "time", label: "Time (optional)", type: "time", value: d.time }, errors)),
      field({ id: "place", label: "Where (optional)", value: d.place }, errors),
      data.members.length ? h("div", { class: "inl" }, field({ id: "host", label: "Host", type: "select", value: d.host, options: members, hint: !existing && d.host ? `${C.nameOf(data, d.host)} is next in the rotation.` : false }, errors), field({ id: "snacks", label: "Snacks (optional)", type: "select", value: d.snacks, options: members }, errors)) : null,
      field({ id: "upToPage", label: "Read up to page (optional)", value: String(d.upToPage), inputmode: "numeric", hint: "For books you read in parts. Leave blank to read the whole thing." }, errors),
      field({ id: "notes", label: "Notes for everyone (optional)", type: "textarea", rows: 2, value: d.notes, hint: "Shown on the invitation." }, errors),
      h("div", { class: "row" }, h("button", { class: "btn", type: "submit" }, existing ? "Save changes" : "Plan the meeting"), h("a", { class: "btn ghost", href: existing ? "#/meetings/" + existing.id : "#/meetings" }, "Cancel")));
    put(wrap, h("p", {}, h("a", { href: "#/meetings" }, "← Meetings")), heading(existing ? "Edit meeting" : "Plan a meeting"), errorSummary(errors, wrap), form);
    if (focus) wrap.querySelector(focus)?.focus();
  }
  paint();
  return { title: existing ? "Edit meeting" : "Plan a meeting", node: wrap };
}
function starRating(mm, m) {
  const cur = m.ratings?.[mm.id] ?? 0;
  const set = (n) => { data = C.rate(data, m.id, mm.id, n).value; commit(); say(n ? `${mm.name} rated it ${n} out of 5.` : `${mm.name}'s rating cleared.`); refresh(n ? `#r-${CSS.escape(mm.id)}-${n}` : null); };
  return h("fieldset", { class: "stars" }, h("legend", {}, mm.name),
    h("div", { class: "starrow" }, [1, 2, 3, 4, 5].map((n) => h("label", { class: "star" + (n <= cur ? " on" : ""), for: `r-${mm.id}-${n}` }, h("input", { type: "radio", class: "sr", name: "rate-" + mm.id, id: `r-${mm.id}-${n}`, value: String(n), checked: cur === n, onchange: () => set(n) }), icon("star"), h("span", { class: "sr" }, `${n} ${n === 1 ? "star" : "stars"}`))),
      cur ? h("button", { class: "btn ghost small", type: "button", onclick: () => set(0) }, "Clear") : null));
}
function meetingDetail(m) {
  const t = C.today(); const b = C.bookOf(data, m.bookId); const root = h("div"); const past = m.date <= t; let confirming = false;
  const invite = C.inviteText(data, m); const r = C.ratingOf(m);
  const plan = b?.pages ? C.readingPlan(b.pages, past ? m.date : t, m.date, m.upToPage) : null;
  const ta = h("textarea", { id: "invite", readonly: true, rows: Math.min(10, invite.split("\n").length + 1), "aria-label": "Invitation text" }); ta.value = invite;
  const copyMsg = h("span", { class: "hint", role: "status" });
  const custom = data.questions.filter((q) => q.bookId === m.bookId).map((q) => q.text);
  const questions = custom.length ? custom : C.starterQuestions(b?.genre).slice(0, 5);
  const delBox = h("div"); const paintDel = () => put(delBox, confirming ? notice("bad", h("p", {}, h("strong", {}, "Delete this meeting? "), "Its ratings go with it."), h("div", { class: "row" }, h("button", { class: "btn danger", type: "button", onclick: () => { data = { ...data, meetings: data.meetings.filter((x) => x.id !== m.id) }; commit(); go("#/meetings", "Meeting deleted."); } }, "Yes, delete it"), h("button", { class: "btn ghost", id: "keep", type: "button", onclick: () => { confirming = false; paintDel(); } }, "Keep it")))
    : h("button", { class: "btn ghost danger", type: "button", onclick: () => { confirming = true; paintDel(); delBox.querySelector("#keep")?.focus(); } }, "Delete this meeting"));
  paintDel();
  root.append(h("p", {}, h("a", { href: "#/meetings" }, "← Meetings")), eyebrow(past ? "Past meeting" : "Meeting · " + when(m.date)), heading(`${fmtDate(m.date, true)}${m.time ? " at " + m.time : ""}`), flashNotice(),
    h("p", { class: "lede" }, b ? h("span", {}, h("a", { href: "#/books/" + b.id }, b.title), " ", byline(b)) : "Book removed", m.place ? ` · ${m.place}` : ""),
    h("ul", { class: "facts" }, m.host && h("li", {}, "Host: " + C.nameOf(data, m.host)), m.snacks && h("li", {}, "Snacks: " + C.nameOf(data, m.snacks)), m.upToPage && h("li", {}, `Read up to page ${m.upToPage}`)),
    h("div", { class: "row" }, h("a", { class: "btn ghost", href: `#/meetings/${m.id}/edit` }, "Edit"), h("button", { class: "btn ghost", type: "button", onclick: () => download(`${slug(b?.title ?? "meeting")}-${m.date}.ics`, C.icsFor(data, [m]), "text/calendar") }, icon("cal"), "Add to calendar")));
  if (!past || m.date === t) root.append(h("section", { class: "card", "aria-labelledby": "h-inv" }, h("h2", { class: "sm", id: "h-inv" }, "Invitation"), h("p", { class: "hint" }, "Copy this into your group chat or email."), ta,
    h("div", { class: "row" }, h("button", { class: "btn small", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(invite); copyMsg.textContent = "Copied."; } catch { ta.focus(); ta.select(); copyMsg.textContent = "Press Ctrl+C (or Cmd+C) to copy."; } } }, icon("copy"), "Copy invitation"), copyMsg)));
  if (plan && !past) root.append(h("section", { class: "card", "aria-labelledby": "h-plan" }, h("h2", { class: "sm", id: "h-plan" }, "Reading plan"), h("p", { class: "hint" }, `About ${plan.perDay} pages a day from today. Checkpoints keep everyone together.`),
    h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "By"), h("th", { scope: "col" }, "Be up to page"))), h("tbody", {}, plan.checkpoints.map((c) => h("tr", {}, h("th", { scope: "row" }, fmtDate(c.date)), h("td", {}, String(c.upTo))))))));
  if (past && data.members.length) {
    root.append(h("section", { class: "card", "aria-labelledby": "h-rate" }, h("h2", { class: "sm", id: "h-rate" }, "How did the club rate it?"), h("p", { class: "hint" }, "One to five stars each."),
      h("ul", { class: "ratelist" }, data.members.map((mm) => h("li", {}, starRating(mm, m)))),
      h("p", { class: "avg" }, h("strong", {}, "Average: "), r ? `${r.avg} out of 5 from ${plural(r.n, "rating")}` : "No ratings yet")));
    if (b?.status === "reading") root.append(h("div", { class: "row" }, h("button", { class: "btn", type: "button", onclick: () => { data = C.finishBook(data, b.id); commit(); celebrate = true; go("#/meetings/" + m.id, `${b.title} moved to your shelf.`); } }, "Move it to our shelf")));
  }
  root.append(h("section", { "aria-labelledby": "h-dq" }, h("h2", { id: "h-dq" }, "Discussion questions"), h("ol", { class: "qs" }, questions.map((q) => h("li", {}, q))), b && h("p", {}, h("a", { href: "#/books/" + b.id }, "Add or edit questions"))), delBox);
  return { title: "Meeting", node: root };
}

// ---- shelf -------------------------------------------------------------------------------------
function shelfView() {
  const read = data.books.filter((b) => b.status === "read"); const s = C.shelfStats(data);
  const root = h("div", {}, eyebrow("Everything you have read together"), heading("Shelf"), flashNotice());
  if (!read.length) { root.append(h("div", { class: "card empty" }, h("h2", {}, "The shelf is empty"), h("p", { class: "lede" }, "When the club finishes a book, mark it as finished and it will stand here, taller for longer books."))); return { title: "Shelf", node: root }; }
  root.append(h("dl", { class: "stats" }, ...[["Books read", String(s.count)], ["Pages together", s.pages.toLocaleString("en-GB")], ["Average rating", s.avg ? s.avg + " / 5" : "n/a"], ["Favourite", s.top ? s.top.book.title : "n/a"]].map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", { "data-count": /^[\d,]+$/.test(v) ? v.replace(/,/g, "") : false }, v)))));
  root.append(h("div", { class: "shelf", role: "list" }, read.map((b, ix) => h("div", { role: "listitem" }, spine(b, 0, { i: ix, href: "#/books/" + b.id, color: data.books.indexOf(b), label: C.bookRating(data, b.id) ? stars(C.bookRating(data, b.id)) : "" })))), h("div", { class: "plank", "aria-hidden": "true" }));
  const rows = [...read].map((b) => ({ b, r: C.bookRating(data, b.id), m: C.lastMeetingFor(data, b.id) })).sort((x, y) => (y.m?.date ?? "").localeCompare(x.m?.date ?? ""));
  root.append(h("section", { "aria-labelledby": "h-hist" }, h("h2", { id: "h-hist" }, "History"), h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, ["Book", "Discussed", "Rating"].map((x) => h("th", { scope: "col" }, x)))), h("tbody", {}, rows.map(({ b, r, m }) => h("tr", {}, h("th", { scope: "row" }, h("a", { href: "#/books/" + b.id }, b.title), h("span", { class: "hint" }, " " + byline(b))), h("td", {}, m ? fmtDate(m.date) : "n/a"), h("td", {}, r ? `${r.avg} / 5` : "n/a"))))))));
  return { title: "Shelf", node: root };
}

// ---- club: members, settings, backup -------------------------------------------------------------
function clubView() {
  const root = h("div", {}, eyebrow("Settings"), heading("Club"), flashNotice());
  let errors = {}; const c = data.club;
  const sBox = h("div");
  function paintSettings(focus) {
    const form = h("form", { class: "setup", novalidate: true, onsubmit: (e) => { e.preventDefault(); const r = C.validateClub(readClub(form)); if (!r.ok) { errors = r.errors; return paintSettings("#err-summary"); } data = { ...data, club: r.value }; commit(); go("#/club", "Saved."); } }, ...clubFields(data.club, errors), h("div", { class: "row" }, h("button", { class: "btn", type: "submit" }, "Save")));
    put(sBox, h("h2", {}, "The club"), errorSummary(errors, sBox), form); if (focus) sBox.querySelector(focus)?.focus();
  }
  paintSettings(); root.append(sBox);
  let merr = ""; const mBox = h("section", { "aria-labelledby": "h-mem" });
  function paintMembers(focus) {
    put(mBox, h("h2", { id: "h-mem" }, `Members (${data.members.length})`), data.members.length ? h("ul", { class: "qlist" }, data.members.map((m) => h("li", {}, h("span", {}, m.name), h("button", { class: "btn ghost small", type: "button", "aria-label": `Remove ${m.name}`, onclick: () => { data = C.removeMember(data, m.id); commit(); say(`${m.name} removed.`); refresh("#mname"); } }, "Remove")))) : h("p", { class: "hint" }, "Add everyone who takes part. Names are only used for votes, hosting and ratings."),
      h("form", { class: "qform", novalidate: true, onsubmit: (e) => { e.preventDefault(); const r = C.addMember(data, val(mBox, "mname")); if (!r.ok) { merr = r.error; return paintMembers("#mname"); } data = r.value; commit(); merr = ""; say("Member added."); refresh("#mname"); } },
        h("div", { class: "field" }, h("label", { for: "mname" }, "Add a member"), h("input", { id: "mname", type: "text", autocomplete: "off", "aria-invalid": merr ? "true" : false, "aria-describedby": merr ? "merr" : false }), merr && h("p", { class: "err", id: "merr" }, merr)), h("button", { class: "btn small", type: "submit" }, "Add")));
    if (focus) mBox.querySelector(focus)?.focus();
  }
  paintMembers(); root.append(mBox);
  const fileInput = h("input", { id: "file", type: "file", accept: "application/json,.json" });
  fileInput.addEventListener("change", async () => { const f = fileInput.files[0]; if (!f) return; if (f.size > 20e6) { flash = "That file is too large to be a Marginalia backup."; return refresh(); } const r = C.parseImport(await f.text()); if (!r.ok) { flash = r.error; return refresh(); } const m = C.mergeData(data, r.data); data = m.data; commit(); go("#/club", m.added ? `Backup merged: ${plural(m.added, "new item")} added. Nothing was overwritten.` : "Nothing new in that backup."); });
  let confirming = false; const clr = h("div"); const hasEx = !!data.meta.example;
  const paintClear = () => put(clr, confirming ? notice("bad", h("p", {}, h("strong", {}, "Delete everything in this browser? "), "This cannot be undone. Download a backup first if you might want it back."), h("div", { class: "row" }, h("button", { class: "btn danger", type: "button", onclick: () => { data = C.newData(); commit(); go("#/", "Everything deleted."); } }, "Yes, delete everything"), h("button", { class: "btn ghost", id: "keep", type: "button", onclick: () => { confirming = false; paintClear(); } }, "Keep my club")))
    : h("button", { class: "btn ghost danger", type: "button", onclick: () => { confirming = true; paintClear(); clr.querySelector("#keep")?.focus(); } }, hasEx ? "Remove the example and start fresh" : "Delete everything"));
  paintClear();
  root.append(h("section", { class: "card", "aria-labelledby": "h-bk" }, h("h2", { class: "sm", id: "h-bk" }, "Backup and moving device"), h("p", { class: "hint" }, "Your club lives only in this browser. Download a backup now and then. To use it on another device, or share it with a co-organiser, open Marginalia there and restore it."),
    h("div", { class: "row" }, h("button", { class: "btn", type: "button", onclick: () => download(`${slug(c.name)}-backup-${C.today()}.json`, C.exportJson(data), "application/json") }, "Download a backup")),
    h("div", { class: "field" }, h("label", { for: "file" }, "Restore or merge a backup"), h("p", { class: "hint" }, "New items are added. Nothing you already have is deleted or overwritten."), fileInput)), h("section", { "aria-labelledby": "h-dl" }, h("h2", { id: "h-dl" }, "Delete"), clr));
  return { title: "Club", node: root };
}

// ---- guide ---------------------------------------------------------------------------------------
function guideView() {
  const sec = (id, title, ...kids) => h("section", { "aria-labelledby": id }, h("h2", { id }, title), ...kids);
  const faq = (q, a) => h("details", { class: "faq" }, h("summary", {}, q), h("p", {}, a));
  const step = (title, text) => h("li", {}, h("div", {}, h("h3", {}, title), h("p", {}, text)));
  const feat = (n, title, text) => h("div", { class: "feat" }, h("span", { class: "fn", "aria-hidden": "true" }, n), h("h3", {}, title), h("p", {}, text));
  const back = h("div", { class: "row" }, h("a", { class: "btn", href: "#/" }, data.club ? "Back to the club" : "Set up your club"));
  return { title: "How to use", node: h("div", {}, h("section", { class: "g-hero", "aria-labelledby": "g-h1" }, bookStack(), eyebrow("How to use Marginalia"), h("h1", { id: "g-h1", tabindex: "-1" }, "Less admin. More reading."),
    h("p", {}, "Marginalia is a planner for book clubs. It helps you choose the next book fairly, work out how much to read each week, share the hosting, and remember everything you have read together."), back),
    sec("g-what", "What it does", h("div", { class: "feats" },
      feat("i", "Fair voting", "Members rank their favourites. The least popular book drops out and its votes move on, until one has a majority."), feat("ii", "Meetings and invites", "Plan a date, choose a host, and copy a ready-made invitation or add it to your calendar."),
      feat("iii", "Reading plans", "Enter the page count and get weekly checkpoints, so nobody leaves it all to the night before."), feat("iv", "Hosting rota", "Marginalia suggests whoever has hosted least, so it stays fair without anyone keeping a list."),
      feat("v", "Ratings and a shelf", "Everyone rates the book after the meeting. Finished books stand on a shelf, taller for longer books."), feat("vi", "Discussion questions", "Starter questions for each kind of book, plus your own."))),
    sec("g-who", "Who it is for", h("p", {}, "Anyone who runs or belongs to a book club, from six friends in a living room to a library group of thirty. One person, usually the organiser, keeps the planner. Everyone else gets invitations and takes part in votes, either in person or by telling the organiser their ranking.")),
    sec("g-start", "Get going in five steps", h("ol", { class: "steps5" },
      step("Set up the club", "Name it and say how often you meet."), step("Add the members", "Just first names. They are used for votes, hosting and ratings."), step("Nominate books", "Title is enough. Pages help with planning."),
      step("Hold a vote", "Tick the books in the running, collect each person's ranking, then close the vote to see how it was decided."), step("Plan the meeting", "Pick a date, host and place. Share the invitation. After the meeting, add ratings and move the book to your shelf."))),
    sec("g-faq", "Questions people ask", faq("Where is our information kept?", "Only in this browser on this device. There is no account and nothing is uploaded. Clearing your browser data deletes it, so download a backup from the Club page."),
      faq("Can two organisers use it?", "Each device keeps its own copy. Download a backup on one device and restore or merge it on the other. Merging adds new items and never deletes anything."),
      faq("How does the vote work?", "Each member ranks the books they would be happy to read. If one book has more than half of the first choices it wins. If not, the book with the fewest first choices drops out and its votes go to each person's next choice. This repeats until there is a winner."),
      faq("Do members need to use it themselves?", "No. The organiser can type in everyone's ranking and ratings, and share the invitation by message."),
      faq("What if two books tie?", "Marginalia breaks ties using points for higher rankings, then by the order the books were listed, and tells you when it has done so.")), back) };
}


// ---- about -----------------------------------------------------------------------------------------
const bookStack = () => h("div", { class: "stack", "aria-hidden": "true" }, [["Autumn Pages", 260, 0], ["Slow Reads", 420, 3], ["Club Picks", 330, 6]].map(([t, p, c], i) => spine({ title: t, pages: p }, i, { color: c, i })));
function aboutView() {
  const sec = (id, title, ...kids) => h("section", { "aria-labelledby": id }, h("h2", { id }, title), ...kids);
  const li = (...k) => h("li", {}, ...k);
  return { title: "About", node: h("div", {},
    h("section", { class: "g-hero moss", "aria-labelledby": "ab-h1" }, bookStack(), eyebrow("About Marginalia"), h("h1", { id: "ab-h1", tabindex: "-1" }, "A considered home for your book club."),
      h("p", {}, "Marginalia helps a circle of readers choose a book together, arrange when to gather, and keep a record of everything you have read. It is a planner rather than a library: it does not hold the books themselves."),
      h("div", { class: "row" }, h("a", { class: "btn light", href: "#/" }, data.club ? "Return to the club" : "Begin your club"), h("a", { class: "btn ghostlight", href: "#/guide" }, "How it works"))),
    sec("ab-glance", "At a glance", h("ul", { class: "glance" }, li(h("strong", {}, "What it is. "), "A planner for book clubs, kept in your web browser."), li(h("strong", {}, "Who it is for. "), "Those who convene a book club, and those who belong to one. Groups of four to forty."), li(h("strong", {}, "How it begins. "), "There is nothing to install and no sign-in. Open it and set up your club."), li(h("strong", {}, "Your information. "), "Held privately on your own device. Nothing is sent anywhere."))),
    sec("ab-does", "What it offers", h("ul", { class: "plain" },
      li(h("strong", {}, "A fair choice of book. "), "Each member ranks the books they would enjoy. The least favoured drops out and its votes pass to each person's next preference, until one book commands a majority."),
      li(h("strong", {}, "Gatherings, arranged. "), "Settle the date, place and host, then share a ready-made invitation or add the date to your calendar."),
      li(h("strong", {}, "A sensible reading pace. "), "Enter the page count and receive weekly checkpoints, so no one is left to read it all the night before."),
      li(h("strong", {}, "Hosting, shared evenly. "), "Marginalia suggests whoever has hosted least."),
      li(h("strong", {}, "A record of your reading. "), "Rate each book together and watch your shelf grow. Longer books stand taller."))),
    sec("ab-not", "What it leaves to you", h("ul", { class: "plain" }, li("It does not sell, lend or search for books. You enter the title, author and page count."), li("Members do not sign in. One person, usually the organiser, keeps the planner and records everyone's choices."), li("It does not synchronise between devices. You can carry your club from one to another with a backup file."))),
    sec("ab-privacy", "Your information", h("p", {}, "Everything you enter is saved in this web browser on this device, and nowhere else. There is no server, no sign-in and no tracking, and the page is not permitted to make network requests. If you clear your browser's data, your club is removed, so download a backup from the Club page from time to time. You may delete everything yourself at any moment.")),
    sec("ab-access", "Accessibility", h("p", {}, "Marginalia is designed to be comfortable for every member of your club."),
      h("ul", { class: "plain" }, li("Every part of it can be used with a keyboard alone. A \"Skip to the content\" link is the first thing you reach."), li("It works with screen readers: pages have clear headings, form fields are labelled, errors are listed and read aloud, and changes are announced."), li("Text and colours are checked automatically for contrast, in both light and dark modes, against the WCAG 2.2 AA standard."), li("Text can be enlarged with your browser's zoom, and the layout adapts to phones, tablets and computers."), li("The drifting leaves and other animation are decoration. They are off by default if your device is set to reduce motion, and you can switch the leaves on or off with the Leaves button at the top of every page."), li("Nothing times out and nothing flashes.")),
      h("p", {}, "If something does not work well for you, please tell the person who shared Marginalia with you, so that it can be passed on to the maker.")),
    sec("ab-start", "Begin", h("div", { class: "row" }, h("a", { class: "btn", href: "#/" }, data.club ? "Return to the club" : "Set up your club"), h("a", { class: "btn ghost", href: "#/guide" }, "How it works")))) };
}

// ---- routing -------------------------------------------------------------------------------------
function route(moveFocus = true) {
  data = load();
  const parts = (location.hash.replace(/^#/, "") || "/").split("/").filter(Boolean);
  const [a, b, c] = parts;
  let view, current = "#/";
  const missing = () => ({ title: "Not found", node: h("div", {}, heading("Not found"), h("p", {}, "It may have been deleted, or it lives in another browser."), h("a", { href: "#/" }, "Back home")) });
  if (a === "about") { view = aboutView(); current = "about"; }
  else if (a === "guide") { view = guideView(); current = ""; if (data.club && !data.meta.guideSeen) { data.meta.guideSeen = true; commit(); } }
  else if (!data.club) { view = welcomeView(); current = ""; }
  else if (!a) view = homeView();
  else if (a === "books") { current = "#/books"; const bk = b && b !== "new" ? C.bookOf(data, b) : null; view = b === "new" ? bookForm(null) : b ? (bk ? (c === "edit" ? bookForm(bk) : bookDetail(bk)) : missing()) : booksView(); }
  else if (a === "vote") { current = "#/vote"; view = voteView(); }
  else if (a === "meetings") { current = "#/meetings"; const mt = b && b !== "new" ? data.meetings.find((x) => x.id === b) : null; view = b === "new" ? meetingForm(null, c) : b ? (mt ? (c === "edit" ? meetingForm(mt) : meetingDetail(mt)) : missing()) : meetingsView(); }
  else if (a === "shelf") { current = "#/shelf"; view = shelfView(); }
  else if (a === "club") { current = "#/club"; view = clubView(); }
  else view = missing();
  paintNav(current);
  main.replaceChildren(view.node);
  document.title = `${view.title} · Marginalia`;
  main.querySelectorAll("[data-count]").forEach(countUp);
  if (celebrate) { celebrate = false; burst(main.querySelector(".winner, h1")); }
  if (moveFocus) { window.scrollTo(0, 0); main.querySelector("h1")?.focus({ preventScroll: true }); }
}
initLeaves();
window.addEventListener("hashchange", () => route(true));
route(false);
