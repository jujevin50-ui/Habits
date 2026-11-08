import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {quotes} from '../public/quote-library.js';
import {quoteId,quoteLink,quoteFromHash} from '../public/quote-links.js';
import {dueQuotes} from '../server/quotes.js';

test('a notification identifies its exact quote across reordering, replacement and legacy payloads',()=>{
  const quote=quotes[73],url=quoteLink(quote);
  assert.deepEqual(quoteFromHash(url.slice(1),[...quotes].reverse()),quote);
  assert.deepEqual(quoteFromHash('#quotes?id='+quoteId(quote),quotes),quote);
  const retired=quoteFromHash(url.slice(1),[]);
  assert.equal(retired.text,quote.text);assert.equal(retired.author,quote.author);
  const body=`${quote.text} — ${quote.author}`;
  assert.deepEqual(quoteFromHash('#quotes?body='+encodeURIComponent(body),quotes),quote);
  assert.equal(quoteFromHash('#quotes?body='+encodeURIComponent(body),[]).text,quote.text);
  assert.equal(quoteFromHash('#quotes?id=unknown',quotes),null);
  assert.equal(quoteFromHash(url.slice(1).replace(/id=q-[a-f0-9]+/,'id=q-0000000000000000'),[]),null);
  assert.equal(quoteFromHash('#tasks?id='+quoteId(quote),quotes),null);
});

test('each active quote has a unique content identity and fits in a push payload',()=>{
  assert.equal(new Set(quotes.map(quoteId)).size,quotes.length);
  for(const quote of quotes){
    const url=quoteLink(quote);assert.ok(url.length<2400);
    assert.deepEqual(quoteFromHash(url.slice(1),quotes),quote);
    assert.ok(Buffer.byteLength(JSON.stringify({title:'Quotes',body:`${quote.text} — ${quote.author}`,event:'quote:2026-11-08:0',tag:'quote-0',url}),'utf8')<4000);
  }
  const special={text:'Une idée : « voir & apprendre ? » <sans HTML> #ailleurs',author:'Un auteur',category:'Test'};
  assert.equal(quoteFromHash(quoteLink(special).slice(1),[]).text,special.text);
});

test('all three scheduled notification bodies match the quotation at their destination',()=>{
  const device={quotes:{enabled:true,times:['08:00','13:00','21:00']},timezone:'Europe/Paris'};
  for(const hour of ['07','12','20']){
    const notification=dueQuotes(device,new Date(`2026-11-08T${hour}:00:00Z`))[0];
    const delivered=quoteFromHash(notification.url.slice(1),quotes);
    assert.equal(notification.body,`${delivered.text} — ${delivered.author}`);
  }
});

function worker(windows=[]){
  const listeners={},shown=[],opened=[];
  const self={addEventListener:(name,handler)=>{listeners[name]=handler;},registration:{showNotification:async(title,options)=>{shown.push({title,...options});}},clients:{matchAll:async()=>windows,openWindow:async url=>{opened.push(url);}}};
  runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{self,URL,encodeURIComponent});
  async function emit(name,values){let done;listeners[name]({...values,waitUntil:p=>{done=p;}});await done;}
  return {shown,opened,emit};
}

test('service worker retains exact destinations for cold and already open apps',async()=>{
  const quote=quotes[123],url=quoteLink(quote),w=worker();
  await w.emit('push',{data:{json:()=>({title:'Quotes',body:`${quote.text} — ${quote.author}`,url})}});
  assert.equal(w.shown[0].data.url,url);
  let closed=false;
  await w.emit('notificationclick',{notification:{...w.shown[0],close(){closed=true;}}});
  assert.equal(closed,true);assert.equal(w.opened[0],url);
  const navigated=[];let focused=false;
  const open=worker([{navigate:async value=>navigated.push(value),focus:async()=>{focused=true;}}]);
  await open.emit('notificationclick',{notification:{data:{url},body:quote.text,close(){}}});
  assert.deepEqual(navigated,[url]);assert.equal(focused,true);
});

test('legacy notifications recover their visible text and external destinations stay blocked',async()=>{
  const quote=quotes[456],body=`${quote.text} — ${quote.author}`,w=worker();
  await w.emit('notificationclick',{notification:{data:{url:'/#quotes'},body,close(){}}});
  assert.equal(quoteFromHash(w.opened[0].slice(1),quotes).text,quote.text);
  for(const url of ['https://example.com','//example.com','javascript:alert(1)','/#quotes-other']){
    const rejected=worker();await rejected.emit('notificationclick',{notification:{data:{url},body,close(){}}});assert.equal(rejected.opened[0],'/');
  }
  const tasks=worker();await tasks.emit('notificationclick',{notification:{data:{url:'/#tasks'},close(){}}});assert.equal(tasks.opened[0],'/#tasks');
});

test('Humanité entries are replaced rather than renamed; all three new topics have sourced authors',()=>{
  const removed=new Set(JSON.parse(readFileSync(new URL('./fixtures/removed-humanite-ids.json',import.meta.url),'utf8')));
  assert.equal(removed.size,284);
  assert.equal(quotes.some(quote=>quote.category==='Humanité'||removed.has(quoteId(quote))),false);
  const replacements=quotes.filter(quote=>['Développement personnel','Bienveillance','Découverte du monde'].includes(quote.category));
  assert.equal(replacements.length,284);
  for(const topic of ['Développement personnel','Bienveillance','Découverte du monde'])assert.ok(replacements.filter(quote=>quote.category===topic).length>=40);
  for(const quote of replacements){assert.ok(quote.author);assert.ok(quote.sourceId);assert.ok(quote.sourceUrl);}
});
