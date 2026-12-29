import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { DOCS_INDEX } from '@/lib/docsIndex';
import { isPublicDocumentation } from '@/lib/docs-visibility';

function isOutsideRoot(rootPath: string, candidatePath: string): boolean {
  const relativePath = path.relative(rootPath, candidatePath);
  return (
    relativePath === "" ||
    relativePath === ".." ||
    relativePath.startsWith(".." + path.sep) ||
    path.isAbsolute(relativePath)
  );
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug');

  if (!slug) {
    return NextResponse.json({ error: 'Missing slug' }, { status: 400 });
  }

  // Preserve links emitted before the investor-pitchdeck directory spelling was corrected.
  const legacySlugAliases: Record<string, string> = {
    investor_pichdeck: 'investor_pitchdeck',
    'investor_pichdeck-investor_content': 'investor_pitchdeck-investor_content',
  };
  const canonicalSlug = legacySlugAliases[slug] ?? slug;
  const document = DOCS_INDEX.find((entry) => entry.slug === canonicalSlug);
  if (!document?.path) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  try {
    const docsDirectory = path.resolve(process.cwd(), 'docs');
    const realDocsDirectory = fs.realpathSync(docsDirectory);
    const targetPath = path.resolve(docsDirectory, document.path);

    // Check both the generated relative path and the resolved path to reject
    // path traversal and symlinks that point outside the documentation tree.
    if (isOutsideRoot(docsDirectory, targetPath) || !fs.existsSync(targetPath)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const realTargetPath = fs.realpathSync(targetPath);
    if (isOutsideRoot(realDocsDirectory, realTargetPath) || !fs.statSync(realTargetPath).isFile()) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const docsRelativePath = path.relative(realDocsDirectory, realTargetPath).split(path.sep).join('/');
    const content = fs.readFileSync(realTargetPath, 'utf-8');
    if (!isPublicDocumentation(content, docsRelativePath)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    return NextResponse.json({ content, path: docsRelativePath });
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
