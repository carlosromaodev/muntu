/** Shared responsive geometry: all dimensions are based on the app frame, not
 * the device's full screen. Preserve 44pt targets and map/chat visibility. */
export function islandWidth(frame:number, content:number, expanded=false){
 const cap=Math.max(0,Math.min(frame-24,520));
 return Math.min(cap,Math.max(Math.min(cap,132),expanded?cap:content));
}
export function islandHeight(frame:number, content:number, reserved=160, fraction=.62){
 return Math.max(0,Math.min(content,Math.max(64,frame-reserved),Math.round(frame*fraction)));
}

/** Gap from the already reserved safe-area edge, not the physical screen top. */
export function topIslandGap(platform:string,defaultGap=8){return platform==='ios'?0:defaultGap;}

/** Transparent neutral surface; semantic state colours intentionally stay solid. */
export const IDLE_ISLAND_SURFACE='rgba(29,28,26,0.78)';
