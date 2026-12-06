import React,{useRef,useState,useEffect} from 'react';
import {GripVertical,ArrowUp,ArrowDown} from 'lucide-react';
import type {Category} from './core';

type Drag={id:string;from:number;target:number;pointer:number;startY:number;lastY:number;scroll:number;delta:number;offsets:number[];heights:number[]};
type Props={categories:Category[];disabled:boolean;edit:(c:Category)=>void;move:(id:string,to:number)=>void;icon:(name:string)=>React.ReactNode};
export default function CategoryOrder({categories,disabled,edit,move,icon}:Props){
 const list=useRef<HTMLDivElement>(null),session=useRef<Drag|null>(null),frame=useRef(0);
 const [preview,setPreview]=useState<Drag|null>(null);
 function stop(){cancelAnimationFrame(frame.current);session.current=null;}
 useEffect(()=>()=>{cancelAnimationFrame(frame.current);session.current=null},[]);
 function calculate(){
  const d=session.current;if(!d)return;
  const delta=d.lastY-d.startY+window.scrollY-d.scroll;
  const center=d.offsets[d.from]+d.heights[d.from]/2+delta;
  let target=d.from;
  for(let i=0;i<d.offsets.length;i++){
   if(i>d.from&&center>d.offsets[i]+d.heights[i]/2)target=i;
   if(i<d.from&&center<d.offsets[i]+d.heights[i]/2){target=i;break;}
  }
  d.delta=delta;d.target=target;setPreview({...d});
 }
 function scrollLoop(){
  const d=session.current;if(!d)return;
  const edge=75,h=window.innerHeight;
  const speed=d.lastY<edge?-Math.min(15,(edge-d.lastY)/5):d.lastY>h-edge?Math.min(15,(d.lastY-h+edge)/5):0;
  if(speed){const before=window.scrollY;window.scrollBy(0,speed);if(window.scrollY!==before)calculate();}
  frame.current=requestAnimationFrame(scrollLoop);
 }
 function start(e:React.PointerEvent<HTMLButtonElement>,i:number){
  if(disabled||session.current||!e.isPrimary||e.button!==0||!list.current)return;
  const rows=Array.from(list.current.children) as HTMLElement[];
  const offsets=rows.map(r=>r.getBoundingClientRect().top);
  const heights=rows.map(r=>r.getBoundingClientRect().height);
  e.preventDefault();list.current.setPointerCapture(e.pointerId);
  const d={id:categories[i].id,from:i,target:i,pointer:e.pointerId,startY:e.clientY,lastY:e.clientY,scroll:window.scrollY,delta:0,offsets,heights};
  session.current=d;setPreview({...d});frame.current=requestAnimationFrame(scrollLoop);
 }
 function finish(e:React.PointerEvent<HTMLDivElement>,save:boolean){
  const d=session.current;if(!d||d.pointer!==e.pointerId)return;
  if(save){d.lastY=e.clientY;calculate();}
  stop();setPreview(null);
  if(list.current?.hasPointerCapture(e.pointerId))list.current.releasePointerCapture(e.pointerId);
  if(save&&d.from!==d.target)move(d.id,d.target);
 }
 return <div className="category-order" ref={list}
  onPointerMove={e=>{if(session.current?.pointer===e.pointerId){session.current.lastY=e.clientY;calculate()}}}
  onPointerUp={e=>finish(e,true)} onPointerCancel={e=>finish(e,false)} onLostPointerCapture={e=>finish(e,false)}>
  {categories.map((c,i)=>{
   const d=preview;let shift=0;
   if(d){
    if(i===d.from)shift=d.delta;
    else if(d.target>d.from&&i>d.from&&i<=d.target)shift=-(d.offsets[d.from+1]-d.offsets[d.from]);
    else if(d.target<d.from&&i>=d.target&&i<d.from)shift=d.offsets[d.from]-d.offsets[d.from-1];
   }
   return <div key={c.id} className={'card category-row reorder-row '+(d?.from===i?'dragging':'')} style={{transform:shift?'translateY('+shift+'px)':undefined}}>
    {icon(c.icon)}<button className="product-label" disabled={!!d||disabled} onClick={()=>edit(c)}>{c.name}</button>
    <button className="square drag-handle" aria-label={'Drag '+c.name+' to reorder; use arrow keys to move'} disabled={disabled}
      onPointerDown={e=>start(e,i)} onKeyDown={e=>{const to=i+(e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0);if(to!==i){e.preventDefault();if(to>=0&&to<categories.length)move(c.id,to)}}}><GripVertical/></button>
    <div className="reorder-keyboard"><button disabled={disabled||i===0||!!d} aria-label={'Move '+c.name+' up'} onClick={()=>move(c.id,i-1)}><ArrowUp/></button><button disabled={disabled||i===categories.length-1||!!d} aria-label={'Move '+c.name+' down'} onClick={()=>move(c.id,i+1)}><ArrowDown/></button></div>
   </div>
  })}
 </div>
}
