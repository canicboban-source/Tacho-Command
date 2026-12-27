import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { connectVideoCopy } from "../lib/connect-video-copy.js";

const landing = await readFile(new URL("../app/landing-page.tsx", import.meta.url), "utf8");

test("connection video has a title and caption in every landing language", () => {
  assert.deepEqual(Object.keys(connectVideoCopy).sort(), ["bg", "de", "en", "hu", "ro", "ru", "sr"]);
  for (const copy of Object.values(connectVideoCopy)) assert.ok(copy.title && copy.caption);
});

test("connection video ships with its poster, loads on demand and precedes the written steps", async () => {
  for (const file of ["connect-guide-en.mp4", "connect-guide-en.webp"]) {
    assert.ok(landing.includes("/" + file));
    assert.ok((await stat(new URL("../public/" + file, import.meta.url))).size > 0);
  }
  const video = landing.indexOf("/connect-guide-en.webp");
  assert.match(landing.slice(landing.lastIndexOf("<video", video), video), /preload="none"/);
  assert.ok(video > landing.indexOf('id="connect"') && video < landing.indexOf("t.steps.map"));
});
