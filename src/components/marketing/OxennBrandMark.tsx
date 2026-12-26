"use client";

import Image from "next/image";
import { useTheme } from "@/components/ThemeProvider";

interface OxennBrandMarkProps {
  className?: string;
  variant?: "orange" | "adaptive";
}

export function OxennBrandMark({
  className = "h-12 w-12",
  variant = "adaptive",
}: OxennBrandMarkProps) {
  const { theme } = useTheme();
  const src = variant === "orange"
    ? "/oxenn-mark.svg"
    : theme === "dark"
      ? "/oxenn-mark-light.svg"
      : "/oxenn-mark-dark.svg";

  return (
    <Image
      src={src}
      alt="OXENN"
      width={variant === "orange" ? 1200 : 400}
      height={variant === "orange" ? 1200 : 400}
      unoptimized
      className={`inline-block shrink-0 object-contain ${className}`}
    />
  );
}
