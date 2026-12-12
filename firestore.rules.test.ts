/**
 * Firestore Security Rules Verification Spec (Dirty Dozen Adversarial Suite)
 * Matches firebase-blueprint.json & firestore.rules invariants.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read',
    operation: 'get',
    path: '/posts/post_1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Create',
    operation: 'create',
    path: '/posts/post_1',
    auth: { uid: 'user_a', email_verified: false },
    payload: { ownerId: 'user_a', title: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create',
    operation: 'create',
    path: '/posts/post_2',
    auth: { uid: 'attacker', email_verified: true },
    payload: { ownerId: 'victim', title: 'Hijack' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    operation: 'create',
    path: '/posts/post_3',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Normal', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Path ID Poisoning',
    operation: 'create',
    path: '/posts/' + 'a'.repeat(200),
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Long ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-Tenant List Scraping',
    operation: 'list',
    path: '/campaigns',
    auth: { uid: 'attacker', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Owner Takeover Update',
    operation: 'update',
    path: '/campaigns/camp_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/posts/post_4',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Terminal State Violation on Archived Post',
    operation: 'update',
    path: '/posts/archived_post',
    auth: { uid: 'user_a', email_verified: true },
    payload: { status: 'draft' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal State Violation on Completed Campaign',
    operation: 'update',
    path: '/campaigns/completed_camp',
    auth: { uid: 'user_a', email_verified: true },
    payload: { dailyBudget: 500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning on Campaign Budget',
    operation: 'update',
    path: '/campaigns/camp_1',
    auth: { uid: 'user_a', email_verified: true },
    payload: { dailyBudget: -100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Disallowed Channel Injection',
    operation: 'create',
    path: '/posts/post_5',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', channels: ['instagram', 'invalid_network'] },
    expected: 'PERMISSION_DENIED',
  },
];
