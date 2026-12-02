import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RestaurantTable } from '../types/models';
import {
  buildTableQrUrl,
  computeTableStats,
  filterTables,
  formatTableNumberRanges,
  generateSecureQrToken,
  hasDuplicateTableNumber,
  isValidQrTokenFormat,
  planBulkTableRange,
  resolvePublicBaseUrl,
  validateTableNumber,
} from './tableUtils';

describe('tableUtils', () => {
  it('generates opaque, cryptographically random, unique QR tokens', () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      const token = generateSecureQrToken();
      assert.equal(token.length, 24);
      assert.equal(isValidQrTokenFormat(token), true);
      assert.equal(tokens.has(token), false);
      tokens.add(token);
    }
    assert.equal(isValidQrTokenFormat('table-1'), false);
    assert.equal(isValidQrTokenFormat('short'), false);
  });

  it('resolves public VITE_APP_URL and never emits localhost, 127.0.0.1, or API URLs for QR codes', () => {
    const prod = resolvePublicBaseUrl('https://menu.example.com/', 'http://localhost:5173');
    assert.equal(prod.baseUrl, 'https://menu.example.com');
    assert.equal(prod.source, 'env');
    assert.equal(prod.isLocalFallback, false);
    assert.equal(prod.isConfigured, true);
    assert.equal(prod.rejectedEnvUrl, null);

    // Misconfigured localhost VITE_APP_URL is rejected; public deployed origin is used instead
    const localEnvOnPublicHost = resolvePublicBaseUrl(
      'http://localhost:5173',
      'https://deployed-restaurant.example.com/'
    );
    assert.equal(localEnvOnPublicHost.baseUrl, 'https://deployed-restaurant.example.com');
    assert.equal(localEnvOnPublicHost.source, 'origin');
    assert.equal(localEnvOnPublicHost.isConfigured, true);
    assert.equal(localEnvOnPublicHost.rejectedEnvUrl, 'http://localhost:5173');

    // Both unset/local -> never returns localhost or 127.0.0.1
    const localOnly = resolvePublicBaseUrl('', 'http://localhost:5173/');
    assert.equal(localOnly.baseUrl, '');
    assert.equal(localOnly.source, 'unconfigured');
    assert.equal(localOnly.isConfigured, false);
    assert.equal(localOnly.isLocalFallback, true);

    const loopbackEnv = resolvePublicBaseUrl('http://127.0.0.1:3000', 'http://localhost:3000');
    assert.equal(loopbackEnv.baseUrl, '');
    assert.equal(loopbackEnv.isConfigured, false);
    assert.equal(loopbackEnv.rejectedEnvUrl, 'http://127.0.0.1:3000');

    // Gemini and Firebase API URLs must never be used as QR base URLs
    const geminiApi = resolvePublicBaseUrl('https://generativelanguage.googleapis.com', '');
    assert.equal(geminiApi.baseUrl, '');
    assert.equal(geminiApi.isConfigured, false);

    const firebaseApi = resolvePublicBaseUrl('https://firestore.googleapis.com', '');
    assert.equal(firebaseApi.baseUrl, '');
    assert.equal(firebaseApi.isConfigured, false);

    const url = buildTableQrUrl('the-food-corner', 'AbCdEf1234567890GhIjKlMn', prod.baseUrl);
    assert.equal(
      url,
      'https://menu.example.com/menu/the-food-corner?table=AbCdEf1234567890GhIjKlMn'
    );

    // buildTableQrUrl must refuse localhost/127.0.0.1 or empty base URLs
    assert.equal(
      buildTableQrUrl('the-food-corner', 'AbCdEf1234567890GhIjKlMn', 'http://localhost:5173'),
      ''
    );
    assert.equal(
      buildTableQrUrl('the-food-corner', 'AbCdEf1234567890GhIjKlMn', 'http://127.0.0.1:3000'),
      ''
    );
    assert.equal(buildTableQrUrl('the-food-corner', 'AbCdEf1234567890GhIjKlMn', ''), '');
  });

  it('validates table numbers and prevents duplicates', () => {
    assert.equal(validateTableNumber('7').valid, true);
    assert.equal(validateTableNumber('7').value, 7);
    assert.equal(validateTableNumber('0').valid, false);
    assert.equal(validateTableNumber('7.5').valid, false);
    assert.equal(validateTableNumber('abc').valid, false);

    const existing = [
      { id: 't1', tableNumber: 1 },
      { id: 't7', tableNumber: 7 },
    ];
    assert.equal(hasDuplicateTableNumber(existing, 7), true);
    assert.equal(hasDuplicateTableNumber(existing, 7, 't7'), false);
    assert.equal(hasDuplicateTableNumber(existing, 8), false);
  });

  it('plans bulk table ranges and formats partial conflict messages gracefully', () => {
    assert.equal(formatTableNumberRanges([1, 2, 3, 4, 5]), '1–5');
    assert.equal(formatTableNumberRanges([1, 2, 3, 7, 9, 10]), '1–3, 7, 9–10');

    const existing = Array.from({ length: 15 }, (_, idx) => idx + 1); // 1..15
    const plan = planBulkTableRange(1, 20, existing);
    assert.equal(plan.valid, true);
    assert.deepEqual(plan.toCreate, [16, 17, 18, 19, 20]);
    assert.equal(plan.conflicts.length, 15);
    assert.equal(plan.conflictMessage, 'Tables 1–15 already exist.');

    const singleConflict = planBulkTableRange(5, 8, [7]);
    assert.equal(singleConflict.conflictMessage, 'Table 7 already exists.');
    assert.deepEqual(singleConflict.toCreate, [5, 6, 8]);

    const invalidOrder = planBulkTableRange(10, 5, []);
    assert.equal(invalidOrder.valid, false);
  });

  it('filters tables by status/search and computes accurate dashboard stats', () => {
    const sampleTables: RestaurantTable[] = [
      {
        id: 't1',
        restaurantId: 'rest-1',
        tableNumber: 7,
        tableName: 'Window Table',
        qrToken: 'AbCdEf1234567890GhIjKlMn',
        isActive: true,
        createdAt: null,
        updatedAt: null,
      },
      {
        id: 't2',
        restaurantId: 'rest-1',
        tableNumber: 2,
        tableName: 'Patio',
        qrToken: 'ZyXwVu0987654321TsRqPoNm',
        isActive: false,
        createdAt: null,
        updatedAt: null,
      },
    ];

    assert.equal(filterTables(sampleTables, 'window', 'all').length, 1);
    assert.equal(filterTables(sampleTables, 'table 7', 'active').length, 1);
    assert.equal(filterTables(sampleTables, '', 'inactive')[0].tableNumber, 2);
    assert.deepEqual(
      filterTables(sampleTables, '', 'all').map((t) => t.tableNumber),
      [2, 7]
    );

    const stats = computeTableStats(sampleTables);
    assert.deepEqual(stats, {
      totalTables: 2,
      activeTables: 1,
      inactiveTables: 1,
      qrsGenerated: 2,
    });
  });
});
