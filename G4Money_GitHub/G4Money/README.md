# G4Money | Remittances and recipient-directed investing

University of Central Florida · FIN 6777 · Group 4 capstone

G4Money explores a question for families sending money across borders. How can the recipient keep control over what goes toward immediate spending and what goes toward investing?

In the U.S.–India demo, a sender reviews a transfer and its estimated costs. The recipient sees the balance in local currency and can accept or decline an investment allocation. A transaction timeline and downloadable receipt show what each person approved.

**Educational prototype.** The customer flow uses simulated balances. Separate Wise sandbox and Alpaca paper-trading pilots exercise provider APIs. A simulated receipt connects the test stages. No real funds move between providers.

## Review the implementation

| Area | Source | What to look for |
| --- | --- | --- |
| Transaction model | [Model](lib/model.ts) · [Pricing](lib/pricing.ts) | Integer amounts, transfer states and illustrative fees |
| Recipient choice | [Recipient portal](lib/recipient-portal.ts) · [Tests](tests/recipient.test.ts) | Account isolation, consent and repeated requests |
| Audit trail | [Transfer trace](lib/transfer-trace.ts) · [PDF receipts](lib/receipt-pdf.ts) | Status changes and records of simulated transactions |
| Provider pilots | [Wise](lib/wise-sandbox.ts) · [Alpaca](lib/alpaca-sandbox.ts) · [Test cycle](lib/sandbox-cycle.ts) | Separate provider states and test approvals |
| Storage and APIs | [Migrations](drizzle) · [Routes](app/api) | Cloudflare D1 persistence and server-side actions |

The TypeScript application uses React and Vinext on Cloudflare Workers. Supabase handles email authentication.

## Run the unit tests

Use Node.js 24 from the project root. This suite runs without provider credentials or package installation.

```sh
npm test
```

All 148 unit tests passed on Node.js 24.24.0 for this snapshot. The application build, browser flows and external services require separate verification. See [setup instructions](SETUP.md) for dependencies and hosting. Use your own test accounts and keep credentials outside Git.

## Snapshot

This portfolio copy combines the independent starter, the October 20 source snapshot and updates 14–29. Deployment identifiers are placeholders. It does not contain a production database or the original commit history.
