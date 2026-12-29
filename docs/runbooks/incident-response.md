# When something goes wrong

Write down the time and every step. Do not delete logs.

| Sign | First steps |
|---|---|
| Stolen account | Administrator → Users → suspend (ends its sessions). Audit log: what did it open? Patients revoke grants if it was a doctor |
| Stolen phone or laptop | The owner signs out (ends every session) and removes the passkey or device |
| A key or password became public | Change it at once (`key-rotation.md`), then look for use since the leak. Deleting the commit is not enough |
| The audit chain reports a break | Stop writes (suspend the Render service), take a copy of Firestore, note the first broken entry, find who has Google Cloud access |
| Many failed searches or share codes | Security flags and `EMERGENCY_IDENTIFY_FAILED` in the audit log; suspend the account; limits already slow it down |
| A forged prescription | The pharmacist refuses and reports it; the flag appears under Security flags; tell the doctor named on it |
| Wrong safety alert, or a missing one | Tell the medical lead; correct the table in `src/ai/datasets`; add a test for that pair |
| The AI provider is down or answers badly | Nothing breaks: local answers take over. Remove `GEMINI_API_KEYS` and `GROQ_API_KEY` to switch it off |
| `/v1/ready` answers 503 | It names what is missing: `db`, `redis` or a key name |

**If personal data may have leaked**, the legal clock starts when you know: the PDPC within 72 hours, then the people affected within 3 working days. Follow
`../COMPLIANCE_AND_LICENSING.md` section 7.

Afterwards: a written review within 14 days with the cause, the fix and a test that would have caught it.
