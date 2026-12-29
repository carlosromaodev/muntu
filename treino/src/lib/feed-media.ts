/** Fit the original image inside its measured parent, never use the native bitmap's intrinsic pixels as points. */
export function feedMediaSize(width:number,ratio:number,maxHeight=460){
 const w=Math.max(0,Math.floor(Number.isFinite(width)?width:0));
 const r=Number.isFinite(ratio)&&ratio>0?ratio:1;
 const h=Math.max(1,Math.min(maxHeight,Math.round(w/r)));
 return {width:w,height:h};
}
