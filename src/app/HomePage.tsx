import { Link } from "react-router-dom";

export default function HomePage() {
  return (
    <main className="home">
      <header className="home-header">
        <h1>Carousel Collage</h1>
        <p>Seamless, swipeable collages for Instagram.</p>
      </header>

      <div className="home-actions">
        <Link className="card card-primary" to="/editor/hero-spill-3">
          <span className="card-title">Open demo template</span>
          <span className="card-sub">3 slides · 4:5 · “Hero spill”</span>
        </Link>
        <div className="card card-disabled" aria-disabled="true">
          <span className="card-title">Templates</span>
          <span className="card-sub">Coming in M6</span>
        </div>
        <div className="card card-disabled" aria-disabled="true">
          <span className="card-title">Make your own</span>
          <span className="card-sub">Coming in M4</span>
        </div>
      </div>

      <section className="home-recent">
        <h2>Recent projects</h2>
        <p className="muted">Projects are saved on this device from M2.</p>
      </section>
    </main>
  );
}
