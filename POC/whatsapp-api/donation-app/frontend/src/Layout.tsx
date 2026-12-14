import type { ReactNode } from "react";

// Same frame as donate.suct.in: white top bar with logo and name, split background, footer.
export function Layout({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="page">
      <header className="topbar">
        <a href="/">
          <img src="/logo.png" alt="Sathya Unar Charitable Trust logo" />
        </a>
        <h2>Sathya Unar Charitable Trust</h2>
      </header>
      <main className="content">
        <div className={`sus-card${wide ? " wide" : ""}`}>{children}</div>
      </main>
      <footer className="footer">
        {new Date().getFullYear()} © Sathya Unar Charitable Trust. All Rights Reserved
      </footer>
    </div>
  );
}
