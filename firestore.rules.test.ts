/**
 * Security test suite specification verifying the "Dirty Dozen" adversarial payloads
 * against PrepBench Firestore security rules.
 *
 * Designed for execution with @firebase/rules-unit-testing against the Firestore Emulator.
 */
export const DIRTY_DOZEN_CASES = [
  {
    name: '01. Unverified Email Write Rejected',
    collection: 'sessions',
    operation: 'create',
    auth: { uid: 'u1', email_verified: false },
    payload: { userId: 'u1', status: 'in_progress' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Identity Spoofing on Session Create Rejected',
    collection: 'sessions',
    operation: 'create',
    auth: { uid: 'attacker', email_verified: true },
    payload: { userId: 'victim', status: 'in_progress' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Shadow Field Injection (isAdmin) Rejected',
    collection: 'users',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: {
      userId: 'u1',
      displayName: 'Alex',
      targetRole: 'Backend Engineer',
      targetLevel: 'Senior',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Client Timestamp Forgery Rejected',
    collection: 'sessions',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { userId: 'u1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Path Variable ID Poisoning Rejected',
    collection: 'sessions',
    docId: 'bad$id/../../../etc',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Terminal State Update on Completed Session Rejected',
    collection: 'sessions',
    operation: 'update',
    auth: { uid: 'u1', email_verified: true },
    existingStatus: 'completed',
    payload: { averageScore: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Orphaned Attempt Creation Rejected',
    collection: 'sessions/missing_session/attempts',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Cross-Tenant Attempt Creation Rejected',
    collection: 'sessions/victim_session/attempts',
    operation: 'create',
    auth: { uid: 'attacker', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Parent Session ID Mismatch Rejected',
    collection: 'sessions/s1/attempts',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { sessionId: 'other_session' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Oversized Payload / Unbounded Array Rejected',
    collection: 'sessions/s1/attempts',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { hints: Array.from({ length: 12 }, (_, i) => `Hint ${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Rubric Range & Extra Key Tampering Rejected',
    collection: 'sessions/s1/attempts',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: {
      rubric: {
        technicalAccuracy: 150,
        clarityAndStructure: 80,
        depthAndEdgeCases: 80,
        communication: 80,
        bonus: 10,
      },
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unscoped Blanket Collection List Rejected',
    collection: 'sessions',
    operation: 'list',
    auth: { uid: 'u1', email_verified: true },
    query: 'collection(db, "sessions") // missing where userId == uid',
    expected: 'PERMISSION_DENIED',
  },
] as const;
