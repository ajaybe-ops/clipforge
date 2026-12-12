"use client";

/**
 * SiteHeader — the bay door.
 *
 * Intent: a thin instrument rail. Wordmark in mono caps, navigation in
 * neutral sans, one bordered "New clip" key. No gradient logo, no blur,
 * no badge shouting "free forever". The product speaks for itself.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Command, Film, Github, Menu, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { GITHUB_URL } from "@/lib/site";
import { CommandPalette } from "./command-palette";

const NAV = [
  { href: "/new", label: "New" },
  { href: "/studio", label: "Studio" },
  { href: "/#pipeline", label: "Pipeline" },
  { href: "/#hardware", label: "Hardware" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMenuOpen(false);
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/new" ? pathname.startsWith("/new") || pathname.startsWith("/jobs") : pathname.startsWith(href);

  return (
    <>
      <header
        className={cn(
          "sticky top-0 z-50 w-full border-b transition-colors duration-standard",
          scrolled || menuOpen ? "border-line bg-void/95" : "border-transparent bg-transparent",
        )}
      >
        <div className="mx-auto flex h-14 w-full max-w-content items-center justify-between px-5 sm:px-6">
          <div className="flex items-center gap-7">
            <Link href="/" className="group flex items-center gap-2.5" aria-label="ClipForge home">
              <span className="grid h-6 w-6 place-items-center rounded-[4px] border border-line-strong bg-panel text-ink transition-colors group-hover:border-ink-tertiary">
                <Film className="h-3.5 w-3.5" />
              </span>
              <span className="font-mono text-[12px] font-medium uppercase tracking-[0.22em] text-ink">
                Clipforge
              </span>
            </Link>

            <nav className="hidden items-center gap-5 md:flex" aria-label="Main">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={cn(
                    "font-mono text-[11px] uppercase tracking-[0.12em] transition-colors duration-micro",
                    isActive(item.href)
                      ? "text-ink"
                      : "text-ink-tertiary hover:text-ink-secondary",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="hidden h-8 items-center gap-2 rounded-md border border-line px-2.5 text-[11px] text-ink-tertiary transition-colors duration-micro hover:border-line-strong hover:text-ink-secondary sm:flex"
            >
              <Command className="h-3 w-3" />
              <span className="font-mono uppercase tracking-[0.1em]">⌘K</span>
            </button>

            <Link
              href="/new"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-3 font-mono text-[11px] uppercase tracking-[0.1em] text-ink transition-colors duration-micro hover:border-ink-tertiary hover:bg-panel"
            >
              <Plus className="h-3 w-3" />
              New clip
            </Link>

            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="ClipForge on GitHub"
              className="grid h-8 w-8 place-items-center rounded-md text-ink-tertiary transition-colors duration-micro hover:bg-panel hover:text-ink"
            >
              <Github className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              className="grid h-8 w-8 place-items-center rounded-md text-ink-secondary transition-colors hover:bg-panel hover:text-ink md:hidden"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav
            aria-label="Mobile"
            className="border-t border-line bg-void px-5 py-3 md:hidden"
          >
            <ul className="space-y-1">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "block rounded-md px-2 py-2 font-mono text-[12px] uppercase tracking-[0.12em]",
                      isActive(item.href)
                        ? "bg-panel text-ink"
                        : "text-ink-secondary hover:bg-panel hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  );
}
