import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const books = sqliteTable("books", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  author: text("author").notNull(),
  isbn: text("isbn").notNull().default(""),
  category: text("category").notNull().default("General"),
  publisher: text("publisher").notNull().default(""),
  editionYear: integer("edition_year"),
  totalCopies: integer("total_copies").notNull().default(1),
  shelf: text("shelf").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  rollNo: text("roll_no").notNull(),
  branch: text("branch").notNull().default("CSE"),
  memberType: text("member_type", { enum: ["Student", "Faculty"] }).notNull().default("Student"),
  phone: text("phone").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const transactions = sqliteTable("transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  bookId: integer("book_id").notNull(),
  memberId: integer("member_id").notNull(),
  issueDate: text("issue_date").notNull(), // YYYY-MM-DD
  dueDate: text("due_date").notNull(), // YYYY-MM-DD
  returnDate: text("return_date"), // YYYY-MM-DD or null
  fineAmount: integer("fine_amount").notNull().default(0),
  status: text("status", { enum: ["issued", "returned"] }).notNull().default("issued"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
