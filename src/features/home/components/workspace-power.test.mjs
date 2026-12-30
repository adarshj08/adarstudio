import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspaceHarness } from "./workspace-test-harness.mjs";

async function startMonitor(h) {
  assert.doesNotMatch(h.find(node => node.type === "main").props.className, /monitor-closeup/);
  h.click("Enter the computer");
  await h.advance(360);
  assert.equal(h.view(), "moving");
  assert.doesNotMatch(h.find(node => node.type === "main").props.className, /monitor-closeup/);
  await h.end("monitor");
  assert.equal(h.view(), "starting");
  assert.match(h.find(node => node.type === "main").props.className, /monitor-closeup/);
  assert.ok(h.find(node => node.type.name === "MonitorFinish"));
}

test("computer waits a full second after camera arrival before showing the desktop", async () => {
  const h = createWorkspaceHarness();
  try {
    await startMonitor(h);
    await h.advance(999);
    assert.equal(h.view(), "starting");
    await h.advance(1);
    assert.equal(h.view(), "desktop");
  } finally { h.dispose(); }
});

test("shutdown holds its status, ignores repeated clicks, then reverses the monitor entrance", async () => {
  const h = createWorkspaceHarness();
  try {
    await startMonitor(h);
    await h.advance(1000);
    const shutdown = h.find(node => node.type.name === "ComputerShutdownButton").props.onShutdown;
    shutdown(); h.render();
    shutdown(); h.render();
    assert.equal(h.view(), "shutting-down");
    assert.equal(h.find(node => node.type.name === "ComputerPowerScreen").props.phase, "shutting-down");
    await h.advance(1199);
    assert.equal(h.view(), "shutting-down");
    await h.advance(1);
    assert.equal(h.view(), "return-moving");
    assert.equal(h.plays.at(-1), "desk");
    await h.end("desk");
    assert.equal(h.view(), "desk");
    await startMonitor(h);
    assert.equal(h.view(), "starting", "A computer that was shut down must boot again");
  } finally { h.dispose(); }
});

test("a keyboard-first visit shuts down through the keyboard and then the original room path", async () => {
  const h = createWorkspaceHarness();
  try {
    h.click("Open keyboard typing game");
    await h.advance(360);
    await h.end("keyboard");
    assert.equal(h.view(), "keyboard");
    h.find(node => node.type.name === "TypingGame").props.onComputer();
    await h.flush();
    await h.end("monitor");
    await h.advance(1000);
    assert.equal(h.view(), "desktop");
    h.shutDown();
    await h.advance(1200);
    assert.equal(h.view(), "shutdown-to-keyboard");
    await h.end("keyboard");
    assert.equal(h.view(), "return-keyboard-moving");
    await h.end("desk");
    assert.equal(h.view(), "desk");
    assert.deepEqual(h.plays.slice(-2), ["keyboard", "desk"]);
  } finally { h.dispose(); }
});

test("reduced motion keeps power delays but skips the camera films", async () => {
  const h = createWorkspaceHarness({ reducedMotion: true });
  try {
    h.click("Enter the computer");
    assert.equal(h.view(), "starting");
    await h.advance(1000);
    assert.equal(h.view(), "desktop");
    h.shutDown();
    await h.advance(1200);
    assert.equal(h.view(), "desk");
    assert.equal(h.plays.length, 0);
  } finally { h.dispose(); }
});

test("the drawer opens the desktop through the room monitor", async () => {
  const h = createWorkspaceHarness();
  try {
    h.find(node => node.type.name === "LiveRoom").props.focusDrawer();
    await h.flush();
    await h.end("drawer");
    assert.equal(h.view(), "drawer");
    assert.equal(h.find(node => node.props["aria-label"] === "Enter the computer").props.className, "monitor-hotspot");
    await startMonitor(h);
    await h.advance(1000);
    assert.equal(h.view(), "desktop");
  } finally { h.dispose(); }
});

test("the drawer offers the outlined keyboard and starts the typing game", async () => {
  const h = createWorkspaceHarness();
  try {
    h.find(node => node.type.name === "LiveRoom").props.focusDrawer();
    await h.flush();
    await h.end("drawer");
    const keyboard = h.find(node => node.props["aria-label"] === "Open keyboard typing game");
    assert.match(keyboard.props.className,/keyboard-hotspot/);
    h.click("Open keyboard typing game");
    await h.end("keyboard");
    assert.equal(h.view(),"keyboard");
    assert.ok(h.find(node => node.type.name === "TypingGame"));
  } finally { h.dispose(); }
});

test("Start on the note begins a timed round on keyboard arrival", async () => {
  const h = createWorkspaceHarness();
  try {
    h.click("Start typing test");
    await h.end("keyboard");
    assert.equal(h.view(),"keyboard");
    assert.equal(h.find(node => node.type.name === "TypingGame").props.startOnArrival,true);
  } finally { h.dispose(); }
});

test("mirror has its own camera destination and returns directly to the desk",async()=>{
  const h=createWorkspaceHarness();
  try {
    h.find(node=>node.type.name==="LiveRoom").props.focusMirror();
    await h.flush();
    await h.end("mirror");
    assert.equal(h.view(),"mirror");
    h.click("Back to the desk");
    await h.end("desk");
    assert.equal(h.view(),"desk");
    h.click("Room light");
    h.find(node=>node.type.name==="LiveRoom").props.focusMirror();
    await h.flush();
    assert.equal(h.view(),"desk");
  } finally { h.dispose(); }
});

test("the mirror is reachable from the drawer and Back restores the drawer view",async()=>{
  const h=createWorkspaceHarness();
  try {
    h.find(node=>node.type.name==="LiveRoom").props.focusDrawer();
    await h.flush();
    await h.end("drawer");
    h.find(node=>node.type.name==="LiveRoom").props.focusMirror();
    await h.flush();
    await h.end("mirror");
    assert.equal(h.view(),"mirror");
    h.click("Back to the drawer");
    await h.end("drawer");
    assert.equal(h.view(),"drawer");
  } finally { h.dispose(); }
});

test("the light switches once per tap or pull, even with a follow-up click",()=>{
  const h = createWorkspaceHarness();
  try {
    const light = () => h.find(node=>node.props["aria-label"]==="Room light").props;
    const distance = h.find(node=>node.type.name==="LiveRoom").props.pullDistance;
    const send = (action,y,id=1) => {
      light()[action]({pointerId:id,button:0,clientX:60,clientY:y,detail:1,
        currentTarget:{setPointerCapture:pointer=>assert.equal(pointer,id)}});
      h.render();
    };
    send("onPointerDown",10);
    send("onPointerUp",12);
    send("onClick",12);
    assert.equal(light()["aria-pressed"],false);
    send("onPointerDown",10);
    send("onPointerMove",30,2);
    assert.equal(distance.current,0);
    send("onPointerMove",30);
    assert.equal(distance.current,20);
    assert.equal(light()["aria-pressed"],true);
    send("onPointerMove",15);
    send("onPointerMove",70);
    send("onPointerUp",90);
    send("onClick",90);
    assert.equal(distance.current,null);
    assert.equal(light()["aria-pressed"],true);
    send("onPointerDown",20);
    send("onPointerMove",25);
    send("onPointerCancel",25);
    assert.equal(distance.current,null);
    assert.equal(light()["aria-pressed"],true);
    light().onClick({detail:0});
    h.render();
    assert.equal(light()["aria-pressed"],false);
  } finally { h.dispose(); }
});
