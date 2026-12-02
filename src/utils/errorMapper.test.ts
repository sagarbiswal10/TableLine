import test from 'node:test';
import assert from 'node:assert/strict';
import { mapFirebaseError } from './errorMapper';

test('mapFirebaseError translates common Firebase auth errors without exposing raw SDK text', () => {
  const wrongCred = mapFirebaseError({ code: 'auth/invalid-credential', message: 'Firebase: Error (auth/invalid-credential).' });
  assert.equal(wrongCred.title, 'Invalid credentials');
  assert.ok(!wrongCred.message.includes('Firebase:'));

  const disabled = mapFirebaseError({ code: 'auth/operation-not-allowed' });
  assert.equal(disabled.title, 'Sign-in method not enabled');
  assert.ok(disabled.message.includes('Google'));
});

test('mapFirebaseError handles structured FirestoreErrorInfo JSON safely', () => {
  const structured = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'get',
      path: 'restaurants/abc',
      authInfo: {},
    })
  );
  const mapped = mapFirebaseError(structured);
  assert.equal(mapped.code, 'permission-denied');
  assert.equal(mapped.title, 'Access restricted');
});

test('mapFirebaseError falls back gracefully for unknown errors', () => {
  const mapped = mapFirebaseError(new Error('weird internal trace'), 'Custom fallback');
  assert.equal(mapped.code, 'unknown');
  assert.equal(mapped.message, 'Custom fallback');
});
