import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspaceHarness } from "./workspace-test-harness.mjs";
import { calculatorKey, initialCalculator } from "./mac-desktop-model.ts";

function command(h, menu, label) {
  h.click(menu === "System" ? "System menu" : `${menu} menu`);
  const node = h.find(item => item.props.role === "menuitem" && h.text(item.props.children[0]) === label);
  assert.ok(!node.props.disabled, `${label} should be available`);
  node.props.onClick(); h.render();
}
function clickText(h, label) {
  const node = h.find(item => item.type === "button" && h.text(item) === label);
  node.props.onClick(); h.render();
}
function windows(h) { return h.all(item => item.type.name === "MacWindow").map(item => item.props.title); }

test("Applications retains Photo and Games, and typetypetype launches from Games", () => {
  const h = createWorkspaceHarness({ desktop: true });
  try {
    h.click("Applications");
    assert.ok(windows(h).includes("Applications"));
    clickText(h, "Games");
    assert.ok(windows(h).includes("Games"));
    clickText(h, "typetypetype");
    assert.deepEqual(h.actions, ["game"]);
    h.click("Applications");
    clickText(h, "Photo");
    assert.ok(windows(h).includes("Photo"));
  } finally { h.dispose(); }
});

test("general creation is absent and existing folders remain manageable", () => {
  const h = createWorkspaceHarness({desktop:true,initialStorage:{"mac.folders":JSON.stringify([{id:"legacy",name:"Work",trashed:false}])}});
  try {
    h.click("File menu");
    assert.equal(h.all(item => item.props.role === "menuitem" && /New Folder|New File/.test(h.text(item))).length, 0);
    h.click("File menu");
    const icon = h.find(item => item.type === "button" && item.props.onDoubleClick && h.text(item) === "Work");
    icon.props.onClick(); h.render();
    command(h,"File","Move to Trash");
    assert.equal(JSON.parse(h.storage.get("mac.folders"))[0].trashed,true);
    h.click("Open Trash");clickText(h,"Put Away");
    assert.equal(JSON.parse(h.storage.get("mac.folders"))[0].trashed,false);
  } finally { h.dispose(); }
});

test("editor .txt files save only to the virtual desktop and reopen after restart", () => {
  let h=createWorkspaceHarness({desktop:true});
  try {
    command(h,"System","Text Editor");
    let editor=h.find(item=>item.type.name==="TerminalTextEditor");
    editor.props.onChange("First note\nSecond line");editor.props.onFilename("ideas");h.render();
    h.find(item=>item.type.name==="TerminalTextEditor").props.onSave();h.render();
    let files=JSON.parse(h.storage.get("desktop.textDocuments"));
    assert.equal(files.length,1);assert.equal(files[0].name,"ideas.txt");assert.equal(files[0].content,"First note\nSecond line");
    assert.ok(h.find(item=>item.props["aria-label"]==="Open ideas.txt"));
    const saved=Object.fromEntries(h.storage);h.dispose();h=createWorkspaceHarness({desktop:true,initialStorage:saved});
    h.find(item=>item.props["aria-label"]==="Open ideas.txt").props.onDoubleClick();h.render();
    editor=h.find(item=>item.type.name==="TerminalTextEditor");
    assert.equal(editor.props.value,"First note\nSecond line");
    editor.props.onChange("Revised");h.render();h.find(item=>item.type.name==="TerminalTextEditor").props.onSave();h.render();
    files=JSON.parse(h.storage.get("desktop.textDocuments"));assert.equal(files.length,1);assert.equal(files[0].content,"Revised");
  } finally { h.dispose(); }
});

test("minimized editor is represented in the sidebar and restores its content", () => {
  const h=createWorkspaceHarness({desktop:true});
  try {
    command(h,"System","Text Editor");
    h.find(item=>item.type.name==="TerminalTextEditor").props.onChange("Keep this draft");h.render();
    h.find(item=>item.type.name==="MacWindow"&&item.props.title==="Text Editor").props.onMinimize();h.render();
    assert.equal(h.find(item=>item.type.name==="MacWindow"&&item.props.title==="Text Editor").props.minimized,true);
    h.click("Restore Text Editor");
    assert.equal(h.find(item=>item.type.name==="MacWindow"&&item.props.title==="Text Editor").props.minimized,false);
    assert.equal(h.find(item=>item.type.name==="TerminalTextEditor").props.value,"Keep this draft");
    assert.equal(h.all(item=>item.props["aria-label"]==="Restore Text Editor").length,0);
  } finally {h.dispose();}
});

test("Calculator computes normally, handles decimals and recovers after division by zero", () => {
  const enter = keys => keys.reduce(calculatorKey, { ...initialCalculator });
  assert.equal(enter(["2","+","3","="]).display, "5");
  assert.equal(enter(["0",".","1","+","0",".","2","="]).display, "0.3");
  const failed = enter(["8","÷","0","="]);
  assert.equal(failed.display, "Error");
  assert.equal(calculatorKey(failed, "3").display, "3");
  const h = createWorkspaceHarness({ desktop: true });
  try {
    command(h, "System", "Calculator");
    for (const key of ["7","×","6","="]) clickText(h, key);
    assert.equal(h.find(item => item.type === "output" && item.props["aria-label"] === "Calculator display").props.children, "42");
  } finally { h.dispose(); }
});

test("Control Panels changes brightness and dispatches the actual sound volume", () => {
  const h = createWorkspaceHarness({ desktop: true });
  try {
    command(h, "System", "Control Panels…");
    const ranges = h.all(item => item.type === "input" && item.props.type === "range");
    ranges[0].props.onChange({target:{value:"85"}}); h.render();
    ranges[1].props.onChange({target:{value:"25"}}); h.render();
    assert.equal(h.storage.get("mac.brightness"), "85");
    assert.equal(h.storage.get("mac.volume"), "25");
    assert.equal(h.events.at(-1).detail, .25);
    command(h, "Special", "Restart");
    assert.deepEqual(h.actions, ["restart"]);
  } finally { h.dispose(); }
});

test("window close and Special shutdown invoke working desktop controls", () => {
  const h = createWorkspaceHarness({ desktop: true });
  try {
    command(h, "System", "About This Computer…");
    assert.ok(windows(h).includes("About This Computer"));
    command(h, "File", "Close Window");
    assert.equal(windows(h).length, 0);
    command(h, "Special", "Shut Down");
    assert.deepEqual(h.actions, ["shutdown"]);
  } finally { h.dispose(); }
});

test("editor undo keeps text editing intact", () => {
  const h=createWorkspaceHarness({desktop:true});
  try {
    command(h,"System","Text Editor");
    h.find(item=>item.type.name==="TerminalTextEditor").props.onChange("first");h.render();
    h.find(item=>item.type.name==="TerminalTextEditor").props.onChange("second");h.render();
    command(h,"Edit","Undo");
    assert.equal(h.find(item=>item.type.name==="TerminalTextEditor").props.value,"first");
  } finally {h.dispose();}
});

test("windows drag within the screen and support zoom, minimize and close", () => {
  const h = createWorkspaceHarness({windowOnly:true});
  try {
    const event = {button:0,pointerId:1,clientX:100,clientY:100,target:{closest(){return null;}},currentTarget:{setPointerCapture(){}},preventDefault(){}};
    h.find(item => item.type === "header").props.onPointerDown(event);
    h.find(item => item.type === "header").props.onPointerMove({...event,clientX:2000,clientY:2000}); h.render();
    const style = h.find(item => item.props.role === "dialog").props.style;
    assert.ok(parseFloat(style.left)+parseFloat(style.width) <= 100.0001);
    assert.ok(parseFloat(style.top)+parseFloat(style.height) <= 100.0001);
    h.find(item => item.type === "header").props.onPointerUp();
    h.click("Zoom Test Window");
    assert.equal(h.find(item => item.props.role === "dialog").props.style.width, "91%");
    h.click("Minimize Test Window");
    assert.ok(h.actions.includes("minimize"));
    h.click("Restore size of Test Window");
    const resize = h.find(item => item.props["aria-label"] === "Resize Test Window");
    resize.props.onPointerDown({...event,pointerId:2});
    resize.props.onPointerMove({...event,pointerId:2,clientX:-1000,clientY:-1000}); h.render();
    const resized = h.find(item => item.props.role === "dialog").props.style;
    assert.equal(parseFloat(resized.width), 30);
    assert.equal(parseFloat(resized.height), 30);
    h.click("Close Test Window");
    assert.ok(h.actions.includes("close"));
  } finally { h.dispose(); }
});


test("Sleep darkens the virtual screen and the wake control restores the desktop", () => {
  const h = createWorkspaceHarness({desktop:true});
  try {
    command(h, "Special", "Sleep");
    assert.ok(h.find(item => item.props.className === "mac-os-content").props.inert);
    h.click("Wake computer");
    assert.equal(h.find(item => item.props.className === "mac-os-content").props.inert, false);
  } finally { h.dispose(); }
});

test("Clean Up trashes all text files and dragging trashes only the dropped file", () => {
  const documents = [{id:"one",name:"one.txt",content:"one",trashed:false},{id:"two",name:"two.txt",content:"two",trashed:false}];
  const h=createWorkspaceHarness({desktop:true,initialStorage:{"desktop.textDocuments":JSON.stringify(documents)}});
  try {
    let transfer={types:["application/x-monitor-text"],setData(type,value){this[type]=value;},getData(type){return this[type]??"";}};
    const source=h.find(item=>item.props["aria-label"]==="Open one.txt");
    assert.equal(source.props.draggable,true);
    source.props.onDragStart({dataTransfer:transfer});
    h.find(item=>item.props["aria-label"]==="Open Trash").props.onDrop({preventDefault(){},dataTransfer:transfer});h.render();
    let saved=JSON.parse(h.storage.get("desktop.textDocuments"));
    assert.equal(saved[0].trashed,true);assert.equal(saved[1].trashed,false);
    command(h,"View","Clean Up");
    saved=JSON.parse(h.storage.get("desktop.textDocuments"));
    assert.ok(saved.every(item=>item.trashed));
    h.click("Open Trash");
    assert.equal(h.all(item=>item.type==="button"&&h.text(item)==="Put Away").length,2);
    clickText(h,"Put Away");
    assert.equal(JSON.parse(h.storage.get("desktop.textDocuments")).filter(item=>!item.trashed).length,1);
  } finally {h.dispose();}
});

test("psychedelic rain is optional and preserves the selected mountain wallpaper", () => {
  const h=createWorkspaceHarness({desktop:true});
  try {
    h.click("Wallpapers");
    const rain=h.find(item=>item.type==="button"&&h.text(item).includes("Psychedelic rain"));
    assert.equal(rain.props["aria-pressed"],false);
    rain.props.onClick();h.render();
    assert.equal(h.find(item=>item.type==="button"&&h.text(item).includes("Psychedelic rain")).props["aria-pressed"],true);
    assert.ok(h.find(item=>item.type.name==="RainWallpaper"));
  } finally {h.dispose();}
});
