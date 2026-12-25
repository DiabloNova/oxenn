"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import MetallicPaint from "@/components/marketing/MetallicPaint";

interface OxennBrandMarkProps {
  className?: string;
}

const subscribeToWebGLSupport = () => () => {};
const getServerWebGLSnapshot = () => false;
let webGL2Supported: boolean | undefined;

function getWebGL2Snapshot() {
  if (webGL2Supported !== undefined) return webGL2Supported;
  if (typeof document === "undefined") return false;

  const probe = document.createElement("canvas");
  const context = probe.getContext("webgl2");
  webGL2Supported = Boolean(context);
  context?.getExtension("WEBGL_lose_context")?.loseContext();

  return webGL2Supported;
}

export function OxennBrandMark({ className = "w-9 h-9" }: OxennBrandMarkProps) {
  const webglAvailable = useSyncExternalStore(
    subscribeToWebGLSupport,
    getWebGL2Snapshot,
    getServerWebGLSnapshot
  );

  return (
    <span
      className={`relative inline-flex shrink-0 overflow-hidden ${className}`}
      role="img"
      aria-label="OXENN"
    >
      {webglAvailable ? (
        <MetallicPaint
          imageSrc="/oxenn-metallic-mark.svg"
          speed={0.45}
          density={2}
          dispersion={0.18}
          scale={0.68}
          mouseTilt={0.2}
          intro={false}
          dpr={1}
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <Image
          src="/oxenn-metallic-mark.svg"
          alt=""
          aria-hidden="true"
          width={64}
          height={62}
          unoptimized
          className="h-full w-full object-contain"
        />
      )}
    </span>
  );
}
