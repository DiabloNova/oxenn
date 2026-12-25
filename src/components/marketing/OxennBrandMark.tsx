"use client";

import Image from "next/image";
import MetallicPaint from "@/components/marketing/MetallicPaint";

interface OxennBrandMarkProps {
  className?: string;
}

export function OxennBrandMark({ className = "w-9 h-9" }: OxennBrandMarkProps) {
  return (
    <span
      className={`relative inline-flex shrink-0 overflow-hidden ${className}`}
      role="img"
      aria-label="OXENN"
    >
      <Image
        src="/oxenn-mark.svg"
        alt=""
        aria-hidden="true"
        width={512}
        height={512}
        unoptimized
        className="oxenn-brand-mark-fallback absolute inset-0 h-full w-full object-contain"
      />
      <MetallicPaint
        imageSrc="/oxenn-mark.svg"
        speed={0.45}
        density={2}
        dispersion={0.18}
        scale={0.9}
        mouseTilt={0.2}
        intro={false}
        dpr={1}
        maxResolution={512}
        className="absolute inset-0"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
    </span>
  );
}
