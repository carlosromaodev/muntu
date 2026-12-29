/** UX policy shared by screen and transport layers. Tolerant presentation;
 * strict canonical values before crossing a security or persistence boundary. */
export const UX={feedbackMs:80,skeletonAfterMs:180,workAfterMs:1000,longWaitMs:8000,requestMs:15000,uploadMs:120000} as const;
/** Accept common Angolan formatting and international prefixes without
 * accepting arbitrary letters or silently truncating invalid numbers. */
export function phoneDigits(value:string){
 const s=value.normalize('NFKC').trim();
 if(!/^[+\d\s().-]*$/.test(s))return '';
 const n=s.replace(/\D/g,'');
 return n.startsWith('00244')?n.slice(5):n.startsWith('244')?n.slice(3):n;
}
export function validAOPhone(value:string){return /^9\d{8}$/.test(phoneDigits(value));}
export function phoneHint(value:string,complete=false){
 const digits=phoneDigits(value);
 if(!value.trim())return complete?'Indica o número de telemóvel.':null;
 if(!digits||digits.length>9||digits[0]!=='9')return 'Usa um número angolano de 9 dígitos, começando por 9.';
 if(complete&&digits.length!==9)return 'Faltam '+(9-digits.length)+' dígitos.';
 return null;
}
export function normalizedUsername(value:string){return value.normalize('NFKC').trim().replace(/^@+/,'').toLowerCase();}
export function usernameError(value:string){const v=normalizedUsername(value);return /^[a-z0-9._]{3,24}$/.test(v)?null:'Usa 3 a 24 letras, números, pontos ou sublinhados.';}
export function dateIso(value:string){
 const match=/^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$/.exec(value.trim());if(!match)return null;
 const [,d,m,y]=match,day=Number(d),month=Number(m),year=Number(y);const dt=new Date(Date.UTC(year,month-1,day));
 if(year<1900||dt.getUTCDate()!==day||dt.getUTCMonth()!==month-1||dt.getUTCFullYear()!==year)return null;
 return [y,m?.padStart(2,'0'),d?.padStart(2,'0')].join('-');
}
export function lengthError(value:string,min:number,max:number){const n=value.trim().length;return n<min?'Escreve pelo menos '+min+' caracteres.':n>max?'O limite é '+max+' caracteres.':null;}
/** Integer kwanzas: accept only benign grouping, never convert ambiguous
 * decimal, negative or malformed numbers into a different payment. */
export function integerKz(value:string){
 const v=value.normalize('NFKC').trim().replace(/\s*(?:Kz|AOA)$/i,'');
 if(!/^\d+$/.test(v)&&!/^\d{1,3}(?:[ .\u00a0\u202f]\d{3})+$/.test(v))return null;
 const n=Number(v.replace(/[ .\u00a0\u202f]/g,''));return Number.isSafeInteger(n)&&n>=0?n:null;
}
export function waitState(elapsedMs:number){return elapsedMs<UX.skeletonAfterMs?'immediate':elapsedMs<UX.workAfterMs?'skeleton':elapsedMs<UX.longWaitMs?'working':'long';}
export function toggleCount(value:{total:number;meu:boolean}){return{total:Math.max(0,value.total+(value.meu?-1:1)),meu:!value.meu};}
export function clockParts(value:string):[number,number]|null{
 const m=/^(\d{1,2}):(\d{2})$/.exec(value.trim());if(!m)return null;const h=Number(m[1]),min=Number(m[2]);return h>=0&&h<24&&min>=0&&min<60?[h,min]:null;
}
export const clockError=(value:string)=>clockParts(value)?null:'Indica uma hora válida, por exemplo 06:30.';
export const moneyError=(value:string,min=0,max=50_000_000)=>{const n=integerKz(value);return n===null||n<min||n>max?'Indica um valor inteiro em Kz entre '+min.toLocaleString('pt-PT')+' e '+max.toLocaleString('pt-PT')+'.':null;};
export function canonicalIban(value:string){return value.normalize('NFKC').replace(/\s/g,'').toUpperCase();}
export function ibanError(value:string){const iban=canonicalIban(value);if(!/^AO\d{23}$/.test(iban))return 'O IBAN angolano tem AO e 23 algarismos.';const swapped=iban.slice(4)+iban.slice(0,4);let residue=0;for(const c of swapped){const digits=/[A-Z]/.test(c)?String(c.charCodeAt(0)-55):c;for(const n of digits)residue=(residue*10+Number(n))%97;}return residue===1?null:'Confirma os dígitos do IBAN.';}
