import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
type Book = ApiResponse<typeof api, "listBooks">["books"][number];
type Member = ApiResponse<typeof api, "listMembers">["members"][number];
type Txn = ApiResponse<typeof api, "listTransactions">["transactions"][number];

function fmtDate(s: string | null) {
  if (!s) return "—";
  const d = new Date(`${s}T00:00:00`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
function todayInput() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function bookCode(id: number) { return `LIB-${String(id).padStart(4, "0")}`; }

// Deterministic pseudo-QR pattern from book id — visual book code for demo
function BookCode({ id }: { id: number }) {
  const cells = useMemo(() => {
    let seed = id * 7919 + 13;
    const arr: boolean[] = [];
    for (let i = 0; i < 81; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; arr.push(seed % 3 !== 0); }
    return arr;
  }, [id]);
  return (
    <div className="shrink-0 text-center">
      <div className="grid grid-cols-9 gap-[1px] bg-white p-1.5 border border-[var(--border)] rounded-md w-[74px] h-[74px]" aria-hidden>
        {cells.map((on, i) => <div key={i} className={on ? "bg-[#1b2a4a]" : "bg-white"} />)}
      </div>
      <div className="text-[10px] font-mono font-bold mt-1 tracking-wider">{bookCode(id)}</div>
    </div>
  );
}

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:ring-2 focus:ring-[#d97706]/40";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-[var(--dim)] mb-1";
const btnPrimary = "rounded-xl bg-[#1b2a4a] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50 dark:bg-[#d97706] dark:text-black";
const btnGhost = "rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium";

export function App() {
  const [tab, setTab] = useState<"dashboard" | "books" | "members" | "circulation">("dashboard");
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries();

  const dash = useQuery({ queryKey: ["dashboard"], queryFn: () => api.getDashboard({}) });

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] pb-24">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {/* Project credit strip — this IS the content for the viva demo */}
      <header className="bg-[#1b2a4a] text-white px-4 pt-safe pb-5">
        <p className="text-[11px] uppercase tracking-[0.18em] text-amber-300 font-semibold pt-3">Goel Institute of Technology and Management, Lucknow</p>
        <h1 className="font-serif-d text-[26px] leading-tight font-black mt-1">Library Management System</h1>
        <p className="text-[13px] text-slate-300 mt-1">BCC351 Mini Project • B.Tech CSE (2025–29) • November 2026</p>
        <div className="flex flex-wrap gap-2 mt-3 text-[12px]">
          <span className="bg-white/10 rounded-full px-3 py-1.5">Student: <b>Abhi Yadav</b> • 2503600100006</span>
          <span className="bg-white/10 rounded-full px-3 py-1.5">Guide: <b>Kamal Nayan Tiwari</b></span>
          <span className="bg-amber-400 text-black rounded-full px-3 py-1.5 font-semibold">Fine: ₹1 / day after 14 days</span>
        </div>
      </header>

      <nav className="sticky top-0 z-20 bg-[var(--bg)]/95 backdrop-blur px-3 py-2 flex gap-2 overflow-x-auto border-b border-[var(--border)]" aria-label="Sections">
        {([["dashboard", "Dashboard"], ["books", "Books"], ["members", "Members"], ["circulation", "Issue / Return"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold min-h-[40px] ${tab === k ? "bg-[#1b2a4a] text-white dark:bg-[#d97706] dark:text-black" : "bg-[var(--surface)] border border-[var(--border)]"}`}>
            {label}
          </button>
        ))}
      </nav>

      <main className="px-4 py-4 max-w-3xl mx-auto">
        {tab === "dashboard" && <Dashboard dash={dash} go={setTab} />}
        {tab === "books" && <BooksTab invalidate={invalidate} />}
        {tab === "members" && <MembersTab invalidate={invalidate} />}
        {tab === "circulation" && <CirculationTab invalidate={invalidate} />}
      </main>

      <footer className="px-4 max-w-3xl mx-auto text-center text-xs text-[var(--dim)] pb-4">
        Rules: 14 din ki loan period • Max 3 books per member • Late return par ₹1 per day fine, return ke time auto-calculate hota hai.
      </footer>
    </div>
  );
}

function Dashboard({ dash, go }: { dash: ReturnType<typeof useQuery<ApiResponse<typeof api, "getDashboard">>>; go: (t: "books" | "members" | "circulation") => void }) {
  if (dash.isPending) return <p className="text-sm text-[var(--dim)] py-8 text-center">Loading dashboard…</p>;
  if (dash.error) return <p className="text-sm text-[var(--red)] py-8 text-center">Dashboard load nahi hua. Dobara try karo.</p>;
  const d = dash.data!;
  const s = d.stats;
  const cards = [
    { label: "Total Books (titles)", value: s.totalBooks, sub: `${s.totalCopies} copies` },
    { label: "Members", value: s.totalMembers, sub: "registered" },
    { label: "Abhi Issued", value: s.issuedNow, sub: `${s.returnedTotal} returned total` },
    { label: "Overdue", value: s.overdueNow, sub: s.overdueNow ? `₹${s.totalFinePending} fine pending` : "koi overdue nahi" },
  ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {cards.map(c => (
          <div key={c.label} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4">
            <div className="font-serif-d text-3xl font-black">{c.value}</div>
            <div className="text-[13px] font-semibold mt-0.5">{c.label}</div>
            <div className="text-xs text-[var(--dim)]">{c.sub}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 mt-3">
        <div className="bg-[var(--green-bg)] border border-[var(--border)] rounded-2xl p-4">
          <div className="text-xl font-bold text-[var(--green)]">₹{s.totalFineCollected}</div>
          <div className="text-xs font-medium">Fine collected (returned books)</div>
        </div>
        <div className="bg-[var(--gold-bg)] border border-[var(--border)] rounded-2xl p-4">
          <div className="text-xl font-bold text-[#92400e] dark:text-amber-300">₹{s.totalFinePending}</div>
          <div className="text-xs font-medium">Fine pending (overdue books par live)</div>
        </div>
      </div>

      <div className="flex gap-2 mt-4">
        <button className={btnPrimary + " flex-1"} onClick={() => go("circulation")}>+ Book Issue Karo</button>
        <button className={btnGhost + " flex-1"} onClick={() => go("books")}>Book Add Karo</button>
        <button className={btnGhost + " flex-1"} onClick={() => go("members")}>Member Add Karo</button>
      </div>

      <h2 className="font-serif-d text-xl font-bold mt-7 mb-2">⚠ Overdue Books {s.overdueNow > 0 && `(${s.overdueNow})`}</h2>
      {d.overdue.length === 0 ? (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 text-sm text-[var(--dim)]">Abhi koi book overdue nahi hai. Koi book due date ({fmtDate(d.today)} tak) se late hogi to yahan fine ke saath dikhegi.</div>
      ) : d.overdue.map(t => <TxnCard key={t.id} t={t} highlight />)}

      <h2 className="font-serif-d text-xl font-bold mt-7 mb-2">Recent Activity</h2>
      {d.recent.length === 0 ? (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 text-sm text-[var(--dim)]">Abhi tak koi issue/return nahi hua. Pehle Books me book add karo, Members me member add karo, phir Issue / Return se book issue karke demo shuru karo.</div>
      ) : d.recent.map(t => <TxnCard key={t.id} t={t} />)}
    </div>
  );
}

function TxnCard({ t, highlight }: { t: Txn; highlight?: boolean }) {
  const overdue = t.status === "issued" && t.overdueDays > 0;
  return (
    <div className={`rounded-2xl border p-3.5 mb-2 ${highlight || overdue ? "bg-[var(--red-bg)] border-red-200 dark:border-red-900" : "bg-[var(--surface)] border-[var(--border)]"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-semibold text-[15px] leading-snug">{t.bookTitle}</div>
          <div className="text-[13px] text-[var(--dim)]">{t.memberName} • {t.memberRoll}</div>
        </div>
        <span className={`shrink-0 text-[11px] font-bold px-2 py-1 rounded-full ${t.status === "returned" ? "bg-[var(--green-bg)] text-[var(--green)]" : overdue ? "bg-[var(--red)] text-white" : "bg-[var(--gold-bg)] text-[#92400e] dark:text-amber-300"}`}>
          {t.status === "returned" ? "RETURNED" : overdue ? `${t.overdueDays} DIN LATE` : "ISSUED"}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-[var(--dim)] mt-1.5">
        <span>Issue: {fmtDate(t.issueDate)}</span><span>Due: {fmtDate(t.dueDate)}</span>
        {t.returnDate && <span>Return: {fmtDate(t.returnDate)}</span>}
      </div>
      {(t.liveFine > 0 || t.fineAmount > 0) && (
        <div className="text-[13px] font-bold text-[var(--red)] mt-1">Fine: ₹{t.status === "issued" ? t.liveFine : t.fineAmount} <span className="font-normal text-xs">({t.overdueDays} din × ₹1)</span></div>
      )}
    </div>
  );
}

function BooksTab({ invalidate }: { invalidate: () => void }) {
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const books = useQuery({ queryKey: ["books", q], queryFn: () => api.listBooks({ query: q }) });
  const del = useMutation({ mutationFn: (id: number) => api.deleteBook({ id }), onSuccess: invalidate, onError: (e) => alertMsg(e) });
  function alertMsg(e: unknown) { /* error surfaces via bottom notice */ void e; }
  return (
    <div>
      <div className="flex gap-2">
        <input aria-label="Search books" {...FIELDS.listBooks.query} className={inputCls} placeholder="Book, author, ISBN ya category search karo…" value={q} onChange={e => setQ(e.target.value)} />
        <button className={btnPrimary} onClick={() => setShowForm(v => !v)}>{showForm ? "Band Karo" : "+ Add Book"}</button>
      </div>
      {showForm && <AddBookForm done={() => { setShowForm(false); invalidate(); }} />}
      <div className="mt-4">
        {books.isPending && <p className="text-sm text-[var(--dim)] text-center py-6">Loading books…</p>}
        {books.data?.books.length === 0 && <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 text-sm text-[var(--dim)] text-center">Catalogue khaali hai. “+ Add Book” se pehli book add karo — jaise <i>Introduction to Algorithms</i>.</div>}
        {books.data?.books.map((b: Book) => (
          <div key={b.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-3.5 mb-2 flex gap-3">
            <BookCode id={b.id} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold leading-snug">{b.title}</div>
              <div className="text-[13px] text-[var(--dim)]">{b.author}{b.editionYear ? ` • ${b.editionYear}` : ""}</div>
              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[11px]">
                <span className="bg-[var(--surface2)] rounded-full px-2 py-1 font-medium">{b.category}</span>
                {b.isbn && <span className="bg-[var(--surface2)] rounded-full px-2 py-1">ISBN {b.isbn}</span>}
                {b.shelf && <span className="bg-[var(--surface2)] rounded-full px-2 py-1">Shelf {b.shelf}</span>}
                {b.publisher && <span className="bg-[var(--surface2)] rounded-full px-2 py-1">{b.publisher}</span>}
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className={`text-[13px] font-bold ${b.availableCopies > 0 ? "text-[var(--green)]" : "text-[var(--red)]"}`}>
                  {b.availableCopies > 0 ? `${b.availableCopies} / ${b.totalCopies} copies available` : "Saari copies issued hain"}
                </span>
                <button aria-label={`Delete ${b.title}`} className="text-xs text-[var(--red)] font-semibold px-2 py-1" onClick={() => del.mutate(b.id)}>Delete</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AddBookForm({ done }: { done: () => void }) {
  const [title, setTitle] = useState(""); const [author, setAuthor] = useState("");
  const [isbn, setIsbn] = useState(""); const [category, setCategory] = useState("Computer Science");
  const [publisher, setPublisher] = useState(""); const [year, setYear] = useState("");
  const [copies, setCopies] = useState("1"); const [shelf, setShelf] = useState("");
  const [err, setErr] = useState("");
  const add = useMutation({
    mutationFn: async () => await api.addBook({ title: title.trim(), author: author.trim(), isbn: isbn.trim(), category: category.trim() || "General", publisher: publisher.trim(), editionYear: year ? Number(year) : null, totalCopies: Math.max(1, Number(copies) || 1), shelf: shelf.trim() }),
    onSuccess: done,
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) { setErr("Book ka title zaroori hai."); return; }
    if (!author.trim()) { setErr("Author ka naam zaroori hai."); return; }
    setErr(""); add.mutate();
  }
  return (
    <form onSubmit={submit} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 mt-3 grid grid-cols-2 gap-3">
      <div className="col-span-2"><label className={labelCls} htmlFor="b-title">Book Title *</label><input id="b-title" {...FIELDS.addBook.title} className={inputCls} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Data Structures Through C" /></div>
      <div className="col-span-2"><label className={labelCls} htmlFor="b-author">Author *</label><input id="b-author" {...FIELDS.addBook.author} className={inputCls} value={author} onChange={e => setAuthor(e.target.value)} placeholder="e.g. Yashavant Kanetkar" /></div>
      <div><label className={labelCls} htmlFor="b-isbn">ISBN</label><input id="b-isbn" {...FIELDS.addBook.isbn} className={inputCls} value={isbn} onChange={e => setIsbn(e.target.value)} /></div>
      <div><label className={labelCls} htmlFor="b-cat">Category</label>
        <select id="b-cat" className={inputCls} value={category} onChange={e => setCategory(e.target.value)}>
          {["Computer Science", "Mathematics", "Electronics", "Mechanical", "Civil", "Management", "General"].map(c => <option key={c}>{c}</option>)}
        </select></div>
      <div><label className={labelCls} htmlFor="b-pub">Publisher</label><input id="b-pub" {...FIELDS.addBook.publisher} className={inputCls} value={publisher} onChange={e => setPublisher(e.target.value)} /></div>
      <div><label className={labelCls} htmlFor="b-year">Edition Year</label><input id="b-year" {...FIELDS.addBook.editionYear} type="number" className={inputCls} value={year} onChange={e => setYear(e.target.value)} placeholder="2023" /></div>
      <div><label className={labelCls} htmlFor="b-copies">Total Copies</label><input id="b-copies" type="number" min={1} className={inputCls} value={copies} onChange={e => setCopies(e.target.value)} /></div>
      <div><label className={labelCls} htmlFor="b-shelf">Shelf No.</label><input id="b-shelf" {...FIELDS.addBook.shelf} className={inputCls} value={shelf} onChange={e => setShelf(e.target.value)} placeholder="A-3" /></div>
      {err && <p className="col-span-2 text-sm text-[var(--red)] font-medium">{err}</p>}
      <button type="submit" disabled={add.isPending} className={btnPrimary + " col-span-2"}>{add.isPending ? "Saving…" : "Book Save Karo"}</button>
    </form>
  );
}

function MembersTab({ invalidate }: { invalidate: () => void }) {
  const [q, setQ] = useState("");
  const [showForm, setShowForm] = useState(false);
  const members = useQuery({ queryKey: ["members", q], queryFn: () => api.listMembers({ query: q }) });
  const del = useMutation({ mutationFn: (id: number) => api.deleteMember({ id }), onSuccess: invalidate });
  return (
    <div>
      <div className="flex gap-2">
        <input aria-label="Search members" {...FIELDS.listMembers.query} className={inputCls} placeholder="Naam ya roll number search karo…" value={q} onChange={e => setQ(e.target.value)} />
        <button className={btnPrimary} onClick={() => setShowForm(v => !v)}>{showForm ? "Band Karo" : "+ Add Member"}</button>
      </div>
      {showForm && <AddMemberForm done={() => { setShowForm(false); invalidate(); }} />}
      <div className="mt-4">
        {members.isPending && <p className="text-sm text-[var(--dim)] text-center py-6">Loading members…</p>}
        {members.data?.members.length === 0 && <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 text-sm text-[var(--dim)] text-center">Abhi koi member registered nahi hai. “+ Add Member” se student/faculty add karo.</div>}
        {members.data?.members.map((m: Member) => (
          <div key={m.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-3.5 mb-2 flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#1b2a4a] text-white flex items-center justify-center font-serif-d font-bold text-lg shrink-0 dark:bg-[#d97706] dark:text-black">{m.name.charAt(0).toUpperCase()}</div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold leading-snug">{m.name} <span className="text-[11px] font-bold bg-[var(--surface2)] rounded-full px-2 py-0.5 align-middle">{m.memberType}</span></div>
              <div className="text-[13px] text-[var(--dim)]">Roll: {m.rollNo} • {m.branch}{m.phone ? ` • ${m.phone}` : ""}</div>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-sm font-bold ${m.activeIssues ? "text-[#92400e] dark:text-amber-300" : "text-[var(--dim)]"}`}>{m.activeIssues} issued</div>
              <button aria-label={`Delete ${m.name}`} className="text-xs text-[var(--red)] font-semibold px-1 py-1" onClick={() => del.mutate(m.id)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AddMemberForm({ done }: { done: () => void }) {
  const [name, setName] = useState(""); const [roll, setRoll] = useState("");
  const [branch, setBranch] = useState("CSE"); const [type, setType] = useState<"Student" | "Faculty">("Student");
  const [phone, setPhone] = useState(""); const [err, setErr] = useState("");
  const add = useMutation({
    mutationFn: async () => await api.addMember({ name: name.trim(), rollNo: roll.trim(), branch, memberType: type, phone: phone.trim() }),
    onSuccess: done,
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setErr("Member ka naam zaroori hai."); return; }
    if (!roll.trim()) { setErr("Roll number / ID zaroori hai."); return; }
    setErr(""); add.mutate();
  }
  return (
    <form onSubmit={submit} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 mt-3 grid grid-cols-2 gap-3">
      <div className="col-span-2"><label className={labelCls} htmlFor="m-name">Full Name *</label><input id="m-name" {...FIELDS.addMember.name} className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Abhi Yadav" /></div>
      <div><label className={labelCls} htmlFor="m-roll">Roll No / ID *</label><input id="m-roll" {...FIELDS.addMember.rollNo} className={inputCls} value={roll} onChange={e => setRoll(e.target.value)} placeholder="2503600100006" /></div>
      <div><label className={labelCls} htmlFor="m-type">Type</label>
        <select id="m-type" className={inputCls} value={type} onChange={e => setType(e.target.value as "Student" | "Faculty")}><option>Student</option><option>Faculty</option></select></div>
      <div><label className={labelCls} htmlFor="m-branch">Branch</label>
        <select id="m-branch" className={inputCls} value={branch} onChange={e => setBranch(e.target.value)}>
          {["CSE", "IT", "ECE", "EE", "ME", "CE", "MBA", "Faculty"].map(b => <option key={b}>{b}</option>)}
        </select></div>
      <div><label className={labelCls} htmlFor="m-phone">Phone (optional)</label><input id="m-phone" {...FIELDS.addMember.phone} className={inputCls} value={phone} onChange={e => setPhone(e.target.value)} /></div>
      {err && <p className="col-span-2 text-sm text-[var(--red)] font-medium">{err}</p>}
      <button type="submit" disabled={add.isPending} className={btnPrimary + " col-span-2"}>{add.isPending ? "Saving…" : "Member Register Karo"}</button>
    </form>
  );
}

function CirculationTab({ invalidate }: { invalidate: () => void }) {
  const [filter, setFilter] = useState<"all" | "issued" | "returned" | "overdue">("all");
  const [bookId, setBookId] = useState(""); const [memberId, setMemberId] = useState("");
  const [issueDate, setIssueDate] = useState(todayInput());
  const [returnDates, setReturnDates] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");

  const books = useQuery({ queryKey: ["books", ""], queryFn: () => api.listBooks({ query: "" }) });
  const members = useQuery({ queryKey: ["members", ""], queryFn: () => api.listMembers({ query: "" }) });
  const txns = useQuery({ queryKey: ["txns", filter], queryFn: () => api.listTransactions({ filter }) });

  const issue = useMutation({
    mutationFn: async () => await api.issueBook({ bookId: Number(bookId), memberId: Number(memberId), issueDate }),
    onSuccess: (r) => { setMsg(`Book issue ho gayi ✓ Due date: ${fmtDate(r.dueDate)} (14 din)`); setErr(""); invalidate(); },
    onError: (e) => { setErr(e instanceof Error ? e.message : "Issue fail hua."); setMsg(""); },
  });
  const ret = useMutation({
    mutationFn: async (args: { id: number; date: string }) => await api.returnBook({ transactionId: args.id, returnDate: args.date }),
    onSuccess: (r) => { setMsg(r.fineAmount > 0 ? `Book return ho gayi ✓ Fine: ₹${r.fineAmount} (${r.overdueDays} din late × ₹1)` : "Book return ho gayi ✓ Koi fine nahi — time par return hui."); setErr(""); invalidate(); },
    onError: (e) => { setErr(e instanceof Error ? e.message : "Return fail hua."); setMsg(""); },
  });

  function doIssue(e: FormEvent) {
    e.preventDefault();
    if (!bookId) { setErr("Pehle book select karo."); return; }
    if (!memberId) { setErr("Pehle member select karo."); return; }
    setErr(""); issue.mutate();
  }

  const availBooks = books.data?.books ?? [];
  const allMembers = members.data?.members ?? [];

  return (
    <div>
      <form onSubmit={doIssue} className="bg-[var(--surface)] border-2 border-[#d97706]/50 rounded-2xl p-4">
        <h2 className="font-serif-d text-lg font-bold">Book Issue Karo</h2>
        <p className="text-xs text-[var(--dim)] mb-3">Due date auto-set hoga: issue date + 14 din. Ek member ko ek saath max 3 books.</p>
        <div className="grid gap-3">
          <div><label className={labelCls} htmlFor="i-book">Book</label>
            <select id="i-book" className={inputCls} value={bookId} onChange={e => setBookId(e.target.value)}>
              <option value="">— Book select karo —</option>
              {availBooks.map(b => <option key={b.id} value={b.id} disabled={b.availableCopies === 0}>{b.title} ({bookCode(b.id)}) — {b.availableCopies} available</option>)}
            </select></div>
          <div><label className={labelCls} htmlFor="i-member">Member</label>
            <select id="i-member" className={inputCls} value={memberId} onChange={e => setMemberId(e.target.value)}>
              <option value="">— Member select karo —</option>
              {allMembers.map(m => <option key={m.id} value={m.id}>{m.name} — {m.rollNo} ({m.activeIssues} issued)</option>)}
            </select></div>
          <div><label className={labelCls} htmlFor="i-date">Issue Date</label>
            <input id="i-date" type="date" className={inputCls} value={issueDate} onChange={e => setIssueDate(e.target.value)} />
            <p className="text-[11px] text-[var(--dim)] mt-1">Demo ke liye purani date daal kar issue karo, to overdue + fine turant dikhega.</p></div>
        </div>
        {availBooks.length === 0 && <p className="text-sm text-[var(--red)] mt-2">Catalogue me book nahi hai — pehle Books tab se book add karo.</p>}
        {allMembers.length === 0 && <p className="text-sm text-[var(--red)] mt-2">Koi member nahi hai — pehle Members tab se member add karo.</p>}
        {msg && <p className="text-sm font-semibold text-[var(--green)] mt-3 bg-[var(--green-bg)] rounded-xl px-3 py-2">{msg}</p>}
        {err && <p className="text-sm font-semibold text-[var(--red)] mt-3 bg-[var(--red-bg)] rounded-xl px-3 py-2">{err}</p>}
        <button type="submit" disabled={issue.isPending} className={btnPrimary + " w-full mt-3"}>{issue.isPending ? "Issuing…" : "Issue Karo — Due in 14 Days"}</button>
      </form>

      <div className="flex gap-2 mt-5 mb-3 overflow-x-auto" role="group" aria-label="Transaction filter">
        {([["all", "Sab"], ["issued", "Issued"], ["overdue", "Overdue"], ["returned", "Returned"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k}
            className={`whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold min-h-[38px] ${filter === k ? "bg-[#1b2a4a] text-white dark:bg-[#d97706] dark:text-black" : "bg-[var(--surface)] border border-[var(--border)]"}`}>{l}</button>
        ))}
      </div>

      {txns.isPending && <p className="text-sm text-[var(--dim)] text-center py-6">Loading…</p>}
      {txns.data?.transactions.length === 0 && <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 text-sm text-[var(--dim)] text-center">Is filter me koi record nahi hai.</div>}
      {txns.data?.transactions.map((t: Txn) => (
        <div key={t.id}>
          <TxnCard t={t} />
          {t.status === "issued" && (
            <div className="flex gap-2 items-end -mt-1 mb-3 bg-[var(--surface)] border border-[var(--border)] border-t-0 rounded-b-2xl px-3.5 pb-3 pt-1">
              <div className="flex-1">
                <label className={labelCls} htmlFor={`ret-${t.id}`}>Return Date</label>
                <input id={`ret-${t.id}`} type="date" className={inputCls} value={returnDates[t.id] ?? todayInput()} onChange={e => setReturnDates(s => ({ ...s, [t.id]: e.target.value }))} />
              </div>
              <button className="rounded-xl bg-[var(--green)] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50" disabled={ret.isPending}
                onClick={() => ret.mutate({ id: t.id, date: returnDates[t.id] ?? todayInput() })}>
                Return Karo{t.liveFine > 0 ? ` (Fine ₹${t.liveFine})` : ""}
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
