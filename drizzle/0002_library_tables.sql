DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  isbn TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General',
  publisher TEXT NOT NULL DEFAULT '',
  edition_year INTEGER,
  total_copies INTEGER NOT NULL DEFAULT 1,
  shelf TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  roll_no TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT 'CSE',
  member_type TEXT NOT NULL DEFAULT 'Student',
  phone TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  return_date TEXT,
  fine_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'issued',
  created_at INTEGER NOT NULL
);
