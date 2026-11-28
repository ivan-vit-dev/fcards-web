"use client";

import { usePathname } from "next/navigation";

interface Props {
  children: React.ReactNode;
}

/**
 * A short fade-in when the page changes — enter only.
 *
 * No exit animation on purpose: an AnimatePresence "wait" exit in an App Router layout keeps the
 * old wrapper mounted while Next.js has already put the NEW page into `children`, so the new
 * page flashed inside the fading wrapper and then mounted a second time (double data load,
 * two blinks on every navigation).
 */
export function PageTransition({ children }: Props) {
  const pathname = usePathname();

  return (
    <div
      key={pathname}
      // Pages set their own max-w-*; centre that column in the content area.
      className="flex-1 flex flex-col min-h-0 [&>*]:mx-auto [&>*]:w-full animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none"
    >
      {children}
    </div>
  );
}
