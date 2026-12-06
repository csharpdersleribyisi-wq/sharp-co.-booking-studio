import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
        <p>
          <span className="font-display font-bold text-foreground">Sharp &amp; Co.</span> · Classic
          barbering, done properly.
        </p>
        <Link to="/admin" className="hover:text-primary">
          Owner area
        </Link>
      </div>
    </footer>
  );
}
