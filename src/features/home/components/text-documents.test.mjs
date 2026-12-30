import assert from "node:assert/strict";
import test from "node:test";
import {createWorkspaceHarness} from "./workspace-test-harness.mjs";
import {saveTextDocument,textFilename,editorCommand} from "./text-documents.ts";

test("virtual text saves normalize names and update existing files",()=>{
 assert.equal(textFilename("ideas"),"ideas.txt");assert.equal(textFilename(""),"untitled.txt");
 assert.ok(!textFilename("../draft/notes").includes("/"));
 let saved=saveTextDocument([],null,"hello","one");
 const id=saved.document.id;
 saved=saveTextDocument(saved.documents,id,"hello.txt","two");
 assert.equal(saved.documents.length,1);assert.equal(saved.document.id,id);assert.equal(saved.document.content,"two");
 assert.deepEqual(editorCommand(":w notes.txt"),{type:"save",name:"notes.txt"});
 assert.deepEqual(editorCommand(":q"),{type:"close"});
 assert.deepEqual(editorCommand("rm files"),{type:"unknown"});
});

test("terminal editor saves using Ctrl S and :w without host filesystem access",()=>{
 const h=createWorkspaceHarness({editorOnly:true});
 try{
  const area=h.find(item=>item.type==="textarea");
  area.props.onChange({target:{value:"A text file"},currentTarget:{value:"A text file",selectionStart:11,selectionEnd:11}});h.render();
  h.find(item=>item.props["aria-label"]==="Text file name").props.onChange({target:{value:"draft.txt"}});h.render();
  let prevented=false;
  h.find(item=>item.props.className==="terminal-text-editor").props.onKeyDown({key:"s",ctrlKey:true,metaKey:false,preventDefault(){prevented=true;},stopPropagation(){}});h.render();
  assert.ok(prevented);assert.deepEqual(h.actions[0],{type:"save",name:"draft.txt",content:"A text file"});
  h.find(item=>item.props["aria-label"]==="Editor command").props.onChange({target:{value:":w ideas.txt"}});h.render();
  h.find(item=>item.type==="form").props.onSubmit({preventDefault(){}});h.render();
  assert.deepEqual(h.actions.at(-1),{type:"save",name:"ideas.txt",content:"A text file"});
 }finally{h.dispose();}
});
