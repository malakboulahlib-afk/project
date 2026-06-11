# RAHA Backend

This workspace now includes a small MySQL-backed auth backend for the RAHA pages.

## What it does

- Creates real users in MySQL during signup
- Hashes passwords with bcrypt
- Logs users in with an HTTP-only JWT cookie
- Saves patient, therapist, and admin onboarding data to the database
- Loads the logged-in user on dashboard pages and personalizes the UI

## Setup

1. Import `schema.sql` into MySQL.
2. Install dependencies:

```bash
npm install
```

3. Copy `.env.example` to `.env` and set your MySQL credentials.
4. Start the server:

```bash
npm start
```

5. Open the app through:

```bash
http://localhost:3000/signup.html
```

## Notes

- New signups are stored in `users` and then sent to the appropriate onboarding page.
- After onboarding, each user returns to their role-specific dashboard.
- Seeded demo passwords in `schema.sql` are placeholders. New accounts created through the backend are properly hashed.