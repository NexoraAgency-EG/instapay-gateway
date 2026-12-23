import React from "react";

export function InstaPayLogo({
  variant = "light",
  className = "",
}: {
  variant?: "light" | "dark";
  className?: string;
}) {
  if (variant === "dark") {
    return (
      <div
        className={`inline-flex items-center overflow-hidden rounded-xl bg-[#48106A] px-2.5 py-1.5 shadow-sm ring-1 ring-white/15 ${className}`}
      >
        <img
          src="/logos/instapay-dark.png"
          alt="InstaPay"
          className="h-7 w-auto object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center overflow-hidden rounded-xl bg-white ${className}`}
    >
      <img
        src="/logos/instapay-light.png"
        alt="InstaPay"
        className="h-11 w-[4.5rem] object-cover"
      />
    </div>
  );
}

export function NexoraLogo({
  variant = "light",
  className = "",
  showText = true,
}: {
  variant?: "light" | "dark";
  className?: string;
  showText?: boolean;
}) {
  const iconSrc = variant === "dark" ? "/logos/nexora-light.png" : "/logos/nexora-dark.png";
  const textColor = variant === "dark" ? "text-white" : "text-ink";

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <img
        src={iconSrc}
        alt="Nexora"
        className="h-7 w-auto object-contain"
      />
      {showText && (
        <span className={`font-latin text-sm font-extrabold tracking-[0.18em] ${textColor}`}>
          NEXORA
        </span>
      )}
    </span>
  );
}
