import { Headphones, House, Radio, Tv } from "lucide-react";
import { BetaTraffic } from "@/components/presence/BetaTraffic";
export type MomentTab = "today"|"listen"|"watch"|"radio";
export function MomentNav({active,watch,radio,traffic}:{active:MomentTab;watch:boolean;radio:boolean;traffic:boolean}){
 const items=[{key:"today",label:"Today",href:"/",Icon:House,show:true},{key:"listen",label:"Listen",href:"/listen",Icon:Headphones,show:true},{key:"watch",label:"Watch",href:"/watch",Icon:Tv,show:watch},{key:"radio",label:"Radio",href:"/live-radio",Icon:Radio,show:radio}] as const;
 return <header className="moment-header">
   <div className="moment-brand-row">
     <a href="/" className="moment-wordmark" aria-label="CassettePlay today"><span className="moment-mark" aria-hidden="true"><span/><span/></span>cassette<span className="moment-wordmark-accent">play.</span></a>
     <div className="moment-top-status"><span className="moment-beta-label">BETA</span>{traffic&&<BetaTraffic enabled/>}</div>
   </div>
   <nav aria-label="CassettePlay modes" className="moment-navigation">
     {items.filter(item=>item.show).map(({key,label,href,Icon})=><a key={key} href={href} aria-current={active===key?"page":undefined} className={active===key?"moment-navlink active":"moment-navlink"}><Icon size={19} aria-hidden="true"/><span>{label}</span></a>)}
   </nav>
 </header>;
}
