# EsportBos Firestore Security Specification

## 1. Data Invariants
1. **Profiles (`/profiles/{userId}`)**: Document ID must match `request.auth.uid`; PII (`email`) is only readable by the profile owner. Initial balances (`diamonds`, `gold`, `currency`) must start at `0` on creation and **cannot be modified by clients** on update (authoritative balances live on the backend).
2. **Teams (`/teams/{teamId}`)**: Every team must belong to an existing authenticated user (`user_id == request.auth.uid`).
3. **Players (`/players/{playerId}`)**: Players in a team belong to a valid `team_id`; free-agent players (`team_id == null`) can be queried in the transfer market by signed-in users and claimed by a team owner.
4. **Matches (`/matches/{matchId}`)**: Match logs reference `user_id == request.auth.uid` on creation; finished matches are immutable.
5. **Team Tactics (`/team_tactics/{teamId}`)**: Only the owner of `teamId` can read/write tactics.
6. **Predictions (`/predictions/{predictionId}`)**: Only the prediction creator (`user_id == request.auth.uid`) can create/update their prediction.
7. **Transactions (`/transactions/{transactionId}`)**: Only `user_id == request.auth.uid` can read/create their transactions; completed transactions cannot be reverted.
8. **Transfers (`/transfers/{transferId}`)**: Readable by signed-in users for dashboard transfer feed; writable only with `user_id == request.auth.uid`.
9. **Ledger (`/ledger/{ledgerId}`)**: Append-only server financial ledger (`waktu`, `akun`, `jenis_transaksi`, `jumlah`, `saldo_sebelum`, `saldo_sesudah`). Client `create` is forbidden; `update` and `delete` are restricted strictly to the 3 verified Admin emails (`isAdmin()`).
10. **Withdraw Queue (`/withdraw_queue/{withdrawId}`)**: Server-managed queue; readable by owner or verified Admin; `create` is forbidden for clients; `update` and `delete` are restricted strictly to the 3 verified Admin emails (`isAdmin()`).
11. **Admin Allowlist (`isAdmin()`)**: Strictly restricted to verified Firebase Auth tokens matching `muhammadgazali75@gmail.com`, `angriyani1977@gmail.com`, or `m.gazali1975@gmail.com` (`email_verified == true`).
12. **Device Locks (`/device_locks/{deviceId}`)**: PII-free 1 Device = 1 Account registry (`device_id`, `owner_uid`, `team_name`, `created_at`). Single-document `get` allowed for pre-register check; `list`, `update`, `delete` restricted to `isAdmin()`; `create` allowed once by authenticated `owner_uid == request.auth.uid`.
13. **Multi-Account Logs (`/multi_account_logs/{logId}`)**: Audit logs created when an account logs in on a device already owned by another account. `create` requires `account_uid == request.auth.uid`; `get`, `list`, `update`, `delete` restricted strictly to `isAdmin()`.
14. **Admin Flag Protection (`is_blocked`, `is_test`)**: Clients cannot set `is_blocked: true` or `is_test: true` on profile creation or update; only verified Admins (`isAdmin()`) can toggle them.
15. **Live Leaderboard (`/leaderboard_scores/{entryId}`)**: PII-free public standings (`uid`, `username`, `team_name`, `daily_key`, `daily_score`, `weekly_key`, `weekly_score`, `all_time_score`). Only owner (`entryId == request.auth.uid`) can create/update their own document, and score increments per update are strictly capped (`<= 1000` points) to prevent client-side rank spoofing.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/profiles/{uid}`
2. Cross-user write on `/profiles/{otherUid}`
3. Profile creation with mismatched `id != request.auth.uid` or non-zero starter balances (`diamonds: 9999`)
4. Client-side balance tampering on `/profiles/{uid}` (`updateDoc` modifying `diamonds`, `gold`, or `currency`)
5. Shadow field injection on `/profiles/{uid}` (`isAdmin: true`, `is_blocked: false`, `is_test: true`)
6. Oversized string (> 1KB) on `/profiles/{uid}.username` or document ID
7. Cross-user team creation with `user_id != request.auth.uid`
8. Modifying `user_id` on an existing `/teams/{teamId}`
9. Modifying another user's `/team_tactics/{otherTeamId}`
10. Creating a transaction with another user's `user_id` or re-opening a `completed` transaction back to `pending`
11. Reading another user's private `/transactions/{txId}`, `/ledger/{ledgerId}`, or `/multi_account_logs/{logId}`
12. Listing `/device_locks` or overwriting an existing `/device_locks/{deviceId}` owned by another user from a client SDK
13. Writing another user's `/leaderboard_scores/{otherUid}` or inflating `all_time_score` beyond the per-match cap (`+999999`)
