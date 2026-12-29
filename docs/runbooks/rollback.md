# Roll back

1. **API:** Render → service → *Deploys* → the last good one → *Rollback*. Turn off auto-deploy until the fix is merged.
2. **Web:** Vercel → *Deployments* → the last good one → *Promote to Production*.
3. **Flutter web:** Firebase console → Hosting → release history → *Rollback*.
4. **Firestore rules:** restore the earlier file from git, then `npx firebase-tools deploy --only firestore:rules`.
5. Check `GET /v1/ready`, then the audit chain.

**Data does not roll back with the code.** Do not undo a change of encryption or signing keys: the older code still reads `KEK_K<n>`, so keep every key in
place. Never edit or delete entries in `system_logs`; the chain would report tampering.
