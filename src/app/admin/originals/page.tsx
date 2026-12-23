import { notFound } from "next/navigation";
import { isOriginalsBeta } from "@/lib/originals/flag";
import { OriginalsAdmin } from "./originals-admin";
export const dynamic="force-dynamic";
export const metadata={title:"Originals operations",robots:{index:false,follow:false}};
export default function Page(){if(!isOriginalsBeta())notFound();return <OriginalsAdmin/>;}
