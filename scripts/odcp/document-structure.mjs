const DOCUMENT_STRUCTURE_SCHEMA_VERSION = 1;
export const DOCUMENT_STRUCTURE_LIMITS = Object.freeze({
  maxSources: 50,
  maxDocumentBytes: 2 * 1024 * 1024,
  maxTotalBytes: 50 * 1024 * 1024,
});

const REQUIREMENT_ID_RE = /\b(?:REQ|FR|NFR|AC)-\d+(?:\.\d+)*\b/g;
const DECISION_REFERENCE_RE = /\b(?:KNOW|DEC|ADR)-\d+\b/g;
const MARKER_HEADINGS = Object.freeze({
  acceptanceCriteria: ["acceptance criteria", "success criteria"],
  dependencies: ["dependencies", "prerequisites"],
  constraints: ["constraints", "limitations"],
  risks: ["risks", "risk register"],
  changeHistory: ["change history", "revision history", "version history", "changelog"],
});
const JSON_MARKER_KEYS = Object.freeze({
  acceptanceCriteria: new Set(["acceptancecriteria", "acceptance_criteria", "successcriteria", "success_criteria"]),
  dependencies: new Set(["dependencies", "dependson", "depends_on", "prerequisites"]),
  constraints: new Set(["constraints", "limitations"]),
  risks: new Set(["risks", "riskregister", "risk_register"]),
  changeHistory: new Set(["changehistory", "change_history", "changelog", "revisionhistory", "revision_history"]),
});

function fail(message) {
  throw new Error("ODCP document structure: " + message);
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function lineStartsFor(source) {
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "\r" && source[index + 1] === "\n") {
      starts.push(index + 2);
      index += 1;
    } else if (source[index] === "\r" || source[index] === "\n") {
      starts.push(index + 1);
    }
  }
  return starts;
}

function lineNumberAt(lineStarts, offset) {
  let low = 0;
  let high = lineStarts.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (lineStarts[middle] <= offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

function span(source, startOffset, endOffset, lineStarts = lineStartsFor(source)) {
  return {
    startOffset,
    endOffset,
    lineStart: lineNumberAt(lineStarts, startOffset),
    lineEnd: lineNumberAt(lineStarts, Math.max(startOffset, endOffset - 1)),
  };
}

function validateDocument(document) {
  if (!isRecord(document) ||
      typeof document.sourceId !== "string" || !document.sourceId.trim() ||
      !["repository_document", "stele_document"].includes(document.kind) ||
      typeof document.stableId !== "string" || !document.stableId.trim() ||
      typeof document.sourceLocation !== "string" || !document.sourceLocation.trim() ||
      !isRecord(document.version) ||
      typeof document.format !== "string" ||
      typeof document.content !== "string" ||
      !document.content.isWellFormed()) {
    fail("invalid acquired document record");
  }
  if (!["md", "markdown", "json"].includes(document.format.toLowerCase())) {
    fail("unsupported document format: " + document.format);
  }
  if (document.content.includes("\0")) fail("document content contains a NUL character");
  const byteLength = Buffer.byteLength(document.content, "utf8");
  if (byteLength > DOCUMENT_STRUCTURE_LIMITS.maxDocumentBytes) fail("document size limit exceeded");
  if (document.byteLength !== undefined && document.byteLength !== byteLength) {
    fail("acquired document byteLength does not match its content");
  }
  return document.format.toLowerCase() === "json" ? "json" : "markdown";
}

function splitLines(source) {
  const lines = [];
  let offset = 0;
  let lineNumber = 1;
  while (offset < source.length) {
    let end = offset;
    while (end < source.length && source[end] !== "\n" && source[end] !== "\r") end += 1;
    let newlineEnd = end;
    if (source[end] === "\r" && source[end + 1] === "\n") newlineEnd = end + 2;
    else if (end < source.length) newlineEnd = end + 1;
    lines.push({
      text: source.slice(offset, end),
      startOffset: offset,
      endOffset: end,
      endOffsetWithNewline: newlineEnd,
      lineNumber,
    });
    offset = newlineEnd;
    lineNumber += 1;
  }
  if (source.length === 0 || /(?:\r\n|\r|\n)$/.test(source)) {
    lines.push({ text: "", startOffset: source.length, endOffset: source.length, endOffsetWithNewline: source.length, lineNumber });
  }
  return lines;
}

function isListLine(text) {
  return /^(\s*)([-+*]|\d+[.)])\s+(.*)$/.exec(text);
}

function isFenceLine(text) {
  return /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(text);
}

function isHeadingLine(text) {
  return /^ {0,3}(#{1,6})[ \t]+(.+?)\s*#*\s*$/.exec(text);
}

function isTableSeparator(text) {
  const trimmed = text.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = trimmed.split("|").map((cell) => cell.trim());
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function splitTableCells(text) {
  let value = text.trim();
  if (value.startsWith("|")) value = value.slice(1);
  if (value.endsWith("|") && !value.endsWith("\\|")) value = value.slice(0, -1);
  const cells = [];
  let current = "";
  let escaped = false;
  let inCode = false;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (escaped) {
      current += character;
      escaped = false;
    } else if (character === "\\") {
      current += character;
      escaped = true;
    } else if (character === "\x60") {
      inCode = !inCode;
      current += character;
    } else if (character === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  cells.push(current.trim());
  return cells;
}

function markdownBlocks(source) {
  const lines = splitLines(source);
  const lineStarts = lineStartsFor(source);
  const blocks = [];
  const headings = [];
  const lists = [];
  const tables = [];
  const headingStack = [];
  let index = 0;
  const sectionPath = () => headingStack.map((heading) => heading.text);
  const makeBlock = (type, startLine, endLine, extra = {}) => ({
    type,
    ...span(source, lines[startLine].startOffset, lines[endLine].endOffset, lineStarts),
    ...extra,
  });

  while (index < lines.length) {
    const line = lines[index];
    if (!line.text.trim()) { index += 1; continue; }

    const fence = isFenceLine(line.text);
    if (fence) {
      const marker = fence[1][0];
      const markerLength = fence[1].length;
      const start = index;
      index += 1;
      let closed = false;
      while (index < lines.length) {
        const close = new RegExp("^ {0,3}" + marker + "{" + markerLength + ",}\\s*$");
        if (close.test(lines[index].text)) { closed = true; break; }
        index += 1;
      }
      if (!closed) fail("unterminated Markdown code fence at line " + line.lineNumber);
      const block = makeBlock("code_fence", start, index, {
        fence: fence[1], info: fence[2].trim(), raw: source.slice(lines[start].startOffset, lines[index].endOffsetWithNewline),
        sectionPath: sectionPath(),
      });
      blocks.push(block);
      index += 1;
      continue;
    }

    const heading = isHeadingLine(line.text);
    if (heading) {
      const level = heading[1].length;
      while (headingStack.length && headingStack.at(-1).level >= level) headingStack.pop();
      const item = makeBlock("heading", index, index, {
        level,
        text: heading[2].trim(),
        raw: line.text,
      });
      headingStack.push(item);
      item.sectionPath = sectionPath();
      headings.push(item);
      blocks.push(item);
      index += 1;
      continue;
    }

    if (index + 1 < lines.length && line.text.includes("|") && lines[index + 1].text.includes("|") && isTableSeparator(lines[index + 1].text)) {
      const start = index;
      const header = splitTableCells(line.text);
      const separator = splitTableCells(lines[index + 1].text);
      if (header.length !== separator.length) fail("Markdown table header/separator width mismatch at line " + line.lineNumber);
      const rows = [];
      index += 2;
      while (index < lines.length && lines[index].text.trim() && lines[index].text.includes("|")) {
        const cells = splitTableCells(lines[index].text);
        if (cells.length !== header.length) fail("Markdown table row width mismatch at line " + lines[index].lineNumber);
        rows.push({ cells, ...span(source, lines[index].startOffset, lines[index].endOffset, lineStarts) });
        index += 1;
      }
      const table = makeBlock("table", start, Math.max(start + 1, index - 1), {
        headers: header,
        alignments: separator.map((cell) => cell.startsWith(":") && cell.endsWith(":") ? "center" : cell.startsWith(":") ? "left" : cell.endsWith(":") ? "right" : null),
        rows,
        sectionPath: sectionPath(),
      });
      tables.push(table);
      blocks.push(table);
      continue;
    }

    const listMatch = isListLine(line.text);
    if (listMatch) {
      const start = index;
      const items = [];
      const stack = [];
      while (index < lines.length) {
        const current = lines[index];
        const match = isListLine(current.text);
        if (!match) {
          if (current.text.trim() && stack.length && /^\s+\S/.test(current.text) && !isHeadingLine(current.text)) {
            stack.at(-1).item.text += "\n" + current.text.trim();
            stack.at(-1).item.endOffset = current.endOffset;
            stack.at(-1).item.lineEnd = current.lineNumber;
            index += 1;
            continue;
          }
          break;
        }
        const indent = match[1].replace(/\t/g, "    ").length;
        while (stack.length && stack.at(-1).indent >= indent) stack.pop();
        const item = {
          marker: match[2],
          ordered: /^\d/.test(match[2]),
          indent,
          text: match[3],
          children: [],
          startOffset: current.startOffset,
          endOffset: current.endOffset,
          lineStart: current.lineNumber,
          lineEnd: current.lineNumber,
        };
        const parent = stack.at(-1)?.item;
        if (parent) parent.children.push(item);
        else items.push(item);
        stack.push({ indent, item });
        index += 1;
      }
      const attachSection = (nodes) => {
        for (const item of nodes) {
          item.sectionPath = sectionPath();
          attachSection(item.children);
        }
      };
      attachSection(items);
      const list = makeBlock("list", start, Math.max(start, index - 1), {
        ordered: items[0]?.ordered ?? false,
        items,
        sectionPath: sectionPath(),
      });
      lists.push(list);
      blocks.push(list);
      continue;
    }

    if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line.text)) {
      blocks.push(makeBlock("thematic_break", index, index, { raw: line.text, sectionPath: sectionPath() }));
      index += 1;
      continue;
    }

    const start = index;
    const paragraphLines = [];
    while (index < lines.length && lines[index].text.trim()) {
      const current = lines[index];
      if (isFenceLine(current.text) || isHeadingLine(current.text) || isListLine(current.text) ||
          /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(current.text) ||
          (index + 1 < lines.length && current.text.includes("|") && lines[index + 1].text.includes("|") && isTableSeparator(lines[index + 1].text))) break;
      paragraphLines.push(current.text);
      index += 1;
    }
    if (paragraphLines.length === 0) { index += 1; continue; }
    blocks.push(makeBlock("paragraph", start, index - 1, {
      text: paragraphLines.join("\n"),
      raw: source.slice(lines[start].startOffset, lines[index - 1].endOffset),
      sectionPath: sectionPath(),
    }));
  }

  return { blocks, headings, lists, tables };
}

function createMarkers() {
  return {
    requirementIds: [],
    acceptanceCriteria: [],
    dependencies: [],
    constraints: [],
    risks: [],
    decisionReferences: [],
    changeHistory: [],
  };
}

function normalizedHeading(value) {
  return value.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
}

function sectionMarker(sectionPath, marker) {
  const candidates = MARKER_HEADINGS[marker] ?? [];
  return sectionPath.some((heading) => candidates.includes(normalizedHeading(heading)));
}

function addTextMarkers(markers, text, location, definitions, detectDefinitions = true) {
  const requirementMatches = [...text.matchAll(REQUIREMENT_ID_RE)];
  for (const match of requirementMatches) {
    markers.requirementIds.push({ id: match[0], ...location });
  }

  // A definition belongs to a physical source line, not to the containing
  // paragraph/list block. This keeps references (including self-references)
  // separate from definitions and detects later definitions in one block.
  if (detectDefinitions) {
    for (const line of text.split(/\r\n|\r|\n/)) {
      const definition = /^\s*((?:REQ|FR|NFR|AC)-\d+(?:\.\d+)*)\s*[:—-]/.exec(line);
      if (!definition) continue;
      const id = definition[1];
      if (definitions.has(id)) fail("duplicate requirement ID definition: " + id);
      definitions.set(id, line);
    }
  }

  for (const match of text.matchAll(DECISION_REFERENCE_RE)) {
    markers.decisionReferences.push({ id: match[0], ...location });
  }
}

function markdownMarkers(parsed) {
  const markers = createMarkers();
  const definitions = new Map();
  const addItem = (item) => {
    const location = {
      startOffset: item.startOffset,
      endOffset: item.endOffset,
      lineStart: item.lineStart,
      lineEnd: item.lineEnd,
      sectionPath: item.sectionPath ?? [],
    };
    addTextMarkers(markers, item.text, location, definitions);
    for (const marker of ["acceptanceCriteria", "dependencies", "constraints", "risks", "changeHistory"]) {
      if (sectionMarker(location.sectionPath, marker)) markers[marker].push({ text: item.text, ...location });
    }
    for (const child of item.children ?? []) addItem(child);
  };

  for (const block of parsed.blocks) {
    if (block.type === "code_fence" || block.type === "thematic_break") continue;
    if (block.type === "heading") {
      const location = { startOffset: block.startOffset, endOffset: block.endOffset, lineStart: block.lineStart, lineEnd: block.lineEnd, sectionPath: block.sectionPath };
      addTextMarkers(markers, block.text, location, definitions);
      continue;
    }
    if (block.type === "paragraph") {
      const location = { startOffset: block.startOffset, endOffset: block.endOffset, lineStart: block.lineStart, lineEnd: block.lineEnd, sectionPath: block.sectionPath };
      addTextMarkers(markers, block.text, location, definitions);
      for (const marker of ["acceptanceCriteria", "dependencies", "constraints", "risks", "changeHistory"]) {
        if (sectionMarker(block.sectionPath, marker)) markers[marker].push({ text: block.text, ...location });
      }
      continue;
    }
    if (block.type === "list") {
      for (const item of block.items) addItem(item);
      continue;
    }
    if (block.type === "table") {
      const idColumnIndex = block.headers.findIndex((header) =>
        /^(?:requirement\s+)?id$/i.test(header.trim().replace(/^\x60|\x60$/g, ""))
      );
      for (const row of block.rows) {
        const text = row.cells.join(" | ");
        const location = { startOffset: row.startOffset, endOffset: row.endOffset, lineStart: row.lineStart, lineEnd: row.lineEnd, sectionPath: block.sectionPath };
        // Table rows are structured cells; their definition source is the
        // explicitly declared ID column, not the rendered row text.
        addTextMarkers(markers, text, location, definitions, false);
        for (const marker of ["acceptanceCriteria", "dependencies", "constraints", "risks", "changeHistory"]) {
          if (sectionMarker(block.sectionPath, marker)) markers[marker].push({ text, ...location });
        }
        if (idColumnIndex !== -1) {
          const idCell = row.cells[idColumnIndex] ?? "";
          const id = (idCell.match(REQUIREMENT_ID_RE) ?? [])[0];
          if (id) {
            if (definitions.has(id)) fail("duplicate requirement ID definition: " + id);
            definitions.set(id, text);
          }
        }
      }
    }
  }
  return markers;
}

function parseJsonTree(source) {
  try { JSON.parse(source); } catch { fail("invalid JSON document"); }
  const lineStarts = lineStartsFor(source);
  let index = 0;
  const nodes = [];
  const whitespace = () => { while (/[\t\n\r ]/.test(source[index] ?? "")) index += 1; };
  const parseString = () => {
    const start = index;
    index += 1;
    while (index < source.length) {
      if (source[index] === "\\") { index += 2; continue; }
      if (source[index] === '"') { index += 1; break; }
      index += 1;
    }
    return { value: JSON.parse(source.slice(start, index)), startOffset: start, endOffset: index };
  };
  const parseValue = (path, key = null) => {
    whitespace();
    const startOffset = index;
    const character = source[index];
    let type;
    let value;
    if (character === "{") {
      type = "object";
      index += 1;
      whitespace();
      const keys = new Set();
      while (source[index] !== "}") {
        const keyToken = parseString();
        if (keys.has(keyToken.value)) fail("duplicate JSON object key at " + (path || "/") + ": " + keyToken.value);
        keys.add(keyToken.value);
        whitespace();
        index += 1;
        const childPath = path + "/" + keyToken.value.replace(/~/g, "~0").replace(/\//g, "~1");
        parseValue(childPath, keyToken.value);
        whitespace();
        if (source[index] === ",") { index += 1; whitespace(); continue; }
        break;
      }
      index += 1;
    } else if (character === "[") {
      type = "array";
      index += 1;
      whitespace();
      let childIndex = 0;
      while (source[index] !== "]") {
        parseValue(path + "/" + childIndex, null);
        childIndex += 1;
        whitespace();
        if (source[index] === ",") { index += 1; whitespace(); continue; }
        break;
      }
      index += 1;
    } else if (character === '"') {
      type = "string";
      value = parseString().value;
    } else {
      const start = index;
      while (index < source.length && !/[\s,}\]]/.test(source[index])) index += 1;
      const raw = source.slice(start, index);
      value = JSON.parse(raw);
      type = value === null ? "null" : typeof value;
    }
    const node = { path: path || "/", key, type, ...span(source, startOffset, index, lineStarts) };
    if (["string", "number", "boolean", "null"].includes(type)) node.value = value;
    nodes.push(node);
    return node;
  };
  parseValue("");
  nodes.sort((left, right) => left.startOffset - right.startOffset || right.endOffset - left.endOffset);
  return nodes;
}

function jsonMarkers(nodes, source) {
  const markers = createMarkers();
  const definitions = new Map();
  const add = (bucket, node, text) => markers[bucket].push({
    text,
    path: node.path,
    startOffset: node.startOffset,
    endOffset: node.endOffset,
    lineStart: node.lineStart,
    lineEnd: node.lineEnd,
  });
  for (const node of nodes) {
    const pathParts = node.path.split("/");
    const inheritedKey = pathParts.length > 2 ? pathParts.at(-2).replace(/~1/g, "/").replace(/~0/g, "~") : "";
    const key = (node.key ?? inheritedKey).toLocaleLowerCase("en-US");
    const text = node.type === "string" ? node.value : source.slice(node.startOffset, node.endOffset);
    if (node.type === "string") {
      const reqMatches = [...text.matchAll(REQUIREMENT_ID_RE)];
      for (const match of reqMatches) markers.requirementIds.push({ id: match[0], path: node.path, startOffset: node.startOffset, endOffset: node.endOffset, lineStart: node.lineStart, lineEnd: node.lineEnd });
    }
    if (node.type === "string" && ["requirementid", "requirement_id", "id"].includes(key)) {
      const id = text.match(REQUIREMENT_ID_RE)?.[0];
      if (id) {
        if (definitions.has(id)) fail("duplicate requirement ID definition: " + id);
        definitions.set(id, node.path);
      }
    }
    if (node.type === "string") {
      for (const match of text.matchAll(DECISION_REFERENCE_RE)) {
        markers.decisionReferences.push({ id: match[0], path: node.path, startOffset: node.startOffset, endOffset: node.endOffset, lineStart: node.lineStart, lineEnd: node.lineEnd });
      }
    }
    for (const [bucket, keys] of Object.entries(JSON_MARKER_KEYS)) {
      if (keys.has(key) && node.type !== "array") add(bucket, node, text);
    }
  }
  return markers;
}

function finalizeMarkers(markers) {
  for (const key of ["requirementIds", "decisionReferences"]) {
    const byId = new Map();
    for (const item of markers[key]) {
      const existing = byId.get(item.id);
      const occurrence = {
        startOffset: item.startOffset,
        endOffset: item.endOffset,
        lineStart: item.lineStart,
        lineEnd: item.lineEnd,
        ...(item.path ? { path: item.path } : {}),
      };
      if (existing) existing.occurrences.push(occurrence);
      else byId.set(item.id, { ...item, occurrences: [occurrence] });
    }
    markers[key] = [...byId.values()];
  }
  for (const key of ["acceptanceCriteria", "dependencies", "constraints", "risks", "changeHistory"]) {
    const seen = new Set();
    markers[key] = markers[key].filter((item) => {
      const identity = String(item.startOffset) + ":" + String(item.endOffset) + ":" + (item.path ?? "");
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });
  }
  return markers;
}

export function parseDocumentStructure(document) {
  const format = validateDocument(document);
  const sourceText = document.content;
  let structure;
  let markers;
  if (format === "markdown") {
    structure = markdownBlocks(sourceText);
    markers = markdownMarkers(structure);
  } else {
    const jsonNodes = parseJsonTree(sourceText);
    structure = { blocks: [], headings: [], lists: [], tables: [], jsonNodes };
    markers = jsonMarkers(jsonNodes, sourceText);
  }
  return {
    schemaVersion: DOCUMENT_STRUCTURE_SCHEMA_VERSION,
    source: {
      sourceId: document.sourceId,
      kind: document.kind,
      stableId: document.stableId,
      sourceLocation: document.sourceLocation,
      version: { ...document.version },
      language: document.language ?? null,
      format,
      contentSha256: document.contentSha256 ?? null,
    },
    format,
    sourceText,
    ...structure,
    markers: finalizeMarkers(markers),
  };
}

export function parseAcquiredDocuments(acquisitionResult) {
  if (!isRecord(acquisitionResult) || !Array.isArray(acquisitionResult.documents)) {
    fail("invalid acquisition result");
  }
  const documents = acquisitionResult.documents;
  if (documents.length > DOCUMENT_STRUCTURE_LIMITS.maxSources) fail("source count limit exceeded");
  const sourceIds = new Set();
  const stableIds = new Set();
  let totalBytes = 0;
  for (const document of documents) {
    validateDocument(document);
    if (sourceIds.has(document.sourceId)) fail("duplicate source ID: " + document.sourceId);
    sourceIds.add(document.sourceId);
    if (stableIds.has(document.stableId)) fail("conflicting duplicate source metadata: " + document.stableId);
    stableIds.add(document.stableId);
    totalBytes += Buffer.byteLength(document.content, "utf8");
    if (totalBytes > DOCUMENT_STRUCTURE_LIMITS.maxTotalBytes) fail("aggregate content size limit exceeded");
  }
  const parsed = documents.map((document) => parseDocumentStructure(document));
  return {
    schemaVersion: DOCUMENT_STRUCTURE_SCHEMA_VERSION,
    totalBytes,
    documents: parsed,
  };
}
