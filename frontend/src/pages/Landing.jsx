import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import './landing.css';

const stats = [['Uptime', '99.9%'], ['Average response', '142ms'], ['Open incidents', '0']];
const monitors = [['Website', '98ms'], ['API', '142ms'], ['Docs', '120ms'], ['Shop', '210ms']];
const features = [
  ['Live checks', 'See each service’s status and response time on one dashboard.'],
  ['Instant alerts', 'Get a Telegram message when a service fails or recovers.'],
  ['Status pages', 'Share uptime history and incident updates with your users.'],
];
const line = 'M0 150C60 100 100 175 160 120S260 60 320 110S430 150 480 70S560 80 600 40';

export default function Landing() {
  return (
    <div className="rl">
      <header className="rl-wrap rl-header">
        <Link className="rl-brand" to="/"><Logo size={28} /> Radar</Link>
        <nav aria-label="Main">
          <a className="rl-btn" href="#features">Features</a>
          <Link className="rl-btn" to="/login">Log in</Link>
          <Link className="rl-btn lime" to="/register">Get started</Link>
        </nav>
      </header>

      <main>
        <section className="rl-wrap rl-hero">
          <h1>Your sites, always on the radar</h1>
          <p>Watch uptime and response times, and hear about it when something goes down.</p>
          <div className="rl-cta">
            <Link className="rl-btn lime" to="/register">Start monitoring</Link>
            <a className="rl-btn" href="#features">See how it works</a>
          </div>

          <div className="rl-preview" role="img" aria-label="Preview of the Radar dashboard with sample data">
            <div className="rl-dash">
              <div className="rl-side">
                <b><Logo size={20} /> Radar</b>
                {['Overview', 'Monitors', 'Incidents', 'Settings'].map((n) => <span key={n}>{n}</span>)}
              </div>
              <div className="rl-main">
                <div className="rl-stats">
                  {stats.map(([label, value]) => (
                    <div className="rl-box" key={label}><small>{label}</small><strong>{value}</strong></div>
                  ))}
                </div>
                <div className="rl-row">
                  <div className="rl-box rl-chart">
                    <h4>Response time</h4>
                    <svg viewBox="0 0 600 200" aria-hidden="true">
                      <path d="M0 50H600M0 100H600M0 150H600" stroke="#262d22" />
                      <path d={`${line}V200H0Z`} fill="rgba(198,244,90,.14)" />
                      <path className="rl-draw" pathLength="1" d={line} fill="none" stroke="#c6f45a" strokeWidth="3" />
                    </svg>
                  </div>
                  <div className="rl-box rl-list">
                    <h4>Monitors</h4>
                    {monitors.map(([name, time]) => (
                      <div key={name}><span><i>●</i> {name}</span><em>{time}</em></div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <span className="rl-chip one">● Website is up</span>
            <span className="rl-chip two">● API 142 ms</span>
            <span className="rl-chip three">● Alert sent</span>
          </div>
          <small className="rl-note">Dashboard preview with sample data</small>
        </section>

        <section className="rl-wrap rl-section" id="features">
          <div className="rl-tube" aria-hidden="true"><i /><i /><i /></div>
          <small className="rl-note">Demo animation with sample data</small>
          <h2>Everything in one view</h2>
          <div className="rl-cards">
            {features.map(([title, text]) => (
              <article key={title}><h3>{title}</h3><p>{text}</p></article>
            ))}
          </div>
        </section>

        <section className="rl-wrap rl-final">
          <h2>Know before your users do</h2>
          <Link className="rl-btn lime" to="/register">Create an account</Link>
        </section>
      </main>
    </div>
  );
}