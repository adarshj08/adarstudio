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

test("shutdown holds its status, ignores repeated clicks, then offers Back to reverse the monitor entrance", async () => {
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
    assert.equal(h.view(),"powered-off");
    h.click("Back");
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
    assert.equal(h.view(),"powered-off");
    h.click("Back");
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
    assert.equal(h.view(),"powered-off");
    h.click("Back");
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

test("Music opens the player from the powered-off monitor and from the desk",async()=>{
  const h = createWorkspaceHarness();
  try {
    await startMonitor(h);
    await h.advance(1000);
    h.shutDown();
    await h.advance(1200);
    assert.equal(h.view(),"powered-off");
    h.click("Music");
    assert.equal(h.view(),"music-moving");
    await h.end("music");
    assert.equal(h.view(),"music");
    h.click("Back");
    await h.end("desk");
    h.find(node=>node.type.name==="LiveRoom").props.focusMusic();
    await h.flush();
    await h.end("music");
    assert.equal(h.view(),"music");
  } finally { h.dispose(); }
});

test("drawer keeps Back and the physical player without a Music arrow",async()=>{
  const h = createWorkspaceHarness();
  try {
    h.find(node=>node.type.name==="LiveRoom").props.focusDrawer();
    await h.flush();
    await h.end("drawer");
    assert.equal(h.all(n=>n.props["aria-label"]==="Music").length,0);
    h.find(n=>n.type.name==="LiveRoom").props.focusMusic();
    await h.flush();
    await h.end("music");
    h.click("Back");
    await h.end("drawer");
    assert.equal(h.view(),"drawer");
  } finally { h.dispose(); }
});

test("monitor and player arrows work both ways without rebooting the desktop",async()=>{
  const h = createWorkspaceHarness();
  try {
    await startMonitor(h);
    await h.advance(1000);
    h.click("Music");
    await h.end("music");
    h.click("Monitor");
    assert.equal(h.find(node=>node.type.name==="MacDesktop").props.preloading,true);
    assert.equal(h.view(),"moving");
    await h.end("monitor");
    assert.equal(h.find(node=>node.type.name==="MacDesktop").props.preloading,false);
    assert.equal(h.view(),"desktop");
    h.click("Back");
    await h.end("desk");
    assert.equal(h.view(),"desk");
  } finally { h.dispose(); }
});

test("music stays accessible through startup and shutdown without stale power timers",async()=>{
  const h = createWorkspaceHarness();
  try {
    await startMonitor(h);
    for (const phase of ["starting","shutting-down"]) {
      assert.equal(h.view(),phase);
      h.click("Music");
      await h.end("music");
      await h.advance(1500);
      assert.equal(h.view(),"music");
      h.click("Monitor");
      assert.equal(h.all(node=>node.type.name==="MacDesktop").length,0);
      await h.end("monitor");
      assert.equal(h.view(),"starting");
      await h.advance(1000);
      if (phase==="starting") h.shutDown();
    }
  } finally { h.dispose(); }
});

test("Back keeps an inert desktop and re-entry skips boot until shutdown",async()=>{
  const h = createWorkspaceHarness();
  const room = ()=>h.find(node=>node.type.name==="LiveRoom").props;
  const desktop = ()=>h.find(node=>node.props.children?.props?.["aria-label"]==="Computer desktop").props.mode;
  try {
    await startMonitor(h);
    await h.advance(1000);
    assert.equal(desktop(),"visible");
    h.click("Back");
    assert.equal(desktop(),"visible");
    assert.equal(h.find(node=>node.props["aria-label"]==="Computer desktop").props.inert,true);
    await h.end("desk");
    assert.equal(room().computerOn,true);
    assert.equal(desktop(),"hidden");
    assert.equal(h.find(node=>node.props["aria-label"]==="Computer desktop").props.inert,true);
    await h.advance(5000);
    h.click("Enter the computer");
    assert.equal(desktop(),"visible");
    assert.equal(h.find(node=>node.props["aria-label"]==="Computer desktop").props.inert,true);
    await h.end("monitor");
    assert.equal(h.view(),"desktop");
    assert.equal(desktop(),"visible");
    assert.equal(h.find(node=>node.props["aria-label"]==="Computer desktop").props.inert,false);
    h.shutDown();
    await h.advance(1200);
    assert.equal(room().computerOn,false);
    assert.equal(h.all(node=>node.type.name==="MacDesktop").length,0);
    h.click("Back");
    await h.end("desk");
    await startMonitor(h);
  } finally { h.dispose(); }
});

test("bezel power switches the computer while camera movements retain its state",async()=>{
  const h = createWorkspaceHarness();
  const room = ()=>h.find(node=>node.type.name==="LiveRoom").props;
  const press = ()=>{ room().togglePower(); h.render(); };
  try {
    assert.equal(room().computerOn,false);
    press();
    await h.end("monitor");
    await h.advance(1000);
    assert.equal(room().computerOn,true);
    h.click("Back");
    assert.equal(room().computerOn,true);
    await h.end("desk");
    assert.equal(room().computerOn,true);
    press();
    assert.equal(h.view(),"desk");
    assert.equal(room().computerOn,false);
    press();
    await h.end("monitor");
    await h.advance(1000);
    press();
    await h.advance(1200);
    assert.equal(h.view(),"powered-off");
    assert.equal(room().computerOn,false);
    press();
    await h.advance(1000);
    assert.equal(h.view(),"desktop");
    assert.equal(room().computerOn,true);
  } finally { h.dispose(); }
});

test("the wallpaper is captured before fading and the camera waits for the fade",async()=>{
  const h=createWorkspaceHarness();
  try {
    await startMonitor(h);
    await h.advance(1000);
    const events=[];
    h.find(n=>n.type.name==="LiveRoom").props.captureDesktop.current=()=>events.push("capture");
    h.find(n=>n.props["aria-label"]==="Computer desktop").props.ref.current.animate=(frames,options)=>{
      events.push("fade");
      assert.deepEqual(frames,[{opacity:1},{opacity:0}]);
      return {finished:new Promise(resolve=>setTimeout(resolve,options.duration)),cancel(){}};
    };
    h.click("Music");
    assert.deepEqual(events,["capture","fade"]);
    await h.advance(159);
    assert.equal(h.view(),"desktop");
    assert.equal(h.plays.at(-1),"monitor");
    await h.advance(1);
    assert.equal(h.view(),"music-moving");
    assert.equal(h.plays.at(-1),"music");
    await h.end("music");
    assert.equal(h.view(),"music");
  } finally { h.dispose(); }
});

test("the paper has its own camera and Back returns to the desk",async()=>{
  const h=createWorkspaceHarness();
  try {
    h.find(n=>n.type.name==="LiveRoom").props.focusPaper();
    await h.flush();
    assert.equal(h.view(),"paper-moving");
    await h.end("paper");
    assert.equal(h.view(),"paper");
    h.click("Back");
    await h.end("desk");
    assert.equal(h.view(),"desk");
  } finally { h.dispose(); }
});

test("the cup has its own camera and Back returns to the desk",async()=>{
  const h=createWorkspaceHarness();
  try {
    h.find(n=>n.type.name==="LiveRoom").props.focusCup();
    await h.flush();
    assert.equal(h.view(),"cup-moving");
    await h.end("cup");
    assert.equal(h.view(),"cup");
    assert.equal(h.find(n=>n.type.name==="LiveRoom").props.cupFocused,true);
    h.click("Back");
    await h.end("desk");
    assert.equal(h.view(),"desk");
  } finally { h.dispose(); }
});

test("drawer opens the pen set and note, then Back restores the drawer",async()=>{
  const h=createWorkspaceHarness();
  try {
    const room=()=>h.find(n=>n.type.name==="LiveRoom").props;
    room().focusDrawer();
    await h.flush();
    await h.end("drawer");
    for(const target of ["cup","paper"]){
      if(target==="cup") room().focusCup();
      else room().focusPaper();
      await h.flush();
      await h.end(target);
      assert.equal(h.view(),target);
      assert.equal(room().cupFocused,target==="cup");
      h.click("Back");
      await h.end("drawer");
      assert.equal(h.view(),"drawer");
    }
  } finally { h.dispose(); }
});
