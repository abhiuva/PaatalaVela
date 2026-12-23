import { notFound } from "next/navigation";
import { isOriginalsBeta } from "@/lib/originals/flag";
import { OriginalsPage } from "./originals-client";
export const dynamic="force-dynamic";
export const metadata={title:"Originals"};
export default function Page(){
 if(!isOriginalsBeta())notFound();
 return <OriginalsPage/>;
}
