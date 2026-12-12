## Install and run checks

Node.js 22.13+ and pnpm 11.25 are specified by package.json. From this directory:

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm test:auth
```

`pnpm test:auth` runs the built Worker with mocked outbound authentication and isolated D1. It checks verified sign-in, profile ownership, separate sender ledgers, recipient access, logout revocation, invalid codes and forged platform headers. It does not send email or contact real users. Browser UI QA was unavailable in the preparation environment.

## Configure Supabase

1. Create or select a project in your own Supabase organization.
2. Enable email authentication and require email confirmation.
3. Configure the **Magic Link** email template to show a six-digit code:

```html
<h2>Your G4 Money sign-in code</h2>
<p>Enter this code on the G4 Money sign-in page: {{ .Token }}</p>
<p>If you did not request this code, ignore this email.</p>
```

4. Set email OTP length to six digits. Configure expiration and rate limits. This version expects six-digit codes and uses provider verification; it never manufactures codes or authenticates by email alone.
5. Configure custom SMTP to send to teammates who are not project organization members. Supabase's default sender restricts delivery to organization team addresses and is not intended for production email delivery. Configure a verified sending domain with your mail provider.
6. Set the Site URL to your eventual HTTPS Worker/custom-domain URL. This edition uses a code entry flow and does not need an email callback URL.
7. Obtain the project URL and publishable key (or the legacy anon key). **Do not use a service-role or admin secret in this application.**

Supabase is used only for authentication. Financial ledgers, profiles and G4 sessions use your D1 database; this does not duplicate their data into Supabase Postgres.

## Configure your Cloudflare account

Use your own account, not the prior Sites account. If you already have a database or Worker with the same name, choose a distinct name instead of replacing it.

```sh
pnpm exec wrangler login
pnpm exec wrangler d1 create g4-money
```

Copy the real returned database ID into `wrangler.jsonc`. Set `vars.SUPABASE_URL` to your project URL. Then add secrets with interactive input:

```sh
pnpm exec wrangler secret put SUPABASE_PUBLISHABLE_KEY --config wrangler.jsonc
pnpm exec wrangler secret put SESSION_ENCRYPTION_KEY --config wrangler.jsonc
```

SESSION_ENCRYPTION_KEY must be a base64-encoded 32-byte random key. Generate it in a password manager or locally and enter it into the secret prompt. Keep it in your secret store; losing or rotating it invalidates existing app sessions. Never paste it into ChatGPT or commit it.

The first deployment may ask permission to create the Worker while adding secrets. Finish that CLI setup, then publish the complete app:

```sh
pnpm deploy
```

The deployment helper validates configuration, applies D1 migrations, builds and deploys the built Worker. Cloudflare prints your actual URL. Do not claim that a URL is deployed before this succeeds.

After first sign-up, find **your own verified Supabase user ID** in the Supabase dashboard and set `vars.G4_OWNER_ACCOUNT_ID` to that ID, then redeploy. Never assign it from a name, email typed into a form, or a user-controlled profile field. Without a configured owner ID, founder-only actions remain disabled.

Add your domain in Cloudflare Workers settings if desired. Domain purchase and paid hosting plans are separate choices; no paid plan or domain was activated in this preparation.

## Account switching and profiles

`/login` offers sign-in and create-profile modes. Registration collects name, country and sender/recipient account type, then verifies the emailed code. Each immutable auth user gets a separate profile. Name and country can be edited at `/profile`.

**Use a different account** posts to `/api/auth/logout`, removes the server session, clears the secure cookie and opens `/login`. A revoked cookie cannot access the previous ledger even if replayed. Other people's sessions remain active. No ChatGPT account selection is involved.

Sessions last up to one hour, capped by the provider token expiry. This initial edition deliberately does not retain refresh tokens; users sign in again after expiry. A future extension can add provider refresh with encrypted storage and concurrent-refresh controls. Do not silently extend an expired session.

Sender and recipient permissions stay server enforced. A recipient profile can exist before it is linked; it shows an awaiting-link state. The sender adds the recipient's verified email in Recipient accounts. That recipient sees only their mapped incoming transfers and approves only their allocations. This version supports one active sender-recipient link per email, matching the original prototype.

