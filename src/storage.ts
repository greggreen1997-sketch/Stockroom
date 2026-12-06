import {type Data,initial,validate} from './core';
const DB='stockroom-local';const STORE='state';const KEY='household';
let connection:Promise<IDBDatabase>|undefined;
function db(){return connection??=new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Close other Stockroom windows and retry.'));});}
export async function load():Promise<Data>{const conn=await db();const data=await new Promise<unknown>((resolve,reject)=>{const req=conn.transaction(STORE,'readonly').objectStore(STORE).get(KEY);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});if(data!==undefined)return validate(data);const fresh=initial();await persist(fresh);return fresh;}
export async function persist(data:Data){const snapshot=validate(data);const conn=await db();await new Promise<void>((resolve,reject)=>{const tx=conn.transaction(STORE,'readwrite');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('Save aborted'));tx.objectStore(STORE).put(snapshot,KEY);});}
