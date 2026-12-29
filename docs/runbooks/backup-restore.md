# Backup and restore

**State today: there is no automatic backup.** The project is on the free Firebase plan, which has neither scheduled backups nor point-in-time recovery.
Real data needs the Blaze plan.

**Set up (Blaze)**

1. Point-in-time recovery: `gcloud firestore databases update --database='(default)' --enable-pitr` (7 days back, to the minute).
2. Daily backup: `gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=5w`.
3. Keep the encryption keys **somewhere else**, in a password manager or vault. A backup without its `KEK_*` cannot be read, and a backup beside its keys
   protects nothing.

**Restore**

1. Restore into a **new** database, never over the live one:
   `gcloud firestore databases restore --source-backup=<name> --destination-database=restored`.
2. Point a test copy of the API at it, with the keys of that time.
3. Check: `/v1/ready`; the audit chain is intact; one patient opens with readable notes.
4. Only then move the live service. Requests to erase data made after the backup date must be repeated.

Practise once every three months and write down the date and how long it took. Never copy real data to a personal computer.
