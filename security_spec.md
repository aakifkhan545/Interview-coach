# Security Specification — PrepBench

## 1. Data Invariants
1. **Owner-Isolated Profiles**: A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`. Listing `/users` is strictly denied.
2. **Verified Session Ownership**: An `InterviewSession` at `/sessions/{sessionId}` must have `userId == request.auth.uid` on creation, cannot change `userId` or `createdAt`, and uses `request.time` for temporal integrity.
3. **Terminal Session Locking**: Once an `InterviewSession` transitions from `in_progress` to `completed`, all subsequent updates to that session are blocked.
4. **Master Gate & Parent Integrity for Attempts**: A `QuestionAttempt` at `/sessions/{sessionId}/attempts/{attemptId}` cannot exist without an existing parent `/sessions/{sessionId}` owned by `request.auth.uid`, and its `sessionId` and `userId` fields are immutable.
5. **Follow-Up Single-Transition Locking**: A `QuestionAttempt` is created in `evaluated` state and may transition once to `follow_up_completed` updating only follow-up fields and `updatedAt`. Once `follow_up_completed`, no further updates are permitted.
6. **Strict Schema & Size Bounds**: Every document enforces exact keys (`hasAll` + `hasOnly`), type checks, enum checks, bounded arrays, and string length limits to block shadow fields and resource exhaustion.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Email Write**: Creating `/sessions/s1` when `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Session Create**: Creating `/sessions/s2` with `userId: "victim_uid"` while signed in as `attacker_uid` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: Creating `/users/attacker_uid` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Client Timestamp Forgery**: Creating `/sessions/s3` with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Reading or creating `/sessions/invalid$id..with..chars` or a 500-char ID -> `PERMISSION_DENIED`.
6. **Terminal State Bypass on Session**: Updating `/sessions/completed_s1` after `status == "completed"` -> `PERMISSION_DENIED`.
7. **Orphaned Attempt Injection**: Creating `/sessions/nonexistent_session/attempts/a1` -> `PERMISSION_DENIED`.
8. **Cross-Tenant Attempt Creation**: Creating `/sessions/victim_session/attempts/a2` as `attacker_uid` -> `PERMISSION_DENIED`.
9. **Parent Mismatch**: Creating `/sessions/s1/attempts/a3` with `sessionId: "different_session"` -> `PERMISSION_DENIED`.
10. **Unbounded Array / Payload Poisoning**: Creating an attempt with `hints` containing 25 strings or `userAnswer` > 10,000 chars -> `PERMISSION_DENIED`.
11. **Rubric Type/Range Tampering**: Creating an attempt with `rubric.technicalAccuracy: 999` or an extra key `rubric.bonus: 50` -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: Executing `collection(db, "sessions")` without `where("userId", "==", request.auth.uid)` -> `PERMISSION_DENIED`.
