// node --test tools/links/assistant.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const main = fs.readFileSync(new URL("../../main.js", import.meta.url), "utf8");
const src = main.split("// assistant:start")[1].split("// assistant:end")[0];
const assistantSource = new Function(`${src}; return assistantSource;`)();

test("assistant referrer hosts and their subdomains", () => {
  for (const [ref, want] of [
    ["https://chatgpt.com/", "chatgpt"], ["https://chat.openai.com/c/abc", "chatgpt"], ["https://claude.ai/", "claude"],
    ["https://www.perplexity.ai/search?q=x", "perplexity"], ["https://gemini.google.com/app", "gemini"],
    ["https://copilot.microsoft.com/", "copilot"], ["https://grok.com/", "grok"], ["https://chat.mistral.ai/", "other"],
  ]) assert.equal(assistantSource(ref, ""), want, ref);
});

test("lookalikes, search engines and empty values are not assistants", () => {
  for (const ref of [
    "", "not a url", "https://notchatgpt.com/", "https://chatgpt.com.evil.example/", "https://evil.example/chatgpt.com",
    "https://myclaude.ai/", "https://www.google.com/", "https://x.com/", "https://graysmithlabs.com/", "https://microsoft.com/",
  ]) assert.equal(assistantSource(ref, ""), null, ref);
  for (const q of ["?utm_source=graysmithlabs.com", "?utm_source=notchatgpt.com", "?utm_source=newsletter", "?q=chatgpt.com"])
    assert.equal(assistantSource("", q), null, q);
});

test("utm_source names an assistant, and gltest marks our own checks", () => {
  assert.equal(assistantSource("", "?utm_source=chatgpt.com"), "chatgpt");
  assert.equal(assistantSource("", "?a=1&utm_source=Perplexity"), "perplexity");
  assert.equal(assistantSource("https://claude.ai/", "?utm_source=gltest"), "test");
});
