import React from "react";

export function InstaPayLogo({
  variant = "light",
  className = "h-8",
}: {
  variant?: "light" | "dark";
  className?: string;
}) {
  const textPrimary = variant === "dark" ? "#FFFFFF" : "#3B1464";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 185 48"
      fill="none"
      className={className}
      aria-label="InstaPay"
    >
      <defs>
        <linearGradient id="ipBadgeGrad" x1="0" y1="0" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B1464" />
          <stop offset="100%" stopColor="#6D28D9" />
        </linearGradient>
        <linearGradient id="ipArrowGrad" x1="10" y1="12" x2="34" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF8A00" />
          <stop offset="100%" stopColor="#FF4D00" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#ipBadgeGrad)" />
      <path
        d="M12.5 21H30.5L25.5 16"
        stroke="url(#ipArrowGrad)"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M35.5 27H17.5L22.5 32"
        stroke="#FFFFFF"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="56"
        y="31.5"
        fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
        fontSize="22"
        fontWeight="800"
        fill={textPrimary}
      >
        Insta<tspan fill="#FF6B00">Pay</tspan>
      </text>
    </svg>
  );
}

export function NexoraLogo({
  variant = "light",
  className = "h-7",
}: {
  variant?: "light" | "dark";
  className?: string;
}) {
  const textFill = variant === "dark" ? "#F8FAFC" : "#0F172A";
  const boxFill = variant === "dark" ? "#1E293B" : "#0F172A";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 170 44"
      fill="none"
      className={className}
      aria-label="Nexora"
    >
      <defs>
        <linearGradient id="nexoraStroke" x1="8" y1="8" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="55%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="40" height="40" rx="11" fill={boxFill} stroke="rgba(255,255,255,0.12)" />
      <path
        d="M13 31V13L29 31V13"
        stroke="url(#nexoraStroke)"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32.5" cy="13.5" r="2.3" fill="#22D3EE" />
      <text
        x="51"
        y="28.5"
        fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
        fontSize="18"
        fontWeight="800"
        letterSpacing="1.4"
        fill={textFill}
      >
        NEXORA
      </text>
    </svg>
  );
}
