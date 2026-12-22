import {readFileSync} from "node:fs";
globalThis.fetch=async url=>({ok:true,json:()=>JSON.parse(readFileSync(url,"utf8"))});
globalThis.localStorage={getItem(){return null}};
let seed=777;
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);

