import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function diffDays(fromStr: string, toStr: string): number {
  const a = new Date(`${fromStr}T00:00:00`).getTime();
  const b = new Date(`${toStr}T00:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}
function fineFor(dueDate: string, endDate: string): number {
  const overdue = diffDays(dueDate, endDate);
  return overdue > 0 ? overdue * 1 : 0;
}

const bookOut = z.object({
  id: z.number(), title: z.string(), author: z.string(), isbn: z.string(),
  category: z.string(), publisher: z.string(), editionYear: z.number().nullable(),
  totalCopies: z.number(), availableCopies: z.number(), shelf: z.string(),
});
const memberOut = z.object({
  id: z.number(), name: z.string(), rollNo: z.string(), branch: z.string(),
  memberType: z.string(), phone: z.string(), activeIssues: z.number(),
});
const txnOut = z.object({
  id: z.number(), bookId: z.number(), bookTitle: z.string(), memberId: z.number(),
  memberName: z.string(), memberRoll: z.string(), issueDate: z.string(), dueDate: z.string(),
  returnDate: z.string().nullable(), fineAmount: z.number(), liveFine: z.number(),
  overdueDays: z.number(), status: z.string(),
});

export const Actions = {
  getDashboard: defineAction({
    description: "Returns library dashboard stats, overdue list and recent activity.",
    request: z.object({}),
    response: z.object({
      stats: z.object({
        totalBooks: z.number(), totalCopies: z.number(), totalMembers: z.number(),
        issuedNow: z.number(), overdueNow: z.number(), totalFineCollected: z.number(),
        totalFinePending: z.number(), returnedTotal: z.number(),
      }),
      overdue: z.array(txnOut),
      recent: z.array(txnOut),
      today: z.string(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [allBooks, allMembers, allTxns] = await Promise.all([
        db.select().from(schema.books),
        db.select().from(schema.members),
        db.select().from(schema.transactions).orderBy(desc(schema.transactions.id)),
      ]);
      const bookMap = new Map(allBooks.map(b => [b.id, b]));
      const memberMap = new Map(allMembers.map(m => [m.id, m]));
      const today = todayStr();
      const enrich = (t: typeof allTxns[number]) => {
        const isIssued = t.status === "issued";
        const end = isIssued ? today : (t.returnDate ?? today);
        const overdueDays = Math.max(0, diffDays(t.dueDate, end));
        const liveFine = isIssued ? fineFor(t.dueDate, today) : t.fineAmount;
        return {
          id: t.id, bookId: t.bookId, bookTitle: bookMap.get(t.bookId)?.title ?? "Deleted book",
          memberId: t.memberId, memberName: memberMap.get(t.memberId)?.name ?? "Deleted member",
          memberRoll: memberMap.get(t.memberId)?.rollNo ?? "",
          issueDate: t.issueDate, dueDate: t.dueDate, returnDate: t.returnDate,
          fineAmount: t.fineAmount, liveFine, overdueDays, status: t.status,
        };
      };
      const enriched = allTxns.map(enrich);
      const issued = enriched.filter(t => t.status === "issued");
      const overdue = issued.filter(t => t.overdueDays > 0).sort((a, b) => b.overdueDays - a.overdueDays);
      return {
        today,
        stats: {
          totalBooks: allBooks.length,
          totalCopies: allBooks.reduce((s, b) => s + b.totalCopies, 0),
          totalMembers: allMembers.length,
          issuedNow: issued.length,
          overdueNow: overdue.length,
          totalFineCollected: enriched.filter(t => t.status === "returned").reduce((s, t) => s + t.fineAmount, 0),
          totalFinePending: overdue.reduce((s, t) => s + t.liveFine, 0),
          returnedTotal: enriched.filter(t => t.status === "returned").length,
        },
        overdue,
        recent: enriched.slice(0, 8),
      };
    },
  }),

  listBooks: defineAction({
    description: "Lists all books with live availability.",
    request: z.object({ query: z.string().max(100).default("") }),
    response: z.object({ books: z.array(bookOut) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [rows, txns] = await Promise.all([
        db.select().from(schema.books).orderBy(asc(schema.books.title)),
        db.select().from(schema.transactions).where(eq(schema.transactions.status, "issued")),
      ]);
      const issuedCount = new Map<number, number>();
      for (const t of txns) issuedCount.set(t.bookId, (issuedCount.get(t.bookId) ?? 0) + 1);
      const q = args.query.trim().toLowerCase();
      const filtered = rows.filter(b => !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.isbn.toLowerCase().includes(q) || b.category.toLowerCase().includes(q));
      return {
        books: filtered.map(b => ({
          id: b.id, title: b.title, author: b.author, isbn: b.isbn, category: b.category,
          publisher: b.publisher, editionYear: b.editionYear, totalCopies: b.totalCopies,
          availableCopies: Math.max(0, b.totalCopies - (issuedCount.get(b.id) ?? 0)), shelf: b.shelf,
        })),
      };
    },
  }),

  addBook: defineAction({
    description: "Adds a new book to the catalogue.",
    request: z.object({
      title: z.string().trim().min(1).max(200), author: z.string().trim().min(1).max(150),
      isbn: z.string().trim().max(30).default(""), category: z.string().trim().max(60).default("General"),
      publisher: z.string().trim().max(120).default(""), editionYear: z.number().int().min(1900).max(2100).nullable().default(null),
      totalCopies: z.number().int().min(1).max(500).default(1), shelf: z.string().trim().max(30).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const r = await db.insert(schema.books).values({
        title: args.title, author: args.author, isbn: args.isbn, category: args.category || "General",
        publisher: args.publisher, editionYear: args.editionYear, totalCopies: args.totalCopies, shelf: args.shelf,
      }).returning({ id: schema.books.id });
      ctx.invalidateQueries();
      return { id: r[0]!.id };
    },
  }),

  deleteBook: defineAction({
    description: "Deletes a book that has no active issue.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const active = await db.select().from(schema.transactions).where(eq(schema.transactions.bookId, args.id));
      if (active.some(t => t.status === "issued")) throw new Error("This book is currently issued. Return it before deleting.");
      await db.delete(schema.books).where(eq(schema.books.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listMembers: defineAction({
    description: "Lists all library members with active issue counts.",
    request: z.object({ query: z.string().max(100).default("") }),
    response: z.object({ members: z.array(memberOut) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [rows, txns] = await Promise.all([
        db.select().from(schema.members).orderBy(asc(schema.members.name)),
        db.select().from(schema.transactions).where(eq(schema.transactions.status, "issued")),
      ]);
      const counts = new Map<number, number>();
      for (const t of txns) counts.set(t.memberId, (counts.get(t.memberId) ?? 0) + 1);
      const q = args.query.trim().toLowerCase();
      return {
        members: rows.filter(m => !q || m.name.toLowerCase().includes(q) || m.rollNo.toLowerCase().includes(q))
          .map(m => ({ id: m.id, name: m.name, rollNo: m.rollNo, branch: m.branch, memberType: m.memberType, phone: m.phone, activeIssues: counts.get(m.id) ?? 0 })),
      };
    },
  }),

  addMember: defineAction({
    description: "Registers a new library member.",
    request: z.object({
      name: z.string().trim().min(1).max(120), rollNo: z.string().trim().min(1).max(40),
      branch: z.string().trim().max(40).default("CSE"),
      memberType: z.enum(["Student", "Faculty"]).default("Student"),
      phone: z.string().trim().max(20).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.members).where(eq(schema.members.rollNo, args.rollNo));
      if (existing.length > 0) throw new Error(`Roll / ID "${args.rollNo}" is already registered.`);
      const r = await db.insert(schema.members).values({ name: args.name, rollNo: args.rollNo, branch: args.branch || "CSE", memberType: args.memberType, phone: args.phone }).returning({ id: schema.members.id });
      ctx.invalidateQueries();
      return { id: r[0]!.id };
    },
  }),

  deleteMember: defineAction({
    description: "Deletes a member with no active issues.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const txns = await db.select().from(schema.transactions).where(eq(schema.transactions.memberId, args.id));
      if (txns.some(t => t.status === "issued")) throw new Error("This member has books issued. Return them before deleting.");
      await db.delete(schema.members).where(eq(schema.members.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listTransactions: defineAction({
    description: "Lists circulation transactions, optionally filtered by status.",
    request: z.object({ filter: z.enum(["all", "issued", "returned", "overdue"]).default("all") }),
    response: z.object({ transactions: z.array(txnOut), today: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [allBooks, allMembers, allTxns] = await Promise.all([
        db.select().from(schema.books), db.select().from(schema.members),
        db.select().from(schema.transactions).orderBy(desc(schema.transactions.id)),
      ]);
      const bookMap = new Map(allBooks.map(b => [b.id, b]));
      const memberMap = new Map(allMembers.map(m => [m.id, m]));
      const today = todayStr();
      let enriched = allTxns.map(t => {
        const isIssued = t.status === "issued";
        const end = isIssued ? today : (t.returnDate ?? today);
        const overdueDays = Math.max(0, diffDays(t.dueDate, end));
        return {
          id: t.id, bookId: t.bookId, bookTitle: bookMap.get(t.bookId)?.title ?? "Deleted book",
          memberId: t.memberId, memberName: memberMap.get(t.memberId)?.name ?? "Deleted member",
          memberRoll: memberMap.get(t.memberId)?.rollNo ?? "",
          issueDate: t.issueDate, dueDate: t.dueDate, returnDate: t.returnDate,
          fineAmount: t.fineAmount, liveFine: isIssued ? fineFor(t.dueDate, today) : t.fineAmount,
          overdueDays, status: t.status,
        };
      });
      if (args.filter === "issued") enriched = enriched.filter(t => t.status === "issued");
      if (args.filter === "returned") enriched = enriched.filter(t => t.status === "returned");
      if (args.filter === "overdue") enriched = enriched.filter(t => t.status === "issued" && t.overdueDays > 0);
      return { transactions: enriched, today };
    },
  }),

  issueBook: defineAction({
    description: "Issues a book to a member for 14 days.",
    request: z.object({
      bookId: z.number().int().positive(), memberId: z.number().int().positive(),
      issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    response: z.object({ id: z.number(), dueDate: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const bookRows = await db.select().from(schema.books).where(eq(schema.books.id, args.bookId));
      const book = bookRows[0];
      if (!book) throw new Error("Book not found.");
      const memberRows = await db.select().from(schema.members).where(eq(schema.members.id, args.memberId));
      if (!memberRows[0]) throw new Error("Member not found.");
      const issued = await db.select().from(schema.transactions).where(eq(schema.transactions.status, "issued"));
      const bookIssued = issued.filter(t => t.bookId === args.bookId).length;
      if (bookIssued >= book.totalCopies) throw new Error("No copy available — all copies of this book are issued.");
      const memberIssued = issued.filter(t => t.memberId === args.memberId).length;
      if (memberIssued >= 3) throw new Error("This member already has 3 books issued (maximum limit).");
      if (issued.some(t => t.bookId === args.bookId && t.memberId === args.memberId)) throw new Error("This member already has this book issued.");
      const dueDate = addDays(args.issueDate, 14);
      const r = await db.insert(schema.transactions).values({ bookId: args.bookId, memberId: args.memberId, issueDate: args.issueDate, dueDate, status: "issued", fineAmount: 0 }).returning({ id: schema.transactions.id });
      ctx.invalidateQueries();
      return { id: r[0]!.id, dueDate };
    },
  }),

  returnBook: defineAction({
    description: "Returns an issued book and freezes its fine at ₹1 per overdue day.",
    request: z.object({ transactionId: z.number().int().positive(), returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    response: z.object({ ok: z.literal(true), fineAmount: z.number(), overdueDays: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; fineAmount: number; overdueDays: number }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.transactions).where(eq(schema.transactions.id, args.transactionId));
      const t = rows[0];
      if (!t) throw new Error("Transaction not found.");
      if (t.status === "returned") throw new Error("This book is already returned.");
      const fine = fineFor(t.dueDate, args.returnDate);
      const overdueDays = Math.max(0, diffDays(t.dueDate, args.returnDate));
      await db.update(schema.transactions).set({ status: "returned", returnDate: args.returnDate, fineAmount: fine }).where(eq(schema.transactions.id, args.transactionId));
      ctx.invalidateQueries();
      return { ok: true, fineAmount: fine, overdueDays };
    },
  }),
} satisfies ActionsModule;
