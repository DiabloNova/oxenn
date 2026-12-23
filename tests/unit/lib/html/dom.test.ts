import { describe, expect, it } from "vitest";
import { loadHtml, loadXml } from "@/lib/html/dom";

describe("shared HTML/XML DOM parser", () => {
  it("retains HTML5 document structure for fragments and malformed table markup", () => {
    const $ = loadHtml("<title>صفحه</title><table><tr><td>اول<td>دوم</table>");
    expect($("html").length).toBe(1);
    expect($("head title").text()).toBe("صفحه");
    expect($("body table tbody tr td").length).toBe(2);
    expect($("body").text()).toBe("اولدوم");
  });

  it("preserves Unicode text and JSON-LD script contents", () => {
    const $ = loadHtml('<html lang="fa"><head><title>عنوان فارسی</title><script type="application/ld+json">{"@type":"Product","name":"نمونه"}</script></head><body><h1>محصول</h1></body></html>');
    expect($("html").attr("lang")).toBe("fa");
    expect($("title").text()).toBe("عنوان فارسی");
    expect($("script[type='application/ld+json']").html()).toBe('{"@type":"Product","name":"نمونه"}');
    expect($("h1").text()).toBe("محصول");
  });

  it("supports descendant queries, attribute reads, iteration and removal", () => {
    const $ = loadHtml("<html><body><main><a href='/one'>یک</a><a href='/two'>دو</a><script>ignored()</script></main></body></html>");
    const links: string[] = [];
    $("a[href]").each((_, element) => {
      const href = $(element).attr("href");
      if (href) links.push(href);
    });
    $("main").find("script").remove();
    expect(links).toEqual(["/one", "/two"]);
    expect($("main").text()).toBe("یکدو");
    expect($("script").length).toBe(0);
  });

  it("preserves Cheerio textContent semantics for inline line breaks", () => {
    const $ = loadHtml("<body><h1>Example<br>Product</h1><p>First<br>Second</p></body>");
    expect($("h1").text()).toBe("ExampleProduct");
    expect($("p").text()).toBe("FirstSecond");
    expect($("body").text()).toBe("ExampleProductFirstSecond");
  });

  it("does not inflate the word count at the 300-word threshold because of br elements", () => {
    const words = Array.from({ length: 298 }, () => "word").join(" ");
    const $ = loadHtml("<body>" + words + " left<br>right</body>");
    const bodyText = $("body").text();
    const wordCount = bodyText.trim().replace(/\s+/g, " ").split(" ").filter(Boolean).length;

    expect(wordCount).toBe(299);
  });
  it("parses sitemap XML without HTML document normalization", () => {
    const $ = loadXml('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/صفحه</loc><lastmod>2026-12-01</lastmod></url></urlset>');
    expect($("html").length).toBe(0);
    expect($("url").length).toBe(1);
    expect($("url").find("loc").text()).toBe("https://example.com/صفحه");
    expect($("lastmod").text()).toBe("2026-12-01");
  });
});
