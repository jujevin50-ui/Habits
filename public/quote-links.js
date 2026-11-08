// Content-derived identity: links survive catalogue reordering and replacements.
export function quoteId(quote) {
  const value=`${quote.text}\u0000${quote.author||''}`;
  let first=2166136261,second=2246822519;
  for(let i=0;i<value.length;i++){
    first=Math.imul(first^value.charCodeAt(i),16777619);
    second=Math.imul(second^value.charCodeAt(i),3266489917);
  }
  return 'q-'+(first>>>0).toString(16).padStart(8,'0')+(second>>>0).toString(16).padStart(8,'0');
}

export function quoteLink(quote) {
  // Retain the delivered wording if this quote leaves a later catalogue.
  const params=new URLSearchParams({id:quoteId(quote),text:quote.text,author:quote.author||''});
  return '/#quotes?'+params.toString();
}

export function quoteFromHash(hash,catalogue) {
  if(!hash.startsWith('#quotes?')||hash.length>2400)return null;
  const params=new URLSearchParams(hash.slice(8)),id=params.get('id');
  if(id){
    const known=catalogue.find(quote=>quoteId(quote)===id);
    if(known)return known;
    const text=params.get('text'),author=params.get('author')||null;
    if(!text||text.length>180||author?.length>100)return null;
    const quote={text,author,category:'Citation reçue'};
    return quoteId(quote)===id?quote:null;
  }
  // Older notifications had no identity, but their visible body is still available.
  const body=params.get('body');
  if(!body||body.length>300)return null;
  const known=catalogue.find(quote=>(quote.author?`${quote.text} — ${quote.author}`:quote.text)===body);
  if(known)return known;
  const separator=body.lastIndexOf(' — '),text=separator<0?body:body.slice(0,separator),author=separator<0?null:body.slice(separator+3);
  return text.length<=180&&(!author||author.length<=100)?{text,author,category:'Citation reçue'}:null;
}
