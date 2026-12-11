import React,{useState} from 'react';
import {Bell,Package,CalendarClock,ChevronLeft,CheckCircle,Settings,Clock} from 'lucide-react';
import {type Data,reminderState,updateReminderPreferences,resolveStockReminder,resolveExpiryReminder,REMINDER_FREQUENCIES,DEFAULT_EXPIRY_WARNING_DAYS} from './core';
type Props={data:Data;now:Date;page:'notifications'|'notificationSettings';go:(page:'home'|'settings'|'notifications'|'notificationSettings'|'stock'|'expiry')=>void;busy:boolean;commit:(fn:(d:Data)=>Data)=>Promise<boolean>;notice:(text:string)=>void};
type BadgeNavigator=Navigator&{setAppBadge?:(count:number)=>Promise<void>;clearAppBadge?:()=>Promise<void>};
export const supportsBadge=()=>typeof (navigator as BadgeNavigator).setAppBadge==='function'&&typeof Notification!=='undefined';
export function syncBadge(enabled:boolean,count:number){
 const n=navigator as BadgeNavigator;
 if(typeof n.setAppBadge!=='function')return;
 try{const result=enabled&&count>0?n.setAppBadge(count):n.clearAppBadge?n.clearAppBadge():n.setAppBadge(0);void result.catch(()=>{})}catch{}
}
const dateLabel=(s:string)=>s.split('-').reverse().join('/');
export default function Reminders({data,now,page,go,busy,commit,notice}:Props){
 const state=reminderState(data,now),p=state.prefs;
 const [permissionBusy,setPermissionBusy]=useState(false);
 const patch=(change:Parameters<typeof updateReminderPreferences>[1])=>void commit(d=>updateReminderPreferences(d,change,new Date()));
 const toggle=(key:'stock'|'soon'|'expired',title:string,desc:string,Icon:typeof Bell)=><label className="reminder-toggle"><Icon/><span><strong>{title}</strong><small>{desc}</small></span><input className="switch" type="checkbox" checked={p[key]} disabled={busy} onChange={e=>patch({[key]:e.target.checked})}/></label>;
 const toggleBadge=async(on:boolean)=>{
  if(!on){patch({badge:false});return}
  if(!supportsBadge()){notice('App icon badges are unavailable in this browser.');return}
  setPermissionBusy(true);
  try{const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();if(permission!=='granted'){notice('Allow notifications in iPhone Settings to enable badges.');return}await commit(d=>updateReminderPreferences(d,{badge:true},new Date()))}catch{notice('Badge permission is unavailable.')}finally{setPermissionBusy(false)}
 };
 if(page==='notificationSettings')return <><button className="back" onClick={()=>go('settings')}><ChevronLeft/>Settings</button><header className="header"><div><h1>Notifications</h1><p>Local reminders</p></div></header>
 <p className="note">Reminders are checked when Stockroom is open. Scheduled lock-screen notifications will come later.</p>
 <h3>Stock reminders</h3><section className="card fields">{toggle('stock','Check inventory','Remind me to review my stock.',Package)}
 {p.stock&&<><label>Frequency<select value={p.frequency} disabled={busy} onChange={e=>patch({frequency:Number(e.target.value)})}>{REMINDER_FREQUENCIES.map(n=><option value={n} key={n}>{n===1?'Daily':n===7?'Weekly':n===14?'Fortnightly':'Every '+n+' days'}</option>)}</select></label>
 <label>Preferred time<input type="time" value={p.time} disabled={busy} onChange={e=>{if(e.target.value)patch({time:e.target.value})}}/></label><small>Next due: {dateLabel(state.dueDate)} at {p.time}{p.lastChecked?' · Last checked '+dateLabel(p.lastChecked):''}</small><button className="wide" disabled={busy} onClick={()=>void commit(d=>resolveStockReminder(d,'checked',new Date()))}><CheckCircle/>Mark inventory checked</button></>}</section>
 <h3>Expiry reminders</h3><section className="card fields">{toggle('soon','Approaching expiry','Group products due to expire.',CalendarClock)}
 <label>Advance warning<select disabled={busy} value={data.expiryWarningDays??DEFAULT_EXPIRY_WARNING_DAYS} onChange={e=>void commit(d=>({...d,expiryWarningDays:Number(e.target.value)}))}>{[0,1,2,3,5,7,14,21,30].map(n=><option key={n} value={n}>{n===0?'On date':n+' day'+(n===1?'':'s')}</option>)}</select></label>
 {toggle('expired','Expired products','Alert me when recorded dates have passed.',CalendarClock)}
 <small>The Home expiry overview remains visible even when these reminders are off.</small></section>
 <h3>App icon</h3><section className="card fields"><label className="reminder-toggle"><Bell/><span><strong>Home-screen badge</strong><small>Show the number of active reminders on supported devices.</small></span><input className="switch" type="checkbox" checked={p.badge} disabled={busy||permissionBusy||(!supportsBadge()&&!p.badge)} onChange={e=>void toggleBadge(e.target.checked)}/></label><small>{supportsBadge()?'Requires notification permission; the count updates while the app is running.':'Not supported in this browser. In-app reminders still work.'}</small>{p.badge&&typeof Notification!=='undefined'&&Notification.permission!=='granted'&&<small className="low">Notifications permission is off. Enable it in device settings.</small>}</section>
 <h3>Software updates</h3><section className="card"><small>Existing in-app update alerts remain enabled independently of reminder preferences.</small></section><footer>Stored on this device · No server or push service</footer></>;
 return <><button className="back" onClick={()=>go('home')}><ChevronLeft/>Home</button><header className="header"><div><h1>Notifications</h1><p>{state.count?state.count+' active reminder'+(state.count===1?'':'s'):'You’re all caught up'}</p></div><button className="square" aria-label="Notification settings" onClick={()=>go('notificationSettings')}><Settings/></button></header>
 {state.stock&&<section className="card fields"><div className="reminder-title"><Package/><h2>Time to check your stock</h2></div><p className="note">{p.lastChecked?'Last checked '+dateLabel(p.lastChecked):'Your inventory review is due.'}</p><button className="primary wide" onClick={()=>go('stock')}>Check stock</button><button className="wide" disabled={busy} onClick={()=>void commit(d=>resolveStockReminder(d,'checked',new Date()))}><CheckCircle/>Mark checked</button><div className="reminder-actions"><button disabled={busy} onClick={()=>void commit(d=>resolveStockReminder(d,'snooze',new Date()))}>Snooze 24h</button><button disabled={busy} onClick={()=>void commit(d=>resolveStockReminder(d,'dismiss',new Date()))}>Dismiss</button></div></section>}
 {(['expired','soon'] as const).map(kind=>state[kind].length>0&&<section className="card fields" key={kind}><div className={'reminder-title '+(kind==='expired'?'out':'low')}><CalendarClock/><h2>{kind==='expired'?'Expired products':'Approaching expiry'} · {state[kind].length}</h2></div>{state[kind].slice(0,3).map(a=><div className="need-row" key={a.key}><span>{a.product.name}</span><small>{a.remaining===0?'Today':a.remaining<0?(-a.remaining)+'d overdue':a.remaining+'d left'}</small></div>)}{state[kind].length>3&&<small>+ {state[kind].length-3} more</small>}<button className="wide" onClick={()=>go('expiry')}>View products</button><div className="reminder-actions"><button disabled={busy} onClick={()=>void commit(d=>resolveExpiryReminder(d,kind,'snooze',new Date()))}>Snooze 24h</button><button disabled={busy} onClick={()=>void commit(d=>resolveExpiryReminder(d,kind,'dismiss',new Date()))}>Dismiss</button></div></section>)}
 {!state.count&&<section className="card empty"><Bell/><h2>No active reminders</h2><p>Manage when Stockroom reminds you to check stock or expiry dates.</p><button className="wide" onClick={()=>go('notificationSettings')}>Notification settings</button></section>}</>;
}
