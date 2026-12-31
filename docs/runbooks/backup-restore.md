# Backup and restore

| | Target | Measured |
|---|---|---|
| Work that can be lost (RPO) | 24 hours | A backup is made when the last one is older than 24 hours |
| Time to restore (RTO) | 30 minutes, with a person and the keys at hand | 0.6 s for 918 documents on the emulators. **Not yet measured on the real project** |

## How it works

- Once a day the API writes every record and account to one file: NDJSON, compressed, encrypted with AES-256-GCM. The key is derived from the current `KEK_*`.
- It then reads the file back, checks it, and keeps 7 daily, 4 weekly and 3 monthly files. Old ones are deleted.
- Temporary data (codes, sessions, locks, caches) is left out. Drug and code lists are only in a **full** backup, because `seed:drugs` can rebuild them.
- Passwords are not in the file: Firebase does not give them out through this route. After a full loss, people use "Forgot password" once.
- The files are stored in the same Firebase project. **Losing the project loses them too, so download one regularly** (below).

| Do this | How |
|---|---|
| See, make, test, download | Administrator page **System & backups** (downloading asks for the password again and is written to the audit log) |
| Make one from a computer | `npm run backup -w backend-api -- create --out=folder` (`--full` adds the drug lists) |
| List | `npm run backup -w backend-api -- list` |
| Check a file | `npm run backup -w backend-api -- verify --file=x.shbk` |
| Stop the daily backup | `BACKUP_DAILY=false` |

**Once a week:** (real use, on an encrypted disk of the operator) download the newest file to a disk outside the cloud. **Keep the keys (`KEK_*`, `BLIND_INDEX_KEY`) somewhere else**, in a password manager: a file without
them cannot be read, and a file beside them protects nothing.

## Restore

A restore is a command and not a button, so that nobody overwrites live records by mistake.

1. Stop writes: suspend the service on Render.
2. Put the keys of that time in `backend-api/.env`.
3. See what would change. Nothing is written: `npm run backup -w backend-api -- restore --file=x.shbk`
4. Put missing records back: add `--apply` and set `SEED_CONFIRM_PROJECT=<project id>`. Existing records stay as they are.
   `--overwrite` also resets changed records to the saved state. `--only=prescriptions,prescription_items` limits it.
5. Check: `/v1/ready` answers 200, *Audit log → check* is intact, one patient opens with readable notes.
6. Start the service. Repeat requests to erase data that were made after the backup.

For a lost project: create a new one, deploy rules and indexes, then steps 2 to 6 against it.

## Practise

`npm run backup:drill -w backend-api` runs on the local emulators only: it backs up, deletes everything, restores and compares every record, account and role, and checks the audit
chain. GitHub runs it every week and on each change to the backup code (`backup-drill.yml`). Try a restore into a spare project every three months and write down the date and time taken.

## With the paid Blaze plan

Add Google's own copies, which do not depend on our code:

- `gcloud firestore databases update --database='(default)' --enable-pitr` (7 days back, to the minute)
- `gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=5w`

Never keep a file of real data on a personal computer that is not encrypted.
