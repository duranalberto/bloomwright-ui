import { describe, expect, it } from "vitest";
import { toHtml } from "hast-util-to-html";
import {
  collapseForeignObjectLineBreaks,
  flattenElements,
  parseSvgToHast,
  sanitizeStyleAttributes,
  stripScripts,
  updateHastIds,
} from "../../src/mermaid/hast";

describe("mermaid HAST utilities", () => {
  it("strips scripts, sanitizes style attributes, and collapses foreignObject breaks", () => {
    const root = parseSvgToHast(`
      <svg id="old">
        <script>alert("x")</script>
        <path id="old_path" style=" fill: red ; invalid ; stroke: blue !important; " />
        <foreignObject>
          <div xmlns="http://www.w3.org/1999/xhtml">
            <br></br><br></br><br></br><span>label</span>
          </div>
        </foreignObject>
      </svg>
    `);

    stripScripts(root);
    sanitizeStyleAttributes(root);
    collapseForeignObjectLineBreaks(root);

    const html = toHtml(root, { space: "svg" });
    expect(html).not.toContain("<script");
    expect(html).not.toContain("invalid");
    expect(html).toContain("stroke: blue !important");

    const breakCount = flattenElements(root).filter(
      (element) => element.tagName === "br",
    ).length;
    expect(breakCount).toBe(1);
  });

  it("updates root ids, derived ids, and SVG reference attributes", () => {
    const root = parseSvgToHast(`
      <svg id="old">
        <defs>
          <clipPath id="old-clip"><rect /></clipPath>
          <marker id="old_pointEnd"><path /></marker>
        </defs>
        <g id="old-node" clip-path="url(#old-clip)">
          <path marker-end="url(#old_pointEnd)" />
          <use href="#old-node" />
        </g>
      </svg>
    `);

    updateHastIds(root, "old", "new");

    const html = toHtml(root, { space: "svg" });
    expect(html).toContain('id="new"');
    expect(html).toContain('id="new-clip"');
    expect(html).toContain('id="new_pointEnd"');
    expect(html).toContain('id="new-node"');
    expect(html).toContain("url(#new-clip)");
    expect(html).toContain("url(#new_pointEnd)");
    expect(html).toContain('href="#new-node"');
    expect(html).not.toContain("#old");
  });
});

describe("mermaid SVG cleanup", () => {
  const svg = (body: string) =>
    parseSvgToHast(
      `<svg id="x" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${body}</svg>`,
    );
  const clean = (body: string): string => {
    const root = svg(body);
    stripScripts(root);
    return toHtml(root, { space: "svg" });
  };

  it("removes every one of several adjacent scripts", () => {
    const html = clean(
      "<script>a()</script><script>b()</script><script>c()</script><g/>",
    );
    expect(html).not.toContain("<script");
    expect(html).toContain("<g");
  });

  it("removes event handlers, including inside foreignObject", () => {
    const html = clean(
      `<g onclick="a()" onmouseover="b()"><rect onClick="c()"/></g><foreignObject><div xmlns="http://www.w3.org/1999/xhtml" onclick="d()" onmouseover="e()">label</div></foreignObject>`,
    );
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(html).toContain("label");
  });

  it("removes javascript: URLs from link and animation attributes", () => {
    const html = clean(
      [
        `<a href="javascript:x"><text>a</text></a>`,
        `<a xlink:href="JavaScript:x"><text>b</text></a>`,
        `<a href=" java&#10;script:x"><text>c</text></a>`,
        `<set attributeName="href" to="javascript:x"/>`,
        `<animate attributeName="href" from="javascript:x" by="javascript:x" values="#a; javascript:x"/>`,
        `<foreignObject><form xmlns="http://www.w3.org/1999/xhtml" action="javascript:x"><button formaction="javascript:x">go</button><img src="javascript:x"/></form></foreignObject>`,
      ].join(""),
    );
    expect(html.toLowerCase().replace(/&#xa;|\s/g, "")).not.toContain(
      "javascript:",
    );
    expect(html).toContain('<set attributeName="href"></set>');
  });

  it("keeps ordinary links, id references and mailto", () => {
    const html = clean(
      `<a href="https://example.com/a"><text>a</text></a><use xlink:href="#id"/><a href="mailto:a@example.com"><text>m</text></a>`,
    );
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain('xlink:href="#id"');
    expect(html).toContain('href="mailto:a@example.com"');
  });

  it("renames xlink:href references along with the ids", () => {
    const root = svg(`<g id="old-node"/><use xlink:href="#old-node"/>`);
    updateHastIds(root, "x", "y");
    updateHastIds(root, "old", "new");
    expect(toHtml(root, { space: "svg" })).toContain('xlink:href="#new-node"');
  });
});
