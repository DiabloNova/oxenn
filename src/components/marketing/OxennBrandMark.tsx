"use client";

import { useState } from "react";
import Image from "next/image";
import MetallicPaint from "@/components/marketing/MetallicPaint";

interface OxennBrandMarkProps {
  className?: string;
}

export function OxennBrandMark({ className = "w-12 h-12" }: OxennBrandMarkProps) {
  const [showFallback, setShowFallback] = useState(false);

  return (
    <span
      className={`relative inline-flex shrink-0 overflow-hidden ${className}`}
      role="img"
      aria-label="OXENN"
    >
      {showFallback && <Image
        src="/oxenn-mark.svg"
        alt=""
        aria-hidden="true"
        width={512}
        height={512}
        unoptimized
        className="oxenn-brand-mark-fallback absolute inset-0 h-full w-full object-contain"
      />}
      <MetallicPaint
        imageSrc="/oxenn-mark.svg"
        maxResolution={512}
        onError={() => setShowFallback(true)}
        onReady={() => setShowFallback(false)}
        className="absolute inset-0"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
    </span>
  );
}
