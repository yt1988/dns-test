// The built pages keep the 1ms.dog tool contract (1ms-shell docs/tool-contract.md) and draw every resolver's row up front.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { LANGS, ORIGINS } from "../scripts/build.mjs";
import { RESOLVERS } from "../src/resolvers.mjs";

const page = slug => readFile(new URL(`../public/${slug ? slug + "/" : ""}index.html`, import.meta.url), "utf8");

test("every language page keeps the shell contract", async () => {
  for (const [lang, slug] of LANGS) {
    const h = await page(slug);
    assert.match(h, new RegExp(`<html lang="${lang}"`), lang);
    assert.match(h, /<head>\r?\n<meta charset="utf-8">\r?\n<script>/, lang + ": charset first, then the pre-paint script");
    assert.match(h, /id="helpBtn"[^>]*aria-haspopup="dialog"/, lang + ": help button");
    assert.match(h, /<div class="scrim" id="help" hidden>/, lang + ": help dialog hidden by default");
    assert.match(h, /class="logo-light" src="\/assets\/logo-light.svg" width="90" height="36"/);
    assert.ok(!/\{\{[\w:]+\}\}/.test(h), lang + ": unfilled placeholder");
    // every row, the help (its answers are in the page for search engines) and the links to each resolver's page
    // (95 000 since the privacy answer says what <zone> sees and keeps: it is in the page twice, help and JSON-LD)
    assert.ok(h.length < 95000, lang + ": page is " + h.length + " bytes");
    assert.equal((h.match(/<script>/g) || []).length, 1, lang + ": the only inline script is the pre-paint one");
    // the list of the other tools is the shell's: one marker for it, before the dialogs, and no list of our own
    assert.equal((h.match(/<div data-ms-more><\/div>/g) || []).length, 1, lang + ": one place for the shell's tool list");
    assert.ok(h.indexOf("data-ms-more") < h.indexOf('class="scrim"'), lang + ": tool list before the dialogs");
    assert.ok(!/class="tool"/.test(h), lang + ": no tool list of its own");
    // header buttons in the site's order: language, help, GitHub, theme
    const order = ["id=\"lang\"", "id=\"helpBtn\"", "class=\"icon-btn gh\"", "id=\"theme\""].map(s => h.indexOf(s));
    assert.deepEqual([...order].sort((a, b) => a - b), order, lang + ": header button order");
  }
});

test("every resolver has its row and its icon before any answer", async () => {
  const h = await page("");
  assert.equal((h.match(/<div class="tr wait" data-r="/g) || []).length, RESOLVERS.length);
  for (const r of RESOLVERS) await access(new URL(`../public/icons/${r.id}.png`, import.meta.url));
});

// the phone copy of the fast-plain-DNS line sits in the results card, which a resolver's own page replaces. Writing
// to it without checking threw "Cannot set properties of null" on every resolver page (#156).
test("the phone copy is optional: a resolver's page has no results card", async () => {
  const home = await page(""), sub = await readFile(new URL("../public/cloudflare/index.html", import.meta.url), "utf8");
  assert.ok(home.includes('id="altM"'));
  assert.ok(!sub.includes('id="altM"'), "the results card is replaced on a resolver's page");
  const js = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.ok(!/\$\("#altM"\)\./.test(js), "write to #altM only after checking it is there");
});

test("the CSP lets the page reach every resolver it asks", async () => {
  const hd = await readFile(new URL("../public/_headers", import.meta.url), "utf8");
  for (const o of ORIGINS) assert.ok(hd.includes(" " + o), o);
});

test("the list is consistent", () => {
  const ids = RESOLVERS.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length, "unique ids");
  for (const r of RESOLVERS) {
    assert.match(r.doh, /^https:\/\//, r.id);
    for (const k of ["udp", "dot"]) {
      const e = r.est[k];
      assert.ok(e === null || e === "doh" || (e === "ip" && r.ip), `${r.id}: est.${k}`);
      if (e) assert.ok(r[k], `${r.id}: estimates ${k} it doesn't offer`);
    }
    assert.equal(typeof r.dnssec, "boolean", r.id + ": dnssec checked");
    assert.ok(r.icon, r.id + ": icon domain");
  }
});

// Older browsers (Safari before 13.1, Chrome before 80) can't parse ?. and ??: one of them stops the whole script.
// The build lowers the bundles to ES2019 (scripts/build.mjs); this keeps it that way.
test("the page scripts parse in older browsers: no ?. or ?? in the bundles", async () => {
  const { readdir } = await import("node:fs/promises");
  const dir = new URL("../public/assets/", import.meta.url);
  const js = (await readdir(dir)).filter(f => /^(app|status)\.[0-9a-f]+\.js$/.test(f));
  assert.ok(js.length >= 2, "bundles: " + js.join(", "));
  for (const f of js) {
    const s = await readFile(new URL(f, dir), "utf8");
    assert.ok(!/\?\.[^\d]/.test(s), f + " has ?.");
    assert.ok(!s.includes("??"), f + " has ??");
  }
});
