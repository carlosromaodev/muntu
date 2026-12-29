import React from 'react';
import { View, Text } from 'react-native';
import { C } from '../theme';
import { Icon, type IconName } from '../brand';
import { Lab, P, Txt, Press } from '../ui';
/** Editorial, accessible cards used consistently across organization, partners and events. */
export function OrgPanel({label, title, detail, icon='flag', children, tone='paper', onPress}:{label?:string;title:string;detail?:string;icon?:IconName;children?:React.ReactNode;tone?:'paper'|'ink'|'warn';onPress?:()=>void}) {
 const dark=tone==='ink', warn=tone==='warn';
 const content=<><View style={{flexDirection:'row',alignItems:'center',gap:12}}><View style={{width:44,height:44,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:dark?C.dk3:warn?C.warnBg:C.sand}}><Icon name={icon} size={21} color={dark?'#edaa69':warn?C.warn:C.earth}/></View><View style={{flex:1,minWidth:0}}>{label?<Lab color={dark?'#edaa69':C.grey}>{label}</Lab>:null}<Text style={{fontFamily:'Outfit_600SemiBold',fontSize:21,letterSpacing:-.6,color:dark?C.paper:C.ink}}>{title}</Text></View>{onPress?<Icon name="chevron" size={19} color={dark?C.paper:C.grey}/>:null}</View>{detail?<Text style={{fontFamily:'Outfit_400Regular',fontSize:14,lineHeight:21,color:dark?C.dkMuted:C.grey}}>{detail}</Text>:null}{children}</>;
 const style={padding:18,borderRadius:24,gap:14,backgroundColor:dark?C.ink:C.paper,borderColor:dark?C.dkLine:C.line,borderWidth:1};
 return onPress?<Press onPress={onPress} style={style}>{content}</Press>:<View style={style}>{content}</View>;
}
export function OrgSection({title,sub,children}:{title:string;sub?:string;children:React.ReactNode}){return <View style={{gap:12,paddingTop:8}}><View style={{gap:3}}><Txt style={{fontFamily:'Outfit_600SemiBold',fontSize:19,letterSpacing:-.4}}>{title}</Txt>{sub?<P>{sub}</P>:null}</View><View style={{borderRadius:22,borderWidth:1,borderColor:C.line,padding:14,gap:12,backgroundColor:C.paper}}>{children}</View></View>}
export function validClock(s:string){return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)}
