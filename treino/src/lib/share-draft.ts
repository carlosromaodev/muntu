/** A local, bounded hand-off. No image bytes in the URL, storage or network until
 * the athlete confirms the publication in the composer. */
export type ShareDraft={image:string;width:number;height:number;caption:string;activityId?:string};
const drafts=new Map<string,ShareDraft>();let serial=0;
export function putShareDraft(d:ShareDraft){
 if(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d.image)||d.image.length>16_000_000)throw new Error('A imagem ainda não está pronta.');
 const key='cartaz-'+Date.now().toString(36)+'-'+(++serial).toString(36);
 drafts.set(key,{...d});while(drafts.size>4)drafts.delete(drafts.keys().next().value!);return key;
}
export const getShareDraft=(key?:string|null)=>key?drafts.get(key):undefined;
export const removeShareDraft=(key?:string|null)=>{if(key)drafts.delete(key);};
