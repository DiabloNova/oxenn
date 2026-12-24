"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import MetallicPaint from "@/components/marketing/MetallicPaint";
interface OxennBrandMarkProps { className?: string; }
export function OxennBrandMark({ className = "w-9 h-9" }: OxennBrandMarkProps) {
 const [webglAvailable, setWebglAvailable] = useState(false);
 useEffect(() => { const probe = document.createElement("canvas"); const context = probe.getContext("webgl2"); setWebglAvailable(Boolean(context)); context?.getExtension("WEBGL_lose_context")?.loseContext(); }, []);
 return <span className={`relative inline-flex shrink-0 overflow-hidden ${className}`} role="img" aria-label="OXENN">
 {webglAvailable ? <MetallicPaint imageSrc="/oxenn-metallic-mark.svg" speed={0.45} density={2} dispersion={0.18} scale={0.68} mouseTilt={0.2} intro={false} dpr={1} style={{ width:"100%", height:"100%" }} /> : <Image src="/oxenn-metallic-mark.svg" alt="" aria-hidden="true" width={64} height={62} unoptimized className="h-full w-full object-contain" />}
 </span>;
}
