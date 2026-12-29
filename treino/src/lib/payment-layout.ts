/** Keep the payment above the conversation and its confirmation outside the scroll area.
 * Width uses the actual app frame; height uses the usable viewport, not bitmap pixels. */
export function paymentGeometry(frameWidth:number,windowHeight:number,top:number,bottom:number,body:number,footer=48){
 const usable=Math.max(0,windowHeight-Math.max(0,top)-Math.max(0,bottom));
 const width=Math.max(0,Math.min(372,Math.floor(frameWidth-28)));
 const fixed=106+Math.max(44,footer);
 const cap=Math.min(380,Math.floor(usable*.53),Math.max(0,usable-100));
 const height=Math.max(0,Math.min(usable,Math.max(Math.min(usable,fixed+54),Math.min(cap,fixed+Math.max(54,body)))));
 return {width,height,bodyMax:Math.max(0,height-fixed)};
}
