import { selectAll } from "css-select";
import type { AnyNode, Document, Element } from "domhandler";
import { getAttributeValue, getInnerHTML, removeElement, textContent } from "domutils";
import { parseDocument as parseXmlDocument } from "htmlparser2";
import { parse as parseHtmlDocument } from "parse5";
import { adapter as parse5DomAdapter } from "parse5-htmlparser2-tree-adapter";

/** Shared DOM query surface. HTML uses the HTML5 parser; XML uses XML mode. */
export class DomQuery {
  private readonly elements: Element[];

  public constructor(elements: Element[]) {
    this.elements = elements;
  }
  public get length(): number { return this.elements.length; }
  public attr(name: string): string | undefined {
    const element = this.elements[0];
    return element ? getAttributeValue(element, name) : undefined;
  }
  public text(): string { return this.elements.map(element => textContent(element)).join(""); }
  public html(): string | null {
    const element = this.elements[0];
    return element ? getInnerHTML(element, { encodeEntities: "utf8" }) : null;
  }
  public each(callback: (index: number, element: Element) => void): this {
    this.elements.forEach((element, index) => callback(index, element));
    return this;
  }
  public first(): DomQuery { return new DomQuery(this.elements.slice(0, 1)); }
  public find(selector: string): DomQuery {
    return new DomQuery(this.elements.flatMap(element => selectAll<AnyNode, Element>(selector, element)));
  }
  public remove(): this {
    this.elements.forEach(element => removeElement(element));
    return this;
  }
}

export interface DomQueryFactory {
  (selector: string): DomQuery;
  (element: Element): DomQuery;
}

function createQueryFactory(document: Document): DomQueryFactory {
  return ((selector: string | Element): DomQuery => typeof selector === "string"
    ? new DomQuery(selectAll<AnyNode, Element>(selector, document))
    : new DomQuery([selector])) as DomQueryFactory;
}

export function loadHtml(html: string): DomQueryFactory {
  return createQueryFactory(parseHtmlDocument(html, { treeAdapter: parse5DomAdapter }));
}

export function loadXml(xml: string): DomQueryFactory {
  return createQueryFactory(parseXmlDocument(xml, { xmlMode: true }));
}
