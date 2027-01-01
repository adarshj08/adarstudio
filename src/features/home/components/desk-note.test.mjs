import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { deskNote } from "./desk-note.ts";

test("the paper cycles jokes only on arrival and highlights only Start", () => {
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshStandardMaterial());
  paper.name = "Paper note • creased and tattered";
  paper.material.map = new THREE.Texture({width:256,height:256});
  const lines = [];
  const ctx = {
    drawImage(){}, getImageData(){}, putImageData(){ lines.length=0; },
    measureText:()=>({width:160}), beginPath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},
    fillText(text){lines.push([text,this.fillStyle]);},
  };
  const previous = globalThis.document;
  globalThis.document = {createElement:()=>({getContext:()=>ctx})};
  try {
    const note = deskNote(paper);
    const first = lines.slice(0,3);
    const button = {matches:()=>true};
    note.update(button,false);
    assert.deepEqual(lines.slice(0,3),first);
    assert.deepEqual(lines.at(-1),["Start","#00812e"]);
    assert.equal(lines.filter(([,color])=>color==="#00812e").length,1);
    note.update(null,true);
    assert.notDeepEqual(lines.slice(0,3),first);
    assert.equal(lines.at(-1)[1],"#281e19");
    const version = note.update(null,false);
    assert.equal(note.update(null,false),version);
    assert.ok(note.update(null,true)>version);
    const joke = lines.slice();
    const music = note.update(null,false,"Track two");
    assert.deepEqual(lines.slice(0,2).map(([text])=>text),["Next song","Track two"]);
    assert.deepEqual(lines.slice(-3),joke.slice(-3));
    assert.equal(note.update(null,false,"Track two"),music);
    note.update(null,false,"Track three");
    assert.equal(lines[1][0],"Track three");
    note.update(null,false);
    assert.deepEqual(lines,joke);
  } finally {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  }
});
