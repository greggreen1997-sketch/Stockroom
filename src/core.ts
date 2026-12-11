export const VERSION = '0.5.0';
export const SCHEMA = 1;
export const SCALE = 1000; // fixed-point inventory quantities, up to 3 decimal places
export const DEFAULT_MODULES = ['health','categories','meals'] as const;
export type Module = typeof DEFAULT_MODULES[number];
export type Category = {id:string; name:string; icon:string; householdId:string};
export type Product = {id:string; householdId:string; categoryId:string; name:string; quantity:number; minimum:number; increment:number; unit:string; expiry:string; brand:string; barcode:string; notes:string};
export type Ingredient = {id:string; productId:string|null; name:string; quantity:number; optional:boolean; unit?:string; source?:'auto'|'separate'};
export type Recipe = {id:string; householdId:string; name:string; servings:number; ingredients:Ingredient[]; notes:string};
export type ShoppingLine = {id:string; productId:string|null; name:string; planned:number; actual:number; checked:boolean};
export type ShoppingList = {id:string; householdId:string; name:string; lines:ShoppingLine[]};
export type Change = {productId:string; name:string; before:number; after:number};
export type Event = {id:string; householdId:string; actorId:string; timestamp:string; type:'stock'|'meal'|'shopping'|'undo'; label:string; changes:Change[]; reverses?:string};
export type ReminderPreferences={stock:boolean;frequency:number;time:string;soon:boolean;expired:boolean;badge:boolean;anchor:string;lastChecked:string|null;stockSnooze:number;holds:{key:string;until:number|null}[]};
export type Data = {schema:1; householdId:string; actorId:string; categories:Category[]; products:Product[]; recipes:Recipe[]; lists:ShoppingList[]; events:Event[]; modules:Module[]; expiryWarningDays?:number; reminders?:ReminderPreferences};
export const uid=()=>globalThis.crypto.randomUUID();
export function quantity(n:number):number {if(!Number.isFinite(n)||n<0||n>1e9||Math.abs(n*SCALE-Math.round(n*SCALE))>0.0001)throw Error('Use a non-negative quantity with up to three decimal places.');return Math.round(n*SCALE)/SCALE;}
export const add=(a:number,b:number)=>quantity((Math.round(a*SCALE)+Math.round(b*SCALE))/SCALE);
export const status=(p:Pick<Product,'quantity'|'minimum'>)=>p.quantity===0?'out':p.quantity<=p.minimum?'low':'in';
export function counts(products:Product[]){return products.reduce((a,p)=>{a[status(p)]++;a.total++;return a},{in:0,low:0,out:0,total:0});}
export const DEFAULT_CATEGORIES=[['Fridge','refrigerator'],['Freezer','snowflake'],['Food Cupboard (Essential)','archive'],['Food Cupboard (Non-Essential)','cookie'],['Kitchen Cleaning','spray'],['Bathroom Cleaning','bath'],['Laundry','laundry'],['Toiletries','droplets']];
export function initial():Data {const householdId=uid();return {schema:1,householdId,actorId:uid(),categories:DEFAULT_CATEGORIES.map(([name,icon])=>({id:uid(),householdId,name,icon})),products:[],recipes:[],lists:[],events:[],modules:[...DEFAULT_MODULES]};}
export function recordStock(d:Data,id:string,next:number,operationId=uid()):Data {if(d.events.some(e=>e.id===operationId))return d;next=quantity(next);const p=d.products.find(x=>x.id===id);if(!p)throw Error('Product not found.');if(p.quantity===next)return d;return {...d,products:d.products.map(x=>x.id===id?{...x,quantity:next}:x),events:[{id:operationId,householdId:d.householdId,actorId:d.actorId,timestamp:new Date().toISOString(),type:'stock',label:p.name,changes:[{productId:id,name:p.name,before:p.quantity,after:next}]},...d.events]};}
export function undo(d:Data,eventId:string,operationId=uid()):Data {if(d.events.some(e=>e.id===operationId))return d;const e=d.events.find(x=>x.id===eventId);if(!e||!e.changes.length||e.type==='undo'||d.events.some(x=>x.reverses===eventId))throw Error('This change cannot be reversed again.');const changes=e.changes.map(c=>{const p=d.products.find(x=>x.id===c.productId);if(!p)throw Error('A product was deleted.');return {productId:p.id,name:p.name,before:p.quantity,after:add(p.quantity,c.before-c.after)};});return {...d,products:d.products.map(p=>{const c=changes.find(x=>x.productId===p.id);return c?{...p,quantity:c.after}:p}),events:[{id:operationId,householdId:d.householdId,actorId:d.actorId,timestamp:new Date().toISOString(),type:'undo',label:`Undo: ${e.label}`,changes,reverses:e.id},...d.events]};}
export function putProduct(d:Data,p:Product):Data {const clean={...p,name:p.name.trim(),quantity:quantity(p.quantity),minimum:quantity(p.minimum),increment:quantity(p.increment)};if(!clean.name||!clean.increment||p.householdId!==d.householdId||!d.categories.some(c=>c.id===p.categoryId))throw Error('Enter a name, category and positive adjustment amount.');const old=d.products.find(x=>x.id===p.id);if(old){const changed=recordStock(d,p.id,clean.quantity);return {...changed,products:changed.products.map(x=>x.id===p.id?clean:x)};}return {...d,products:[...d.products,clean]};}
export function removeProduct(d:Data,id:string):Data {if(d.recipes.some(r=>r.ingredients.some(i=>i.productId===id))||d.lists.some(l=>l.lines.some(i=>i.productId===id)))throw Error('Remove recipe and shopping links first.');return {...d,products:d.products.filter(p=>p.id!==id)};}
export function removeCategory(d:Data,id:string):Data {if(d.products.some(p=>p.categoryId===id))throw Error('Move or delete the products in this category first.');return {...d,categories:d.categories.filter(c=>c.id!==id)};}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown):x is string=>typeof x==='string';
const nonempty=(x:unknown):x is string=>str(x)&&!!x.trim();
const validQty=(x:unknown)=>{try{return typeof x==='number'&&quantity(x)===x}catch{return false}};
const unique=(xs:{id:string}[])=>new Set(xs.map(x=>x.id)).size===xs.length;
export function validate(value:unknown):Data {
 if(!obj(value)||value.schema!==SCHEMA||!nonempty(value.householdId)||!nonempty(value.actorId))throw Error('Unsupported Stockroom backup.');
 const d=value as unknown as Data;const scoped=(x:unknown)=>obj(x)&&nonempty(x.id)&&x.householdId===d.householdId;
 if(!Array.isArray(d.categories)||!d.categories.every(c=>scoped(c)&&nonempty(c.name)&&str(c.icon))||!unique(d.categories))throw Error('Invalid categories.');
 const refs=new Set(d.categories.map(c=>c.id));
 if(!Array.isArray(d.products)||!d.products.every(p=>scoped(p)&&nonempty(p.name)&&refs.has(p.categoryId)&&validQty(p.quantity)&&validQty(p.minimum)&&validQty(p.increment)&&p.increment>0&&[p.unit,p.expiry,p.brand,p.barcode,p.notes].every(str))||!unique(d.products))throw Error('Invalid products.');
 const productIds=new Set(d.products.map(p=>p.id));
 if(!Array.isArray(d.recipes)||!d.recipes.every(r=>scoped(r)&&nonempty(r.name)&&Number.isInteger(r.servings)&&r.servings>0&&str(r.notes)&&Array.isArray(r.ingredients)&&r.ingredients.every(i=>obj(i)&&nonempty(i.id)&&nonempty(i.name)&&(i.productId===null||productIds.has(i.productId))&&validQty(i.quantity)&&i.quantity>0&&typeof i.optional==='boolean'&&(i.unit===undefined||str(i.unit))&&(i.source===undefined||(i.productId===null&&['auto','separate'].includes(i.source))))&&unique(r.ingredients))||!unique(d.recipes))throw Error('Invalid recipes.');
 if(!Array.isArray(d.lists)||!d.lists.every(l=>scoped(l)&&nonempty(l.name)&&Array.isArray(l.lines)&&l.lines.every(i=>obj(i)&&nonempty(i.id)&&nonempty(i.name)&&(i.productId===null||productIds.has(i.productId))&&validQty(i.planned)&&i.planned>0&&validQty(i.actual)&&typeof i.checked==='boolean')&&unique(l.lines))||!unique(d.lists))throw Error('Invalid shopping lists.');
 if(!Array.isArray(d.events)||!d.events.every(e=>scoped(e)&&nonempty(e.actorId)&&str(e.timestamp)&&Number.isFinite(Date.parse(e.timestamp))&&['stock','meal','shopping','undo'].includes(e.type)&&str(e.label)&&(e.reverses===undefined||str(e.reverses))&&Array.isArray(e.changes)&&(e.changes.length>0||e.type==='meal'||e.type==='shopping')&&e.changes.every(c=>obj(c)&&nonempty(c.productId)&&str(c.name)&&validQty(c.before)&&validQty(c.after))&&new Set(e.changes.map(c=>c.productId)).size===e.changes.length)||!unique(d.events))throw Error('Invalid activity history.');
 const reversed=d.events.filter(e=>e.reverses);if(new Set(reversed.map(e=>e.reverses)).size!==reversed.length||reversed.some(e=>e.type!=='undo'||!d.events.some(x=>x.id===e.reverses&&x.type!=='undo')))throw Error('Invalid undo history.');
 if(!Array.isArray(d.modules)||d.modules.some(x=>!DEFAULT_MODULES.includes(x))||new Set(d.modules).size!==d.modules.length)throw Error('Invalid dashboard settings.');
 if(d.expiryWarningDays!==undefined&&(!Number.isInteger(d.expiryWarningDays)||d.expiryWarningDays<0||d.expiryWarningDays>30))throw Error('Invalid expiry warning period.');
 if(d.reminders!==undefined&&!validReminderPreferences(d.reminders))throw Error('Invalid notification preferences.');
 return structuredClone(d);
}
export function exportBackup(d:Data){return JSON.stringify({app:'Stockroom',version:VERSION,exportedAt:new Date().toISOString(),data:validate(d)},null,2);}
export function parseBackup(text:string):Data {const b:unknown=JSON.parse(text);if(!obj(b)||b.app!=='Stockroom')throw Error('Not a Stockroom backup.');return validate(b.data);}

export const DEFAULT_EXPIRY_WARNING_DAYS=3;
export function localDate(date=new Date()):string{return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
function calendarDay(value:string):number|null {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const time=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?time/86400000:null;
}
export function expiryAlerts(products:Product[],warningDays=DEFAULT_EXPIRY_WARNING_DAYS,today=localDate()){
 const now=calendarDay(today);if(now===null)throw Error('Invalid calendar date.');
 return products.flatMap(p=>{
  const day=calendarDay(p.expiry);if(p.quantity<=0||day===null)return [];
  const remaining=day-now;
  return remaining<=warningDays?[{product:p,remaining}]:[];
 }).sort((a,b)=>a.remaining-b.remaining||a.product.name.localeCompare(b.product.name));
}
export function reorderCategory(d:Data,id:string,target:number):Data{
 const from=d.categories.findIndex(c=>c.id===id);
 if(from<0||!Number.isInteger(target)||target<0||target>=d.categories.length)throw Error('Invalid category order.');
 if(from===target)return d;
 const categories=[...d.categories];const [item]=categories.splice(from,1);categories.splice(target,0,item);
 return {...d,categories};
}

export function putRecipe(d:Data,r:Recipe):Data{
 const clean={...r,name:r.name.trim(),notes:r.notes.trim(),ingredients:r.ingredients.map(i=>({...i,name:i.name.trim(),quantity:quantity(i.quantity),...(i.unit!==undefined?{unit:i.unit.trim()}:{})}))};
 if(clean.householdId!==d.householdId||!clean.name||!Number.isSafeInteger(clean.servings)||clean.servings<1||clean.servings>1000||!clean.ingredients.length||clean.ingredients.some(i=>!i.name||i.quantity<=0||(i.productId!==null&&!d.products.some(p=>p.id===i.productId))))throw Error('Enter a recipe name, 1–1000 base servings and valid ingredients.');
 const next={...d,recipes:d.recipes.some(x=>x.id===r.id)?d.recipes.map(x=>x.id===r.id?clean:x):[...d.recipes,clean]};
 return validate(next);
}
export function removeRecipe(d:Data,id:string):Data{return {...d,recipes:d.recipes.filter(r=>r.id!==id)}}
export function ingredientSource(i:Ingredient):'tracked'|'auto'|'separate'{return i.productId!==null?'tracked':i.source==='auto'?'auto':'separate'}
const normal=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
export function ingredientMatch(d:Data,i:Ingredient):{product?:Product;issue?:string}{
 if(i.productId!==null)return {product:d.products.find(p=>p.id===i.productId)};
 if(ingredientSource(i)!=='auto')return {};
 const matches=d.products.filter(p=>normal(p.name)===normal(i.name));
 if(matches.length>1)return {issue:'Multiple inventory products match '+i.name+'. Choose the correct tracked product in Edit recipe.'};
 if(matches.length===1){const p=matches[0];if(i.unit?.trim()&&normal(i.unit)!==normal(p.unit))return {issue:'Unit mismatch for '+i.name+'. Check the units and choose the correct tracked product in Edit recipe.'};return {product:p}}
 return {};
}
export type MealNeed={productId:string|null;name:string;unit:string;needed:number;available:number|null;missing:number;ingredientIds:string[]};
export function mealPlan(d:Data,r:Recipe,servings=r.servings,selectedOptional:string[]=[]){
 if(!Number.isSafeInteger(servings)||servings<1||servings>1000||!Number.isSafeInteger(r.servings)||r.servings<1)throw Error('Choose 1–1000 servings.');
 const groups=new Map<string,{productId:string|null;name:string;unit:string;base:number;ingredientIds:string[]}>();
 const conflicts:{ingredient:Ingredient;message:string}[]=[];
 for(const i of r.ingredients){
  if(i.optional&&!selectedOptional.includes(i.id))continue;
  const match=ingredientMatch(d,i),p=match.product;
  if(match.issue){conflicts.push({ingredient:i,message:match.issue});continue;}
  if(i.productId!==null&&!p)throw Error('A linked product is missing.');
  const name=p?.name??i.name,unit=p?.unit??i.unit??'';
  const key=p?'p:'+p.id:'e:'+JSON.stringify([name.trim().toLowerCase(),unit.trim().toLowerCase()]);
  const prev=groups.get(key);
  if(prev){prev.base=add(prev.base,i.quantity);prev.ingredientIds.push(i.id)}
  else groups.set(key,{productId:p?.id??null,name,unit,base:i.quantity,ingredientIds:[i.id]});
 }
 const needs:MealNeed[]=Array.from(groups.values()).map(g=>{
  const needed=quantity(Math.max(1,Math.round(Math.round(g.base*SCALE)*servings/r.servings))/SCALE);
  const available=g.productId===null?null:d.products.find(p=>p.id===g.productId)!.quantity;
  return {productId:g.productId,name:g.name,unit:g.unit,needed,available,missing:available===null?needed:Math.max(0,Math.round((needed-available)*SCALE)/SCALE),ingredientIds:g.ingredientIds}
 });
 const tracked=needs.filter(n=>n.productId!==null),extras=needs.filter(n=>n.productId===null);
 return {needs,tracked,extras,conflicts,shortages:tracked.filter(n=>n.missing>0),ready:conflicts.length===0&&tracked.every(n=>n.missing===0)&&extras.length===0};
}
export function cookMeal(d:Data,id:string,servings:number,selectedOptional:string[],confirmedExtras:boolean,operationId:string=uid()):Data{
 if(d.events.some(e=>e.id===operationId))return d;
 const r=d.recipes.find(r=>r.id===id);if(!r)throw Error('Recipe not found.');
 const plan=mealPlan(d,r,servings,selectedOptional);
 if(plan.conflicts.length)throw Error(plan.conflicts[0].message);
 if(plan.shortages.length)throw Error('Not enough stock. Review ingredients before cooking.');
 if(plan.extras.length&&!confirmedExtras)throw Error('Confirm that the separate ingredients are available.');
 const changes=plan.tracked.map(n=>({productId:n.productId!,name:n.name,before:n.available!,after:add(n.available!,-n.needed)}));
 return {...d,products:d.products.map(p=>{const c=changes.find(c=>c.productId===p.id);return c?{...p,quantity:c.after}:p}),events:[{id:operationId,householdId:d.householdId,actorId:d.actorId,timestamp:new Date().toISOString(),type:'meal',label:r.name+' · '+servings+' serving'+(servings===1?'':'s'),changes},...d.events]};
}
export function queueMealShortages(d:Data,id:string,servings:number,selectedOptional:string[]=[]):Data{
 const r=d.recipes.find(r=>r.id===id);if(!r)throw Error('Recipe not found.');
 const plan=mealPlan(d,r,servings,selectedOptional);if(plan.conflicts.length)throw Error(plan.conflicts[0].message);
 const items=[...plan.shortages,...plan.extras];
 if(!items.length)return d;
 const existing=d.lists.find(l=>l.name==='Recipe shopping');
 const list:ShoppingList=existing?{...existing,lines:existing.lines.map(l=>({...l}))}:{id:uid(),householdId:d.householdId,name:'Recipe shopping',lines:[]};
 for(const n of items){
  const name=n.productId===null&&n.unit?n.name+' ('+n.unit+')':n.name;
  const old=list.lines.find(l=>!l.checked&&(n.productId!==null?l.productId===n.productId:l.productId===null&&l.name.toLowerCase()===name.toLowerCase()));
  if(old){old.planned=Math.max(old.planned,n.missing)}
  else list.lines.push({id:uid(),productId:n.productId,name,planned:n.missing,actual:0,checked:false});
 }
 return {...d,lists:existing?d.lists.map(l=>l.id===existing.id?list:l):[...d.lists,list]};
}

/** Save one ingredient into the unsaved recipe draft; never changes inventory. */
export function stageIngredient(d:Data,r:Recipe,i:Ingredient):Recipe{
 const product=i.productId===null?undefined:d.products.find(p=>p.id===i.productId);
 if(i.productId!==null&&!product)throw Error('Choose an inventory product.');
 const name=product?.name??i.name.trim(),amount=quantity(i.quantity);
 if(!name||amount<=0)throw Error('Enter an ingredient name and a positive quantity.');
 const clean:Ingredient={id:i.id,productId:i.productId,name,quantity:amount,optional:i.optional,...(product?{}:{unit:i.unit?.trim()??'',source:i.source==='auto'?'auto':'separate'})};
 return {...r,ingredients:r.ingredients.some(x=>x.id===i.id)?r.ingredients.map(x=>x.id===i.id?clean:x):[...r.ingredients,clean]};
}

export function putShoppingList(d:Data,id:string,name:string):Data{
 name=name.trim();if(!name)throw Error('Enter a list name.');
 if(d.lists.some(l=>l.id!==id&&l.name.toLowerCase()===name.toLowerCase()))throw Error('A list with that name already exists.');
 const old=d.lists.find(l=>l.id===id);
 return {...d,lists:old?d.lists.map(l=>l.id===id?{...l,name}:l):[...d.lists,{id,householdId:d.householdId,name,lines:[]}]};
}
function changeList(d:Data,id:string,fn:(l:ShoppingList)=>ShoppingList):Data{
 const list=d.lists.find(l=>l.id===id);if(!list)throw Error('Shopping list not found.');
 return {...d,lists:d.lists.map(l=>l.id===id?fn(l):l)};
}
export function addShoppingItem(d:Data,listId:string,productId:string|null,name:string,amount:number):Data{
 amount=quantity(amount);const p=productId===null?undefined:d.products.find(p=>p.id===productId);
 if(productId!==null&&!p)throw Error('Choose an inventory product.');
 name=p?.name??name.trim();if(!name||amount<=0)throw Error('Enter an item and positive quantity.');
 return changeList(d,listId,l=>{
  const old=l.lines.find(i=>!i.checked&&(productId!==null?i.productId===productId:i.productId===null&&i.name.trim().toLowerCase()===name.toLowerCase()));
  return {...l,lines:old?l.lines.map(i=>i.id===old.id?{...i,planned:add(i.planned,amount)}:i):[...l.lines,{id:uid(),productId,name,planned:amount,actual:0,checked:false}]};
 });
}
export function editShoppingLine(d:Data,listId:string,lineId:string,patch:{planned?:number;actual?:number;checked?:boolean}):Data{
 return changeList(d,listId,l=>{
  const i=l.lines.find(i=>i.id===lineId);if(!i)throw Error('Shopping item not found.');
  const planned=quantity(patch.planned??i.planned),checked=patch.checked??i.checked;
  if(planned<=0)throw Error('Enter a positive planned quantity.');
  if(i.checked&&patch.planned!==undefined)throw Error('Uncollect this item before changing its planned quantity.');
  const actual=checked?quantity(patch.actual??(i.checked?i.actual:planned)):0;
  if(checked&&actual<=0)throw Error('Enter a positive purchased quantity.');
  return {...l,lines:l.lines.map(x=>x.id===lineId?{...i,planned,actual,checked}:x)};
 });
}
export function removeShoppingLine(d:Data,listId:string,lineId:string):Data{return changeList(d,listId,l=>({...l,lines:l.lines.filter(i=>i.id!==lineId)}))}
export function stockSuggestions(d:Data){
 return d.products.filter(p=>status(p)!=='in').map(p=>{
  const target=Math.min(1e9,Math.round((p.minimum+p.increment)*SCALE)/SCALE);
  const queued=d.lists.flatMap(l=>l.lines).filter(i=>i.productId===p.id).reduce((sum,i)=>sum+(i.checked?Math.max(i.planned,i.actual):i.planned),0);
  return {product:p,amount:Math.max(0,Math.round((Math.max(p.increment,target-p.quantity)-queued)*SCALE)/SCALE)};
 }).filter(x=>x.amount>0).sort((a,b)=>a.product.name.localeCompare(b.product.name));
}
export function shoppingReview(d:Data,listId:string){
 const l=d.lists.find(l=>l.id===listId);if(!l)throw Error('Shopping list not found.');
 const collected=l.lines.filter(i=>i.checked&&i.actual>0);
 const changes:Change[]=[];
 for(const i of collected){
  if(i.productId===null)continue;
  const p=d.products.find(p=>p.id===i.productId);if(!p)throw Error('A linked product is missing.');
  const old=changes.find(c=>c.productId===p.id);
  if(old)old.after=add(old.after,i.actual);
  else changes.push({productId:p.id,name:p.name,before:p.quantity,after:add(p.quantity,i.actual)});
 }
 const remaining=l.lines.flatMap(i=>{
  if(!i.checked||i.actual<=0)return [{...i,checked:false,actual:0}];
  const left=Math.max(0,Math.round((i.planned-i.actual)*SCALE)/SCALE);
  return left>0?[{...i,planned:left,actual:0,checked:false}]:[];
 });
 return {list:l,collected,changes,remaining};
}
export function finishShopping(d:Data,listId:string,operationId:string=uid()):Data{
 if(d.events.some(e=>e.id===operationId))return d;
 const review=shoppingReview(d,listId);if(!review.collected.length)throw Error('Collect at least one item first.');
 const next={...d,products:d.products.map(p=>{const c=review.changes.find(c=>c.productId===p.id);return c?{...p,quantity:c.after}:p}),lists:d.lists.map(l=>l.id===listId?{...l,lines:review.remaining}:l),events:[{id:operationId,householdId:d.householdId,actorId:d.actorId,timestamp:new Date().toISOString(),type:'shopping' as const,label:review.list.name+' · '+review.collected.length+' purchased item'+(review.collected.length===1?'':'s'),changes:review.changes},...d.events]};
 return validate(next);
}

export const REMINDER_FREQUENCIES=[1,2,3,7,14,30];
export function reminderPreferences(d:Data,now=new Date()):ReminderPreferences{
 return d.reminders??{stock:false,frequency:7,time:'18:00',soon:false,expired:false,badge:false,anchor:localDate(now),lastChecked:null,stockSnooze:0,holds:[]};
}
function validReminderPreferences(p:unknown):boolean{
 if(!obj(p))return false;
 const date=(v:unknown)=>str(v)&&calendarDay(v)!==null;
 const instant=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=8640000000000000;
 return [p.stock,p.soon,p.expired,p.badge].every(v=>typeof v==='boolean')&&typeof p.frequency==='number'&&REMINDER_FREQUENCIES.includes(p.frequency)&&str(p.time)&&/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(p.time)&&date(p.anchor)&&(p.lastChecked===null||date(p.lastChecked))&&instant(p.stockSnooze)&&Array.isArray(p.holds)&&p.holds.every(h=>obj(h)&&nonempty(h.key)&&(h.until===null||instant(h.until)))&&new Set(p.holds.map(h=>h.key)).size===p.holds.length;
}
export function updateReminderPreferences(d:Data,patch:Partial<Pick<ReminderPreferences,'stock'|'frequency'|'time'|'soon'|'expired'|'badge'>>,now=new Date()):Data{
 const old=reminderPreferences(d,now),next={...old,...patch};
 if(patch.stock===true&&!old.stock){next.anchor=localDate(now);next.stockSnooze=0}
 if(patch.stock===false||patch.frequency!==undefined||patch.time!==undefined)next.stockSnooze=0;
 if(!validReminderPreferences(next))throw Error('Invalid notification preferences.');
 return {...d,reminders:next};
}
export function reminderState(d:Data,now=new Date()){
 const prefs=reminderPreferences(d,now);
 const day=calendarDay(prefs.anchor)!+prefs.frequency;
 const dueDate=new Date(day*86400000).toISOString().slice(0,10);
 const due=localDate(now)>dueDate||(localDate(now)===dueDate&&now.getHours()*60+now.getMinutes()>=Number(prefs.time.slice(0,2))*60+Number(prefs.time.slice(3)));
 const stock=prefs.stock&&due&&now.getTime()>=prefs.stockSnooze;
 const expiry=expiryAlerts(d.products,d.expiryWarningDays??DEFAULT_EXPIRY_WARNING_DAYS,localDate(now)).flatMap(a=>{
  const kind=a.remaining<0?'expired':'soon';
  if(!prefs[kind])return [];
  const key=JSON.stringify([a.product.id,a.product.expiry,kind]);
  const hold=prefs.holds.find(h=>h.key===key);
  if(hold&&(hold.until===null||hold.until>now.getTime()))return [];
  return [{...a,kind,key}];
 });
 const soon=expiry.filter(a=>a.kind==='soon'),expired=expiry.filter(a=>a.kind==='expired');
 return {prefs,dueDate,stock,soon,expired,count:Number(stock)+soon.length+expired.length};
}
export function resolveStockReminder(d:Data,action:'checked'|'snooze'|'dismiss',now=new Date()):Data{
 const p=reminderPreferences(d,now);
 if(action==='snooze')return {...d,reminders:{...p,stockSnooze:now.getTime()+86400000}};
 return {...d,reminders:{...p,anchor:localDate(now),stockSnooze:0,lastChecked:action==='checked'?localDate(now):p.lastChecked}};
}
export function resolveExpiryReminder(d:Data,kind:'soon'|'expired',action:'snooze'|'dismiss',now=new Date()):Data{
 const state=reminderState(d,now),keys=new Set(state[kind].map(a=>a.key));
 if(!keys.size)return d;
 return {...d,reminders:{...state.prefs,holds:[...state.prefs.holds.filter(h=>!keys.has(h.key)),...Array.from(keys,key=>({key,until:action==='dismiss'?null:now.getTime()+86400000}))]}};
}
/** Remove obsolete holds when a product is deleted, used up or its expiry changes. */
export function reconcileReminders(d:Data):Data{
 if(!d.reminders?.holds.length)return d;
 const keys=new Set(d.products.filter(p=>p.quantity>0&&calendarDay(p.expiry)!==null).flatMap(p=>['soon','expired'].map(k=>JSON.stringify([p.id,p.expiry,k]))));
 const holds=d.reminders.holds.filter(h=>keys.has(h.key));
 return holds.length===d.reminders.holds.length?d:{...d,reminders:{...d.reminders,holds}};
}
