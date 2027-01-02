import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Compile the actual components for a DOM-independent SSR regression check.
// No browser, new test package, or application runtime configuration is needed.
const loadPackage = createRequire(import.meta.url);
const folder = path.dirname(fileURLToPath(import.meta.url));
const modules = new Map();
function loadSource(file) {
  if (file.endsWith(".json")) return JSON.parse(readFileSync(file, "utf8"));
  if (modules.has(file)) return modules.get(file).exports;
  const sourceModule = { exports: {} };
  modules.set(file, sourceModule);
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const loadDependency = name => {
    if (!name.startsWith(".")) return loadPackage(name);
    const base = path.resolve(path.dirname(file), name);
    const resolved = [base, base + ".ts", base + ".tsx"].find(existsSync);
    assert.ok(resolved, "Missing component dependency: " + name);
    return loadSource(resolved);
  };
  new Function("module", "exports", "require", code)(sourceModule, sourceModule.exports, loadDependency);
  return sourceModule.exports;
}

const { WorkspaceEntrance } = loadSource(path.join(folder, "workspace-entrance.tsx"));
const { TypingGame } = loadSource(path.join(folder, "typing-game.tsx"));
const { TypingResults } = loadSource(path.join(folder, "typing-results.tsx"));
const { MacDesktop } = loadSource(path.join(folder, "mac-desktop.tsx"));
const { ComputerPowerScreen, ComputerShutdownButton } = loadSource(path.join(folder, "computer-power.tsx"));

function assertNoNativeImageDragTargets(html) {
  assert.doesNotMatch(html, /<img\b/i);
  assert.doesNotMatch(html, /\bposter=/i);
}

test("desk has object hotspots and no native image or poster drag targets", () => {
  const html = renderToStaticMarkup(React.createElement(WorkspaceEntrance));
  assertNoNativeImageDragTargets(html);
  assert.match(html,/room-loading/);
  assert.doesNotMatch(html,/desk-preview/);
  assert.equal((html.match(/<button\b/g) ?? []).length, 20);
  assert.doesNotMatch(html,/pen-grip|<span>pen cup<|<span>drag pen</);
  assert.match(html,/aria-label="Write to Adarsh"/);
  assert.match(html,/aria-label="Look at the pen cup"/);
  assert.match(html,/aria-label="Monitor power" aria-pressed="false"/);
  assert.doesNotMatch(html,/popover|<audio/);
  for (const part of ["Play_Pause","Forward","Rewind","Jog_Wheel","Volume_Knob","Volume_Up","Volume_Down"]) {
    assert.ok(html.includes('data-part="'+part+'"'));
  }
  assert.match(html, /aria-label="music"/);
  assert.match(html, /aria-label="Blue helium balloon/);
  assert.match(html, /aria-label="mirror"/);
  assert.match(html, /aria-label="Start typing test"/);
  assert.match(html, /aria-label="Rotate chair"/);
  assert.doesNotMatch(html, />rotate</i);
  assert.match(html, />lights</);
  assert.match(html, /aria-label="File drawer"/);
  assert.match(html, /aria-label="Room light"/);
  for (const label of ["Click the computer to explore", "Play the keyboard", "Back to the desk", "Enter computer", "Skip animation"]) {
    assert.ok(!html.includes(">" + label + "<"), "Unexpected visible navigation label: " + label);
  }
});

test("keyboard has sixty semantic key targets, a display, and no draggable images", () => {
  const html = renderToStaticMarkup(React.createElement(TypingGame, { onComplete() {} }));
  assertNoNativeImageDragTargets(html);
  assert.equal((html.match(/class="physical-key"/g) ?? []).length, 60);
  assert.match(html, /aria-label="Exit typing game and open computer desktop"/);
  assert.doesNotMatch(html, /keyboard-photo|keyboard-key-surface/);
  assert.match(html, /aria-label="Space"/);
  assert.match(html, /aria-label="Backspace"/);
  assert.match(html, /class="keyboard-display-timer">30s/);
  assert.match(html, /<textarea\b/);
});

test("results offer retry and access to the computer", () => {
  const html = renderToStaticMarkup(React.createElement(TypingResults, {
    result: { wpm: 40, rawWpm: 42, accuracy: 98, correct: 100, errors: 2, keystrokes: 105, seconds: 30 },
    onRetry() {}, onComputer() {}, onShutdown() {},
  }));
  assert.match(html, /Try again/);
  assert.match(html, /Computer ▣/);
  assert.match(html, /Open computer desktop/);
});


test("photo folder includes both supplied photographs", () => {
  const { PhotoFolder } = loadSource(path.join(folder, "photo-folder.tsx"));
  const html = renderToStaticMarkup(React.createElement(PhotoFolder));
  assert.equal((html.match(/class="photo-file"/g) ?? []).length, 2);
  const originals = {
    "IMG_20261229_104933.png": "0d3b3b85440f2121cd55f38a3418783ef134f6a2452373de6c33f1bbcdd9339f",
    "IMG_20261229_110916.jpg": "34ec9fcd8c83171226b686e81e1e72eee3e05b3d7e966c925f2c9a292976fb87",
  };
  for (const [name, digest] of Object.entries(originals)) {
    assert.ok(html.includes(name));
    const published = readFileSync(path.resolve(folder, "../../../../public/photos", name));
    assert.equal(createHash("sha256").update(published).digest("hex"), digest, "Photograph must retain the original bytes");
  }
});


test("computer power states show the curved meter on startup and shutdown", () => {
  const shutdown = renderToStaticMarkup(React.createElement(ComputerPowerScreen, { phase: "shutting-down" }));
  assert.match(shutdown, /role="status"/);
  assert.match(shutdown, /Shutting down/);
  assert.match(shutdown, /crt-track/);
  assert.match(shutdown, /aria-busy="true"/);
  const starting = renderToStaticMarkup(React.createElement(ComputerPowerScreen, { phase: "starting" }));
  assert.match(starting, /Starting computer/);
  assert.match(starting,/crt-track/);
  for(const markup of [starting,shutdown]){
    assert.match(markup,/led-percent/);
    assert.equal(markup.match(/class="crt-strips" d="([^"]+)"/)[1].split("M").length-1,50);
  }
  assert.doesNotMatch(starting, /computer-power-spinner/);
  const button = renderToStaticMarkup(React.createElement(ComputerShutdownButton, { onShutdown() {} }));
  assert.match(button, /aria-label="Shut down computer"/);
});


test("Desktop exposes its standard menus, disk, Trash and existing sidebar", () => {
  const html = renderToStaticMarkup(React.createElement(MacDesktop, {
    wallpaper: "mountain-cycle", onWallpaper() {}, onOpenGame() {}, onShutdown() {}, onRestart() {},
  }, React.createElement(ComputerShutdownButton, {key:"power",onShutdown(){}}), React.createElement("button", {key:"expand"}, "Expand"), React.createElement("time", {key:"clock"}, "12:00 p.m.")));

  for (const menu of ["System", "File", "Edit", "View", "Special"]) assert.ok(html.includes(`aria-label="${menu} menu"`));
  for (const label of ["Open Disk", "Open Trash", "Applications", "Wallpapers"]) assert.ok(html.includes(`aria-label="${label}"`));
  assert.doesNotMatch(html, /Apple menu|Macintosh|>Finder</);
  assertNoNativeImageDragTargets(html);
});

test("the contact sheet identifies Gmail drafts and direct delivery separately",()=>{
  const {ContactPaper}=loadSource(path.join(folder,"contact-paper.tsx"));
  for(const directMail of [false,true]){
    const html=renderToStaticMarkup(React.createElement(ContactPaper,{directMail}));
    assert.match(html,/Hello there,/);
    assert.match(html,/<h2>I’m <a class="paper-social"[^>]+>Adarsh Jha<span aria-hidden="true"><svg/);
    assert.doesNotMatch(html,/<canvas/);
    assert.match(html,/<label>Your name<input/);
    assert.ok(html.includes('href="https://x.com/Adarshj08" target="_blank" rel="noopener noreferrer" aria-label="Adarsh Jha on X"'));
    assert.match(html,/<button class="email-ink"[^>]*aria-label="Email me"[^>]*>Email me<\/button>/);
    assert.match(html,/aria-label="Read note"/);
    assert.match(html,/class="paper-thanks" hidden/);
    assert.match(html,/class="led-arrow"/);
    assert.match(html,/class="paper-reply" hidden/);
    assert.ok(html.includes(directMail?"Send note":"Open in Gmail"));
    assert.match(html,/name="message"/);
    assert.match(html,/<input(?=[^>]*name="email")(?=[^>]*type="email")/);
  }
});

test("direct delivery validates notes and uses only the fixed recipient",async t=>{
  const {POST}=loadSource(path.join(folder,"../../../app/api/contact/route.ts"));
  const oldKey=process.env.RESEND_API_KEY,oldSender=process.env.CONTACT_FROM;
  t.after(()=>{
    if(oldKey===undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY=oldKey;
    if(oldSender===undefined) delete process.env.CONTACT_FROM; else process.env.CONTACT_FROM=oldSender;
  });
  const request=(message,origin="https://example.org")=>new Request("https://example.org/api/contact",{
    method:"POST",headers:{origin,"content-type":"application/json"},
    body:JSON.stringify({name:"Visitor",email:"reply@example.org",message,to:"other@example.org"}),
  });
  const sent=[];
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    sent.push(JSON.parse(options.body));
    return Response.json({id:"mock"});
  });
  delete process.env.RESEND_API_KEY;
  assert.equal((await POST(request("Hello"))).status,503);
  process.env.RESEND_API_KEY="test";
  process.env.CONTACT_FROM="portfolio@example.org";
  assert.equal((await POST(request("Hello","https://other.example"))).status,403);
  assert.equal((await POST(request(" "))).status,400);
  assert.equal((await POST(request("Hello"))).status,204);
  assert.equal(sent.length,1);
  assert.deepEqual(sent[0].to,["adarshkj08@gmail.com"]);
  assert.equal(sent[0].reply_to,"reply@example.org");
});
