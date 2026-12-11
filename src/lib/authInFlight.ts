// Deduplicate concurrent metadata reads only. Never cache settled session state.
// An auth mutation invalidates the active generation, so an older response
// cannot overwrite the result of a newer read.
export function createAuthInFlightRead<K,V>(read:(key:K)=>Promise<V>){
 let generation=0;
 let active:{key:K;generation:number;promise:Promise<V>}|undefined;
 function invalidate(){generation++;active=undefined;}
 function get(key:K):Promise<V>{
  if(active&&Object.is(active.key,key)&&active.generation===generation)return active.promise;
  const started=generation;
  const promise=Promise.resolve().then(()=>read(key)).then(
   value=>started===generation?value:get(key),
   error=>{if(started!==generation)return get(key);throw error;},
  );
  const entry={key,generation:started,promise};
  active=entry;
  const clear=()=>{if(active===entry)active=undefined;};
  void promise.then(clear,clear);
  return promise;
 }
 return {get,invalidate};
}
