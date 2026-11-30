# Library Management System

Mini project for B.Tech Computer Science and Engineering (3rd Semester),
subject **BCC351 — Internship Assessment / Mini Project**, Dr. A.P.J. Abdul Kalam
Technical University (AKTU).

**Goel Institute of Technology and Management, Lucknow**

## Presented by

- Abhi Yadav — Roll No. 2503600100006
- Ankul Rajbhar — Roll No. 2503600100039
- Ankit Yadav — Roll No. 2503600100038
- Abhishek Tripathi

**Guided by:** Kamal Nayan Tiwari

## What it does

A web app to run a college library:

- **Books** — catalogue with search, add books, availability status, and a
  QR-style code for every book (e.g. `LIB-0001`)
- **Members** — register library members
- **Issue / Return** — issue a book (due date is set automatically to +14 days);
  on return the fine is calculated and frozen
- **Fine rule** — ₹1 per day after the 14-day due date
- **Dashboard** — total books, members, issued books, overdue books, and
  total fines

## Tech stack

- React 19 + TypeScript (client in `client/src/`)
- Bun runtime, server actions in `server/src/actions.ts`
- Drizzle ORM + SQLite — schema in `server/src/schema.ts`,
  migrations in `drizzle/`

## Run it

```bash
bun install
bun run build
```

> Note: this project was built on the Muse space runtime. The
> `@hatch/space-sdk` dependency is provided by that runtime
> (`file:` path in `package.json`), so a plain clone needs the same
> runtime (or the SDK dependency replaced) to run end to end.
