"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

export default function CelebrationCardLink({
  href,
  className = "",
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const [isTouched, setIsTouched] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function triggerTouchAnimation() {
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsTouched(true);
    timerRef.current = setTimeout(() => {
      setIsTouched(false);
    }, 700);
  }

  return (
    <Link
      href={href}
      onTouchStart={triggerTouchAnimation}
      onTouchCancel={() => setIsTouched(false)}
      className={`${className} ${isTouched ? "is-touched" : ""}`}
    >
      {children}
    </Link>
  );
}
