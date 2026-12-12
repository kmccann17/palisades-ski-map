// Only derived, depth-independent masks and lighting. Never store access
// tokens, station readings, GPU resources or raw imagery here.
const version='tahoe-v1';
const ttl=7*86400000;
let opening;
function database(){
  return opening??=new Promise((resolve,reject)=>{
    const req=indexedDB.open(version,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('terrain');
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>resolve(null);
    req.onsuccess=()=>resolve(req.result);
  });
}
async function request(key,value){
  const db=await database();
  if(!db)return;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('terrain',value?'readwrite':'readonly');
    const store=tx.objectStore('terrain');
    const req=value?store.put({time:Date.now(),value},key):store.get(key);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}
export async function readCache(key,length){
  if(!key)return;
  try{
    const item=await request(key);
    if(item&&Date.now()-item.time<ttl&&item.value.length===length)return item.value;
  }catch{} // Private browsing and unavailable storage are cache misses.
}
export async function saveCache(key,value){
  if(!key)return;
  try{await request(key,value);}catch{} // A full disk must not block the map.
}
