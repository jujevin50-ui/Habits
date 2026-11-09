import {key,shift,scheduled,complete} from './model.js';

export function dailyProgress(habits,date=key()) {
  const due=habits.filter(h=>!h.archived&&scheduled(h,date));
  const done=due.filter(h=>complete(h,date)).length;
  return {date,total:due.length,done,percent:due.length?Math.round(done/due.length*100):null};
}

export function progressSeries(habits,days=30,until=key()) {
  return Array.from({length:days},(_,index)=>dailyProgress(habits,shift(until,index-days+1)));
}

export function progressSummary(series) {
  const total=series.reduce((sum,day)=>sum+day.total,0),done=series.reduce((sum,day)=>sum+day.done,0);
  return {total,done,percent:total?Math.round(done/total*100):null,perfectDays:series.filter(day=>day.total>0&&day.done===day.total).length};
}
