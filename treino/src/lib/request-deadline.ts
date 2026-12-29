/** Transport deadline covers headers and body. Abort + rejection makes the
 * deadline deterministic even if a platform fetch does not promptly abort. */
export class DeadlineError extends Error {constructor(){super('Deadline exceeded');this.name='DeadlineError';}}
export async function boundedFetchText(url:string,init:RequestInit,deadline:number,fetcher:typeof fetch=fetch):Promise<{response:Response;body:string}>{
 const remaining=deadline-Date.now();if(remaining<=0)throw new DeadlineError();
 const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new DeadlineError());},remaining);});
  const result=(async()=>{const response=await fetcher(url,{...init,signal:controller.signal});const body=await response.text();return{response,body};})();
  return await Promise.race([result,timeout]);
 }catch(e){if(controller.signal.aborted)throw new DeadlineError();throw e;}
 finally{if(timer!==undefined)clearTimeout(timer);}
}
