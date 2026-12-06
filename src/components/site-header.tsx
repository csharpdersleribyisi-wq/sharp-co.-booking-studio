import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const sections = [
  { hash: "services", label: "Services" },
  { hash: "barbers", label: "Barbers" },
  { hash: "gallery", label: "Gallery" },
  { hash: "reviews", label: "Reviews" },
  { hash: "visit", label: "Visit" },
] as const;

export function Wordmark() {
  return (
    <Link to="/" className="font-display text-xl font-extrabold tracking-tight text-foreground">
      Sharp <span className="text-primary">&amp;</span> Co.
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Wordmark />
        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {sections.map((s) => (
            <Link
              key={s.hash}
              to="/"
              hash={s.hash}
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              {s.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild className="font-semibold">
            <Link to="/book">Book now</Link>
          </Button>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="font-display text-xl">Menu</SheetTitle>
              <nav aria-label="Mobile" className="mt-6 flex flex-col gap-1">
                {sections.map((s) => (
                  <SheetClose asChild key={s.hash}>
                    <Link
                      to="/"
                      hash={s.hash}
                      className="rounded-md px-3 py-3 text-base font-medium text-foreground hover:bg-accent"
                    >
                      {s.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
