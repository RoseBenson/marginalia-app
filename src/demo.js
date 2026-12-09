// An invented club with a year of history, so the app can be seen in use. Nothing here is real, and every name is made up.
import { addDays, newData } from "./core.js";

export function exampleData(t) {
  const d = newData();
  d.club = { name: "The Thursday Pages (example)", gap: 4, place: "The back room at the Fox and Hound" };
  const names = ["Priya", "Sam", "Marta", "Jo", "Dev", "Ellis"];
  d.members = names.map((n, i) => ({ id: "m" + i, name: n }));
  const B = (id, title, author, pages, genre, status, by, note = "") => ({ id, title, author, pages, genre, status, suggestedBy: by, note });
  d.books = [
    B("b1", "Rebecca", "Daphne du Maurier", 380, "classic", "read", "m0"), B("b2", "The Remains of the Day", "Kazuo Ishiguro", 245, "fiction", "read", "m1"),
    B("b3", "Educated", "Tara Westover", 352, "memoir", "read", "m2"), B("b4", "The Thursday Murder Club", "Richard Osman", 382, "mystery", "read", "m3"),
    B("b5", "Piranesi", "Susanna Clarke", 272, "fantasy", "read", "m4"), B("b6", "Middlemarch", "George Eliot", 880, "classic", "read", "m5", "A big one. We gave it two months."),
    B("b7", "Braiding Sweetgrass", "Robin Wall Kimmerer", 391, "nonfiction", "reading", "m2", "Essays, so easy to read in pieces."),
    B("b8", "Tomorrow, and Tomorrow, and Tomorrow", "Gabrielle Zevin", 416, "fiction", "nominated", "m0"), B("b9", "Circe", "Madeline Miller", 393, "fantasy", "nominated", "m1"),
    B("b10", "The Anxious Generation", "Jonathan Haidt", 385, "nonfiction", "nominated", "m3"), B("b11", "A Gentleman in Moscow", "Amor Towles", 462, "fiction", "nominated", "m5"),
  ];
  const meet = (id, bookId, days, host, snacks, ratings = {}, extra = {}) => ({ id, bookId, date: addDays(t, days), time: "19:30", place: d.club.place, host, snacks, upToPage: null, notes: "", ratings, ...extra });
  d.meetings = [
    meet("e1", "b1", -300, "m0", "m1", { m0: 5, m1: 4, m2: 4, m3: 5, m4: 3, m5: 5 }), meet("e2", "b2", -268, "m1", "m2", { m0: 4, m1: 5, m2: 4, m3: 3, m4: 4, m5: 4 }),
    meet("e3", "b3", -240, "m2", "m3", { m0: 5, m1: 4, m2: 5, m3: 5, m4: 4 }), meet("e4", "b4", -212, "m3", "m4", { m0: 3, m1: 4, m2: 3, m3: 4, m4: 4, m5: 3 }),
    meet("e5", "b5", -184, "m4", "m5", { m0: 4, m1: 5, m2: 5, m3: 3, m4: 5, m5: 4 }), meet("e6", "b6", -140, "m5", "m0", { m0: 4, m1: 3, m2: 5, m3: 3, m4: 2, m5: 5 }),
    meet("e7", "b7", 9, "m1", "m4", {}, { upToPage: null, notes: "Bring a favourite passage to read aloud." }),
  ];
  d.progress = { "m0:b7": 210, "m1:b7": 120, "m2:b7": 391, "m3:b7": 60, "m5:b7": 300 };
  d.questions = [{ id: "q1", bookId: "b7", text: "What does it mean to treat a plant as a teacher rather than a resource?" }, { id: "q2", bookId: "b7", text: "Which chapter changed how you see an everyday thing?" }];
  d.vote = { candidates: ["b8", "b9", "b10"], ballots: { m0: ["b9", "b8"], m1: ["b8", "b9", "b10"], m2: ["b10", "b9"], m3: ["b9"] }, closed: false, result: null };
  d.meta = { example: true };
  return d;
}
