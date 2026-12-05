"use client";
import { ManagementPage, ListPanel, ListToolbar } from "@/components/ui/management-layout";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { reservationAssignments,type SystemSettings } from "@/lib/domain";
import { addCalendarDays,calendarCapacityWarning,calendarCongestion,calendarDates,calendarDay,calendarLanes,calendarWeek } from "@/lib/reservation-calendar";
import { Ban,ChevronLeft,ChevronRight,RefreshCw } from "lucide-react";
import { useEffect,useMemo,useRef,useState } from "react";
import { assignmentLabel,todayIso } from "../formatters";

import type { Menu,Reservation,Store } from "../types";

type Mode="month"|"week"|"stores";
type Props={reservations:Reservation[];stores:Store[];menus:Menu[];loading?:boolean;error?:boolean;detailOpen?:boolean;getAdminToken:()=>Promise<string>;onReload:(signal:AbortSignal,range:{from:string;to:string})=>Promise<SystemSettings>;onSelect:(reservation:Reservation)=>void};
const labelFor=(kind:string)=>kind==="booked"?"本予約":kind==="temporary"?"仮予約":"承認待ち";
const colorFor=(kind:string)=>kind==="booked"?"border-primary/40 bg-primary/10":kind==="temporary"?"border-warning/50 bg-warning/15":"border-dashed border-muted-foreground/50 bg-muted";
const congestionColors={available:"bg-success/10",busy:"bg-warning/10",nearLimit:"bg-destructive/10"};
function ReservationStateLegend(){
 return <div role="group" aria-label="予約の状態の凡例" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs"><span className="font-medium">予約ごとの色</span>{["booked","temporary","pending"].map(kind=><span key={kind} className="inline-flex items-center gap-1"><i aria-hidden className={`size-3 rounded-sm border ${colorFor(kind)}`}/>{labelFor(kind)}</span>)}</div>;
}
const clock=(minute:number)=>`${String(Math.floor(minute/60)).padStart(2,"0")}:${String(Math.floor(minute%60)).padStart(2,"0")}`;
export function ReservationCalendarPage({reservations,stores,menus,loading,error,detailOpen=false,getAdminToken,onReload,onSelect}:Props){
 const today=todayIso();const[mode,setMode]=useState<Mode>("month"),[anchor,setAnchor]=useState(today),[from,setFrom]=useState(today),[to,setTo]=useState(addCalendarDays(today,6)),[selectedDay,setSelectedDay]=useState<string|null>(null);
 const[settings,setSettings]=useState<SystemSettings|null>(null),[settingsError,setSettingsError]=useState(""),[settingsLoading,setSettingsLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[updatedAt,setUpdatedAt]=useState<Date|null>(null);
 const monthStart=anchor.slice(0,7)+"-01";const nextMonth=new Date(`${monthStart}T00:00:00Z`);nextMonth.setUTCMonth(nextMonth.getUTCMonth()+1);const monthEnd=addCalendarDays(nextMonth.toISOString().slice(0,10),-1);
 const dates=mode==="month"?calendarDates(calendarWeek(monthStart),addCalendarDays(calendarWeek(monthEnd),6)):mode==="week"?calendarDates(calendarWeek(anchor),addCalendarDays(calendarWeek(anchor),6)):calendarDates(from,to);
 const dateKey=dates.join(",");
 const rangeStart=dates[0]??from,rangeEnd=dates.at(-1)??to;
 const source=useRef({getAdminToken,onReload,detailOpen});source.current={getAdminToken,onReload,detailOpen};
 const refresh=useRef<()=>Promise<void>>(async()=>{});
 useEffect(()=>{
  let cancelled=false,inFlight=false;const controller=new AbortController();
  refresh.current=async()=>{
   if(inFlight||cancelled)return;
   inFlight=true;setRefreshing(true);
   try{
    const settings=await source.current.onReload(controller.signal,{from:rangeStart,to:rangeEnd});
    if(cancelled)return;
    setSettings(settings);setSettingsError("");setUpdatedAt(new Date());
   }catch{if(!cancelled)setSettingsError("最新情報を取得できませんでした。再読み込みしてください。");
   }finally{inFlight=false;if(!cancelled){setSettingsLoading(false);setRefreshing(false);}}
  };
  const revalidate=()=>{if(document.visibilityState==="visible"&&!source.current.detailOpen)void refresh.current();};
  void refresh.current();
  const interval=window.setInterval(revalidate,60000);
  window.addEventListener("focus",revalidate);document.addEventListener("visibilitychange",revalidate);
  return()=>{cancelled=true;controller.abort();window.clearInterval(interval);window.removeEventListener("focus",revalidate);document.removeEventListener("visibilitychange",revalidate);};
 },[rangeStart,rangeEnd]);
 useEffect(()=>{if(!loading)void refresh.current();},[loading]);
 const previousDetail=useRef(detailOpen);
 useEffect(()=>{if(previousDetail.current&&!detailOpen)void refresh.current();previousDetail.current=detailOpen;},[detailOpen]);
 const normalized=useMemo(()=>reservations.map(r=>({...r,menuItems:r.menuItems??(r.menu?[r.menu]:[])})),[reservations]);
 const days=useMemo(()=>dateKey?dateKey.split(",").map(date=>calendarDay(date,normalized,menus,settings??{})):[],[dateKey,normalized,menus,settings]);
 const dayDetail=selectedDay?calendarDay(selectedDay,normalized,menus,settings??{}):null;
 const byId=new Map(reservations.map(r=>[r.id,r]));
 const openReservation=(id:string)=>{const r=byId.get(id);if(r){setSelectedDay(null);onSelect(r);}};
 const shift=(direction:number)=>{if(mode==="month"){const d=new Date(`${monthStart}T00:00:00Z`);d.setUTCMonth(d.getUTCMonth()+direction);setAnchor(d.toISOString().slice(0,10));}else if(mode==="week")setAnchor(addCalendarDays(anchor,direction*7));else if(dates.length){setFrom(addCalendarDays(from,direction*dates.length));setTo(addCalendarDays(to,direction*dates.length));}};
 const hoursStart=Math.min(8,...days.flatMap(day=>[...day.entries.map(e=>Math.floor(e.start/60)),...day.blocks.map(b=>Math.floor(b.startMinute/60))]));
 const hoursEnd=Math.max(20,...days.flatMap(day=>[...day.entries.map(e=>Math.ceil(e.end/60)),...day.blocks.map(b=>Math.ceil(b.endMinute/60))]));
 const hourCount=hoursEnd-hoursStart,scale=1.2;
 const weekScroll=useRef<HTMLDivElement>(null);
 const entryStarts=days.flatMap(day=>day.entries.map(entry=>entry.start));
 const focusMinute=entryStarts.some(start=>start>=480&&start<1200)?480:entryStarts.length?Math.min(...entryStarts):480;
 const weekFocus=useRef({focusMinute,hoursStart});weekFocus.current={focusMinute,hoursStart};
 useEffect(()=>{if(mode==="week"&&weekScroll.current){const position=weekFocus.current;weekScroll.current.scrollTop=Math.max(0,(position.focusMinute-position.hoursStart*60)*1.2);}},[mode,anchor,dateKey,loading,settingsLoading]);
 const storeNames=[...new Set([...stores.map(s=>s.name),...days.flatMap(day=>day.entries.flatMap(e=>reservationAssignments(byId.get(e.reservation.id)!).map(a=>a.store)))])];
 const blockedSummary=(day:typeof days[number])=>day.blocks.map(b=>`${b.start.replace("T"," ")}〜${b.end.replace("T"," ")} ${b.reason}`).join("\n");
 return <ManagementPage className="space-y-4">
  <ListPanel>
   <ListToolbar className="items-end">
    <div role="group" aria-label="カレンダー表示" className="flex overflow-hidden rounded-md border border-input">{([["month","月間"],["week","週間"],["stores","店舗別"]]as const).map(([value,label])=><Button key={value} type="button" variant={mode===value?"default":"ghost"} aria-pressed={mode===value} className="min-h-11 rounded-none" onClick={()=>setMode(value)}>{label}</Button>)}</div>
    {mode==="month"?<label className="grid gap-1 text-xs">表示月<Input type="month" className="h-11 bg-card" value={anchor.slice(0,7)} onChange={e=>{if(e.target.value)setAnchor(e.target.value+"-01");}}/></label>:mode==="week"?<label className="grid gap-1 text-xs">表示する週<Input type="date" className="h-11 bg-card" value={anchor} onChange={e=>{if(e.target.value)setAnchor(e.target.value);}}/></label>:<div className="flex max-w-full flex-wrap gap-2"><label className="grid gap-1 text-xs">開始日<Input type="date" className="h-11 bg-card" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="grid gap-1 text-xs">終了日<Input type="date" className="h-11 bg-card" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label></div>}
    <div className="flex gap-1"><Button type="button" variant="outline" className="min-h-11" aria-label="前の期間" onClick={()=>shift(-1)} disabled={!dates.length}><ChevronLeft className="size-4"/></Button><Button type="button" variant="outline" className="min-h-11" aria-label="次の期間" onClick={()=>shift(1)} disabled={!dates.length}><ChevronRight className="size-4"/></Button></div>
    <Button type="button" variant="outline" className="min-h-11" onClick={()=>{setAnchor(today);setFrom(today);setTo(addCalendarDays(today,6));}}>今日</Button>
    <div className="ml-auto flex max-w-full items-center gap-2">
     <p role="status" aria-live="polite" className="min-w-0 text-right text-xs text-muted-foreground">{refreshing?"最新情報を取得中…":updatedAt?<><span className="inline-block">最終更新 {updatedAt.toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})}</span>{" "}<span className="inline-block">（60秒ごとに更新）</span></>:"最新情報は未取得です"}</p>
     <Button type="button" variant="ghost" aria-label="予約カレンダーを再読み込み" className="min-h-11 shrink-0" disabled={loading||refreshing} onClick={()=>void refresh.current()}><RefreshCw className={`size-4 ${refreshing?"animate-spin":""}`}/></Button>
    </div>
   </ListToolbar>
   <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-border px-4 py-3 text-xs">
    {mode!=="month"&&<ReservationStateLegend/>}
    <div role="group" aria-label="受入制限の凡例" className="flex items-center gap-2"><span className="font-medium">受入制限</span><span className="inline-flex items-center gap-1">{mode==="month"?<Ban aria-hidden="true" className="size-3 text-destructive"/>:<i aria-hidden className="size-3 rounded-sm border border-destructive/40 bg-destructive/10"/>}受入不可</span></div>
    <span className="ml-auto text-muted-foreground">全体受入上限 {settings===null?"未確認":settings.acceptanceCapacity==null?"未設定":`${settings.acceptanceCapacity}名`}</span>
   </div>
   {settingsError&&<p role="alert" className="border-b border-border p-4 text-sm text-destructive">{settingsError}</p>}
   {loading||settingsLoading?<p role="status" className="p-8 text-sm text-muted-foreground">予約カレンダーを読み込み中…</p>:error?<p role="alert" className="p-8 text-sm text-destructive">予約・店舗・メニューを取得できませんでした。再読み込みしてください。</p>:!dates.length?<p role="alert" className="p-8 text-sm text-destructive">開始日から終了日までを366日以内で指定してください。</p>:<>
   {mode==="month"&&<><div className="overflow-x-auto"><div className="grid min-w-[700px] grid-cols-7">{["月","火","水","木","金","土","日"].map(label=><div key={label} className="border-b border-border bg-background/50 p-2 text-center text-xs text-muted-foreground">{label}</div>)}{days.map(day=>{const congestion=calendarCongestion(day);const tone=congestion===null?"bg-card":congestionColors[congestion];return <button type="button" key={day.date} onClick={()=>setSelectedDay(day.date)} aria-label={`${day.date}の予約 ${day.entries.length}件 本予約最大${day.peak}名 仮予約込み${day.combinedPeak}名`} className={`relative flex min-h-24 flex-col items-start border-b border-r border-border p-2 text-left text-xs hover:ring-2 hover:ring-inset hover:ring-ring ${tone} ${day.date.slice(0,7)!==anchor.slice(0,7)?"opacity-50":""}`}><span className={`inline-flex size-6 items-center justify-center rounded-md font-semibold ${day.date===today?"bg-primary text-primary-foreground":""}`}>{Number(day.date.slice(-2))}</span>{day.blocks.length>0&&<span className="absolute right-2 top-3 inline-flex items-center gap-1 text-destructive" title={blockedSummary(day)}><Ban aria-hidden="true" className="size-3"/>受入不可</span>}{day.entries.length>0?<><span className="mt-2 block">{day.entries.length}件</span><span className="mt-1 block font-semibold">本予約 {day.peak}名</span><span className="block text-muted-foreground">本予約＋仮予約 {day.combinedPeak}名</span>{calendarCapacityWarning(day)&&<span className="mt-1 block font-semibold text-destructive">{calendarCapacityWarning(day)}</span>}{day.entries.some(e=>e.kind==="pending")&&<span className="block text-muted-foreground">承認待ちあり</span>}{day.uncertain&&<span className="block text-warning">時間未設定あり</span>}</>:<span className="mt-3 block text-muted-foreground">—</span>}</button>;})}</div></div>{settings?.acceptanceCapacity!=null&&<div className="space-y-2 px-4 py-3 text-xs text-muted-foreground">
    <p className="font-medium text-foreground">日付の背景色：混雑度（本予約＋仮予約）</p>
    <ul aria-label="日付の背景色の凡例" className="flex flex-wrap gap-x-5 gap-y-2">
     <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 shrink-0 rounded-sm border border-border bg-success/10"/>余裕あり（60%未満）</li>
     <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 shrink-0 rounded-sm border border-border bg-warning/10"/>混雑（60〜85%未満）</li>
     <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-4 shrink-0 rounded-sm border border-border bg-destructive/10"/>上限間近（85%以上）</li>
    </ul>
    <p>全体受入上限に対する最大同時利用人数で判定します。承認待ちは含みません。</p>
   </div>}</>}
   {mode==="week"&&<div ref={weekScroll} className="max-h-[72dvh] overflow-auto"><div className="grid min-w-[1000px]" style={{gridTemplateColumns:`56px ${days.map(day=>`minmax(${day.entries.length?Math.max(160,calendarLanes(day.entries,70).lanes*150):96}px,1fr)`).join(" ")}`}}><div className="sticky left-0 top-0 z-30 border-b border-border bg-card"/>{days.map(day=><button type="button" key={day.date} onClick={()=>setSelectedDay(day.date)} className="sticky top-0 z-20 border-b border-l border-border bg-card px-2 py-3 text-center text-xs"><span className="block font-semibold">{day.date.slice(5).replace("-","/")}（{["日","月","火","水","木","金","土"][new Date(`${day.date}T00:00:00Z`).getUTCDay()]}）</span><span>{day.entries.length}件</span>{calendarCapacityWarning(day)&&<span className="block font-semibold text-destructive">{calendarCapacityWarning(day)}</span>}{day.blocks.length>0&&<span className="ml-1 text-destructive">受入不可</span>}</button>)}<div className="sticky left-0 z-10 bg-card" style={{height:hourCount*60*scale+80}}>{Array.from({length:hourCount},(_,i)=><span key={i} className="absolute left-2 text-xs text-muted-foreground" style={{top:i*60*scale}}>{hoursStart+i}:00</span>)}</div>{days.map(day=>{const layout=calendarLanes(day.entries,70);return <div key={day.date} className="relative border-l border-border" style={{height:hourCount*60*scale+80}}>{Array.from({length:hourCount},(_,i)=><div key={i} aria-hidden className="absolute inset-x-0 border-t border-border" style={{top:i*60*scale}}/>)}{day.blocks.map((block,index)=><div key={index} className="absolute inset-x-0 bg-destructive/10" title={block.reason||"受入不可"} style={{top:(block.startMinute-hoursStart*60)*scale,height:(block.endMinute-block.startMinute)*scale}}/>)}{layout.items.map(entry=><button type="button" key={entry.reservation.id} title={`${entry.reservation.customer} ${clock(entry.start)}〜${clock(entry.end)} ${entry.reservation.people}名 ${labelFor(entry.kind)}${entry.uncertain?" 時間要確認":""}`} aria-label={`${entry.reservation.customer} ${entry.reservation.people}名の予約詳細`} onClick={()=>openReservation(entry.reservation.id)} className={`absolute z-10 overflow-hidden rounded-md border px-1 py-1 text-left text-xs ${colorFor(entry.kind)}`} style={{top:(entry.start-hoursStart*60)*scale,height:Math.max(80,(entry.end-entry.start)*scale),left:`calc(${entry.lane/entry.lanes*100}% + 2px)`,width:`calc(${100/entry.lanes}% - 4px)`}}><span className="block truncate font-semibold">{entry.reservation.customer}</span><span className="block truncate">{entry.uncertain?"時間要確認":`${clock(entry.start)}〜${clock(entry.end)}`}</span><span className="block truncate">{entry.reservation.people}名・{labelFor(entry.kind)}</span></button>)}</div>;})}</div></div>}
   {mode==="stores"&&<><p className="px-4 py-2 text-xs text-muted-foreground">店舗の予定と割当人数を表示します。店舗ごとの上限による混雑判定は行いません。</p><div className="max-h-[72dvh] overflow-auto"><table className="w-full text-left text-xs"><thead className="sticky top-0 z-20 bg-card"><tr><th className="sticky left-0 z-30 min-w-32 border-b border-border bg-card p-3">店舗</th>{days.map(day=><th key={day.date} className="min-w-48 border-b border-l border-border p-3"><button type="button" onClick={()=>setSelectedDay(day.date)} className="min-h-8 font-medium">{day.date}</button>{calendarCapacityWarning(day)&&<span className="block font-semibold text-destructive">{calendarCapacityWarning(day)}</span>}{day.blocks.length>0&&<span title={blockedSummary(day)} className="ml-2 text-destructive">受入不可</span>}</th>)}</tr></thead><tbody>{[...storeNames,"未割当"].map(name=><tr key={name}><th className="sticky left-0 z-10 border-b border-border bg-card p-3 align-top font-medium">{name}</th>{days.map(day=>{const entries=day.entries.flatMap(entry=>{const r=byId.get(entry.reservation.id)!,assignments=reservationAssignments(r);const people=name==="未割当"?Math.max(0,r.people-assignments.reduce((sum,a)=>sum+a.people,0)):assignments.filter(a=>a.store===name).reduce((sum,a)=>sum+a.people,0);return people>0?[{...entry,people}]:[];});return <td key={day.date} className={`border-b border-l border-border p-2 align-top ${day.blocks.length?"bg-destructive/5":"bg-card"}`}>{entries.map(entry=><button type="button" key={entry.reservation.id} onClick={()=>openReservation(entry.reservation.id)} className={`mb-2 block min-h-11 w-full rounded-md border p-2 text-left ${colorFor(entry.kind)}`}><span className="block font-medium">{entry.uncertain?"時間要確認":`${clock(entry.start)}〜${clock(entry.end)}`}</span><span className="block break-words">{entry.reservation.customer}</span><span>{entry.people}名・{labelFor(entry.kind)}</span></button>)}{!entries.length&&<span className="text-muted-foreground">—</span>}</td>;})}</tr>)}</tbody></table></div></>}
   {!days.some(day=>day.entries.length)&&<p className="border-t border-border p-4 text-sm text-muted-foreground">この期間の予約はありません。</p>}
   </>}
  </ListPanel>
  {dayDetail&&<Dialog open onOpenChange={open=>{if(!open)setSelectedDay(null);}}><DialogContent><header className="border-b border-border p-5"><DialogTitle className="text-lg font-semibold">{dayDetail.date} の予約</DialogTitle><DialogDescription className="mt-1 text-sm text-muted-foreground">本予約最大{dayDetail.peak}名 ／ 本予約＋仮予約 最大{dayDetail.combinedPeak}名</DialogDescription><div className="mt-3"><ReservationStateLegend/></div></header><div className="space-y-3 p-5">{calendarCapacityWarning(dayDetail)&&<p role="alert" className="font-semibold text-destructive">{calendarCapacityWarning(dayDetail)}（仮予約込みで{dayDetail.combinedPeak-dayDetail.capacity!}名超過）</p>}{dayDetail.blocks.map((block,i)=><p key={i} className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">受入不可：{clock(block.startMinute)}〜{clock(block.endMinute)} {block.reason}</p>)}{dayDetail.entries.map(entry=><button key={entry.reservation.id} type="button" onClick={()=>openReservation(entry.reservation.id)} className={`block min-h-11 w-full rounded-md border p-3 text-left text-sm ${colorFor(entry.kind)}`}><span className="block font-medium">{entry.reservation.customer} ／ {entry.reservation.people}名</span><span className="block text-xs">{clock(entry.start)}〜{clock(entry.end)}・{labelFor(entry.kind)}・{assignmentLabel(byId.get(entry.reservation.id)!)||"未割当"}</span>{entry.uncertain&&<span className="text-xs text-warning">利用時間を確認してください</span>}</button>)}{!dayDetail.entries.length&&<p className="text-sm text-muted-foreground">予約はありません。</p>}</div><footer className="flex justify-end border-t border-border p-4"><Button type="button" variant="outline" className="min-h-11" onClick={()=>setSelectedDay(null)}>閉じる</Button></footer></DialogContent></Dialog>}
 </ManagementPage>;
}
