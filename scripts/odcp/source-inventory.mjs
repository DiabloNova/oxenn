import fs from 'node:fs';
import path from 'node:path';

export const OWNER_APPROVED_SOURCE_DIRECTORY = 'docs/investor_pitchdeck/investor_content';
const INTERNAL_DRAFTS = new Set([
  '12-financials-funding.md',
  '13-funding-request-calculation.md',
  '14-investment-and-funding-request.md',
]);

export function inventoryOwnerApprovedDocuments({
  root = process.cwd(),
  directory = OWNER_APPROVED_SOURCE_DIRECTORY,
} = {}) {
  const absoluteDirectory = path.resolve(root, directory);
  if (!fs.existsSync(absoluteDirectory) || !fs.statSync(absoluteDirectory).isDirectory()) {
    throw new Error(`Primary owner-approved source directory is missing: ${directory}`);
  }
  if (!fs.existsSync(path.join(absoluteDirectory, 'README.md'))) {
    throw new Error(`Source directory README is missing: ${directory}/README.md`);
  }

  const documents = fs.readdirSync(absoluteDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'))
    .map((entry) => ({
      path: `${directory}/${entry.name}`,
      visibility: INTERNAL_DRAFTS.has(entry.name) ? 'internal-only-draft' : 'owner-approved-content',
    }))
    .sort((a, b) => a.path.localeCompare(b.path));

  return {
    authority: 'OWNER_APPROVED_INVESTOR_CONTENT',
    directory,
    documents,
  };
}
