# Supabase (PostgreSQL) Integration

## 1) Create Supabase project
- Open https://supabase.com
- Create a new project
- Wait until database is ready

## 2) Create tables + policies
- Open `SQL Editor` in Supabase dashboard
- Run the SQL in `supabase_schema.sql`
- After sign-up, promote your admin user:
  - `update public.profiles set is_admin = true where email = 'your-email@example.com';`

## 3) Get project credentials
- Open `Project Settings` -> `API`
- Copy:
  - `Project URL`
  - `anon public` key

## 4) Add credentials in `index.html`
Update these meta tags in the `<head>`:

```html
<meta name="supabase-url" content="https://YOUR_PROJECT_ID.supabase.co">
<meta name="supabase-anon-key" content="YOUR_SUPABASE_ANON_KEY">
```

## 5) Auth setting
- In `Authentication` -> `Providers` -> `Email`
- Enable Email provider
- For easiest testing, turn OFF email confirmation

## 6) Deploy
Use your current Vercel deploy command:

```powershell
npx.cmd vercel --prod --yes
```

## Notes
- If Supabase keys are missing, app auto-falls back to local storage mode.
- App collection mapping:
  - `users` -> `profiles`
  - `analyses` -> `analyses`
  - `reviews` -> `reviews`
  - `payments` -> `payments`
  - `loans` -> `loans`
  - `rates` -> `rates`
