import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inventoryOwnerApprovedDocuments } from './source-inventory.mjs';

test('inventories source paths without exposing document bodies', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'odcp-source-'));
  const directory = path.join(root, 'approved');
  fs.mkdirSync(directory);
  fs.writeFileSync(path.join(directory, 'README.md'), 'index');
  fs.writeFileSync(path.join(directory, '04-product.md'), 'private content must not be returned');
  fs.writeFileSync(path.join(directory, '12-financials-funding.md'), 'confidential numbers');
  try {
    const result = inventoryOwnerApprovedDocuments({ root, directory: 'approved' });
    assert.equal(result.authority, 'OWNER_APPROVED_INVESTOR_CONTENT');
    assert.deepEqual(result.documents, [
      { path: 'approved/04-product.md', visibility: 'owner-approved-content' },
      { path: 'approved/12-financials-funding.md', visibility: 'internal-only-draft' },
      { path: 'approved/README.md', visibility: 'owner-approved-content' },
    ]);
    assert.equal(JSON.stringify(result).includes('confidential numbers'), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fails closed when the primary source directory or its README is missing', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'odcp-source-'));
  try {
    assert.throws(() => inventoryOwnerApprovedDocuments({ root, directory: 'missing' }), /directory is missing/);
    fs.mkdirSync(path.join(root, 'present'));
    assert.throws(() => inventoryOwnerApprovedDocuments({ root, directory: 'present' }), /README is missing/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
