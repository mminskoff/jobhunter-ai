"use client";
import { useEffect, useRef, useState } from "react";

/** The company's logo over its initials; if the logo can't load, it hides and the initials show. */
export function LogoImg({ name }: { name: string }) {
  const [ok, setOk] = useState(true);
  const ref = useRef<HTMLImageElement>(null);
  // A server-rendered <img> can fail before React hydrates, so onError never fires; catch that here.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setOk(false);
  }, []);
  if (!ok) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- local cached icons of unknown size; next/image adds nothing here
    <img
      ref={ref}
      src={`/api/logos/${encodeURIComponent(name)}`}
      alt=""
      loading="lazy"
      onError={() => setOk(false)}
      className="absolute inset-0 size-full bg-white object-contain p-[3px]"
    />
  );
}
