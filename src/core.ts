export const VERSION = '0.2.0';
export const SCHEMA = 1;
export const SCALE = 1000; // fixed-point inventory quantities, up to 3 decimal places
export const DEFAULT_MODULES = ['health','categories','meals'] as const;
export type Module = typeof DEFAULT_MODULES[number];
export type Category = {id:string; name:string; icon:string; householdId:string};
export type Product = {id:string; householdId:string; categoryId:string; name:string; quantity:number; minimum:number; increment:number; unit:string; expiry:string; brand:string; barcode:string; notes:string};
export type Ingredient = {id:string; productId:string|null; name:string; quantity:number; optional:boolean};
export type Recipe = {id:string; householdId:string; name:string; servings:number; ingredients:Ingredient[]; notes:string};
export type ShoppingLine = {id:string; productId:string|null; name:string; planned:number; actual:number; checked:boolean};
export type ShoppingList = {id:string; householdId:string; name:string; lines:ShoppingLine[]};
export type Change = {productId:string; name:string; before:number; after:number};
export type Event = {id:string; householdId:string; actorId:string; timestamp:string; type:'stock'|'meal'|'shopping'|'undo'; label:string; changes:Change[]; reverses?:string};
export type Data = {schema:1; householdId:string; actorId:string; categories:Category[]; products:Product[]; recipes:Recipe[]; lists:ShoppingList[]; events:Event[]; modules:Module[]; expiryWarningDays?:number};
export const uid=()=>globalThis.crypto.randomUUID();
export function quantity(n:number):number {if(!Number.isFinite(n)||n<0||n>1e9||Math.abs(n*SCALE-Math.round(n*SCALE))>0.0001)throw Error('Use a non-negative quantity with up to three decimal places.');return Math.round(n*SCALE)/SCALE;}
export const add=(a:number,b:number)=>quantity((Math.round(a*SCALE)+Math.round(b*SCALE))/SCALE);
export const status=(p:Pick<Product,'quantity'|'minimum'>)=>p.quantity===0?'out':p.quantity<=p.minimum?'low':'in';
export function counts(products:Product[]){return products.reduce((a,p)=>{a[status(p)]++;a.total++;return a},{in:0,low:0,out:0,total:0});}
export const DEFAULT_CATEGORIES=[['Fridge','refrigerator'],['Freezer','snowflake'],['Food Cupboard (Essential)','archive'],['Food Cupboard (Non-Essential)','cookie'],['Kitchen Cleaning','spray'],['Bathroom Cleaning','bath'],['Laundry','laundry'],['Toiletries','droplets']];
export function initial():Data {const householdId=uid();return {schema:1,householdId,actorId:uid(),categories:DEFAULT_CATEGORIES.map(([name,icon])=>({id:uid(),householdId,name,icon})),products:[],recipes:[],lists:[],events:[],modules:[...DEFAULT_MODULES]};}
export function recordStock(d:Data,id:string,next:number,operationId=uid()):Data {if(d.events.some(e=>e.id===operationId))return d;next=quantity(next);const p=d.products.find(x=>x.id===id);if(!p)throw Error('Product not found.');if(p.quantity===next)return d;return {...d,products:d.products.map(x=>x.id===id?{...x,quantity:next}:x),events:[{id:operationId,householdId:d.householdId,actorId:d.actorId,timestamp:new Date().toISOString(),type:'stock',label:p.name,changes:[{productId:id,name:p.name,before:p.quantity,after:next}]},...d.events]};}
export function undo(d:Data,eventId:string,operationId=uid()):Data {if(d.events.some(e=>e.id===operationId))return d;const e=d.events.find(x=>x.id===eventId);if(!e||e.type==='undo'||d.events.some(x=>x.reverses===eventId))throw Error('This change cannot be reversed again.');const changes=e.changes.map(c=>{const p=d.products.find(x=>x.id===c.productId);if(!p)throw Error('A product was deleted.');return {productId:p.id,name:p.name,before:p.quantity,after:add(p.quantity,c.before-c.after)};});return {...d,products:d.products.map(p=>{const c=changes.find(x=>x.productId===p.id);return c?{...p,quantity:c.after}:p}),events:[{id:operationId,householdId:d.householdId,actorId:d.actorId,timestamp:new Date().toISOString(),type:'undo',label:`Undo: ${e.label}`,changes,reverses:e.id},...d.events]};}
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
 if(!Array.isArray(d.recipes)||!d.recipes.every(r=>scoped(r)&&nonempty(r.name)&&Number.isInteger(r.servings)&&r.servings>0&&str(r.notes)&&Array.isArray(r.ingredients)&&r.ingredients.every(i=>obj(i)&&nonempty(i.id)&&nonempty(i.name)&&(i.productId===null||productIds.has(i.productId))&&validQty(i.quantity)&&i.quantity>0&&typeof i.optional==='boolean')&&unique(r.ingredients))||!unique(d.recipes))throw Error('Invalid recipes.');
 if(!Array.isArray(d.lists)||!d.lists.every(l=>scoped(l)&&nonempty(l.name)&&Array.isArray(l.lines)&&l.lines.every(i=>obj(i)&&nonempty(i.id)&&nonempty(i.name)&&(i.productId===null||productIds.has(i.productId))&&validQty(i.planned)&&i.planned>0&&validQty(i.actual)&&typeof i.checked==='boolean')&&unique(l.lines))||!unique(d.lists))throw Error('Invalid shopping lists.');
 if(!Array.isArray(d.events)||!d.events.every(e=>scoped(e)&&nonempty(e.actorId)&&str(e.timestamp)&&Number.isFinite(Date.parse(e.timestamp))&&['stock','meal','shopping','undo'].includes(e.type)&&str(e.label)&&(e.reverses===undefined||str(e.reverses))&&Array.isArray(e.changes)&&e.changes.length>0&&e.changes.every(c=>obj(c)&&nonempty(c.productId)&&str(c.name)&&validQty(c.before)&&validQty(c.after))&&new Set(e.changes.map(c=>c.productId)).size===e.changes.length)||!unique(d.events))throw Error('Invalid activity history.');
 const reversed=d.events.filter(e=>e.reverses);if(new Set(reversed.map(e=>e.reverses)).size!==reversed.length||reversed.some(e=>e.type!=='undo'||!d.events.some(x=>x.id===e.reverses&&x.type!=='undo')))throw Error('Invalid undo history.');
 if(!Array.isArray(d.modules)||d.modules.some(x=>!DEFAULT_MODULES.includes(x))||new Set(d.modules).size!==d.modules.length)throw Error('Invalid dashboard settings.');
 if(d.expiryWarningDays!==undefined&&(!Number.isInteger(d.expiryWarningDays)||d.expiryWarningDays<0||d.expiryWarningDays>30))throw Error('Invalid expiry warning period.');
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
