import assert from 'node:assert/strict';
import test from 'node:test';
import { validateOfflineDraftEnvelope, assertOfflineDraftOwner } from '../src/lib/offline-draft-envelope.ts';
const userId = '123e4567-e89b-42d3-a456-426614174000';
const projectId = '123e4567-e89b-42d3-a456-426614174001';
const draft = { id: '123e4567-e89b-42d3-a456-426614174002', userId, projectId, kind: 'inspection-note', createdAt: '2026-11-20T08:00:00Z', payloadRef: 'drafts/note-1' };
test('accepts well-scoped provisional draft', () => assert.deepEqual(validateOfflineDraftEnvelope(draft), draft));
test('rejects unapproved offline actions', () => assert.throws(() => validateOfflineDraftEnvelope({...draft, kind:'inspection-approval'})));
test('rejects unexpected fields and malformed IDs', () => {
  assert.throws(() => validateOfflineDraftEnvelope({...draft, approved:true}));
  assert.throws(() => validateOfflineDraftEnvelope({...draft, userId:'someone'}));
});
test('rejects absolute paths and path traversal', () => {
  for (const payloadRef of ['/tmp/file','drafts/../secret','']) assert.throws(() => validateOfflineDraftEnvelope({...draft, payloadRef}));
});
test('rejects malformed timestamps', () => assert.throws(() => validateOfflineDraftEnvelope({...draft, createdAt:'yesterday'})));
test('blocks cross-user and cross-project replay', () => {
  const valid = validateOfflineDraftEnvelope(draft);
  assert.doesNotThrow(() => assertOfflineDraftOwner(valid,userId,projectId));
  assert.throws(() => assertOfflineDraftOwner(valid,projectId,projectId));
  assert.throws(() => assertOfflineDraftOwner(valid,userId,userId));
});

test('rejects rolled-over calendar dates and accepts valid fractional timestamps', () => {
  for (const createdAt of ['2026-02-30T08:00:00Z', '2026-11-31T08:00:00Z', '2026-11-20T24:00:00Z'])
    assert.throws(() => validateOfflineDraftEnvelope({...draft, createdAt}));
  for (const createdAt of ['2024-02-29T08:00:00Z', '2026-11-20T08:00:00.1Z', '2026-11-20T08:00:00.123Z'])
    assert.equal(validateOfflineDraftEnvelope({...draft, createdAt}).createdAt, createdAt);
});
test('rejects ambiguous local path aliases', () => {
  for (const payloadRef of ['drafts//note', 'drafts/./note', 'drafts/note/', '.'])
    assert.throws(() => validateOfflineDraftEnvelope({...draft, payloadRef}));
});
test('validated envelope is detached from caller-owned record', () => {
  const input = {...draft};
  const validated = validateOfflineDraftEnvelope(input);
  input.userId = projectId;
  input.payloadRef = '../secret';
  assert.deepEqual(validated, draft);
  assert.doesNotThrow(() => assertOfflineDraftOwner(validated,userId,projectId));
});
