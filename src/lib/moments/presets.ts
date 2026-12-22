export const listenPresets = {
  drive:{message:"Telugu driving songs",language:"te",minutes:45},
  relax:{message:"Peaceful Telugu melodies",language:"te",minutes:30},
  rain:{message:"Telugu rain melodies",language:"te",minutes:30},
  devotional:{message:"Morning Telugu devotional songs",language:"te",minutes:30},
  party:{message:"Energetic Telugu party music",language:"te",minutes:45},
} as const;
export type ListenPreset = (typeof listenPresets)[keyof typeof listenPresets];
export function resolveListenPreset(value:string|string[]|undefined):ListenPreset|undefined{
  return typeof value==="string" && Object.hasOwn(listenPresets,value) ? listenPresets[value as keyof typeof listenPresets] : undefined;
}
export function momentForHour(hour:number){
 if(hour>=5&&hour<10)return {label:"THE MORNING EDIT",title:"A moment of calm.",description:"Ease into the day with devotional music, melodies and the live morning station.",href:"/listen?preset=devotional",action:"Set up my morning mix",kind:"morning" as const};
 if(hour>=11&&hour<15)return {label:"THE LUNCH EDIT",title:"Lunch, sorted.",description:"A 30-minute Telugu comedy session. Less scrolling, more time for your break.",href:"/watch?meal=lunch",action:"Plan my lunch break",kind:"lunch" as const};
 if(hour>=18&&hour<23)return {label:"THE DINNER EDIT",title:"Dinner, sorted.",description:"Set aside 30 minutes for a hand-picked comedy mix that ends when the session ends.",href:"/watch?meal=dinner",action:"Plan my dinner break",kind:"dinner" as const};
 return {label:"THE PERSONAL EDIT",title:"Your moment. Your soundtrack.",description:"Choose a mood, language and time. We'll find a playlist that fits.",href:"/listen?preset=relax",action:"Find my music",kind:"listen" as const};
}
