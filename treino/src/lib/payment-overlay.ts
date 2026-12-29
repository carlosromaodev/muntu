import {create} from 'zustand';
/** Only the foreground payment workspace owns the upper/lower payment islands. */
export const usePaymentOverlay=create<{active:boolean}>(()=>({active:false}));
let owners=0;
export function acquirePaymentOverlay(){
 owners++;usePaymentOverlay.setState({active:true});
 let released=false;
 return()=>{if(released)return;released=true;owners=Math.max(0,owners-1);usePaymentOverlay.setState({active:owners>0});};
}
