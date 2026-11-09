import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyProgress,progressSeries,progressSummary} from '../public/habit-progress.js';
const habit=(extra={})=>({created:'2026-11-01',days:[0,1,2,3,4,5,6],goal:1,logs:{},...extra});
test('daily completion excludes archives, rest days and habits not yet created; counters require their goal',()=>{
 const date='2026-11-09',habits=[habit({logs:{[date]:{value:1}}}),habit({goal:3,logs:{[date]:{value:2}}}),habit({archived:true}),habit({days:[2]}),habit({created:'2026-11-10'})];
 assert.deepEqual(dailyProgress(habits,date),{date,total:2,done:1,percent:50});
 habits[1].logs[date].value=3;assert.equal(dailyProgress(habits,date).percent,100);
 assert.equal(dailyProgress([],date).percent,null);
});
test('percentage graphs use scheduled occurrences, not an average biased by days off',()=>{
 const habits=[habit({days:[1],logs:{'2026-11-09':{value:1}}}),habit({created:'2026-11-09'})];
 const days=progressSeries(habits,3,'2026-11-09');
 assert.deepEqual(days.map(d=>d.date),['2026-11-07','2026-11-08','2026-11-09']);
 assert.deepEqual(days.map(d=>d.percent),[null,null,50]);
 assert.deepEqual(progressSummary(days),{total:2,done:1,percent:50,perfectDays:0});
 const varied=[{total:1,done:1},{total:3,done:0},{total:0,done:0}];assert.equal(progressSummary(varied).percent,25);assert.equal(progressSummary(varied).perfectDays,1);
});
