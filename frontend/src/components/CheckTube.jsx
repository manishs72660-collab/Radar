import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMs } from '../utils';
import './CheckTube.css';

// Daayein se baayein jagah: pehli jagah gate hai jahan job execute hota hai
const SLOTS = [88, 73, 58, 43, 28, 13];

function toJob(m, now) {
  const every = m.intervalMinutes * 60000;
  const last = m.lastCheckedAt ? new Date(m.lastCheckedAt).getTime() : 0;
  const base = m.nextRunAt || (last ? last + every : now);
  const slot = base + Math.floor((now - base) / every) * every;
  const running = now - slot < 45000 && last < slot - 5000;
  return { m, running, at: running ? slot : slot + every };
}

const left = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.ceil(s / 60)}m`;
};

export default function CheckTube({ monitors }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const jobs = monitors
    .filter((m) => m.isActive && !m.sleeping)
    .map((m) => toJob(m, now))
    .sort((a, b) => b.running - a.running || a.at - b.at)
    .slice(0, SLOTS.length);
  const active = jobs.some((j) => j.running);

  // Gate khali ho to line doosri jagah se shuru hoti hai
  const offset = active ? 0 : 1;
  const stable = [...jobs].sort((a, b) => String(a.m._id).localeCompare(String(b.m._id)));

  const latest = [...monitors]
    .filter((m) => m.lastCheckedAt)
    .sort((a, b) => new Date(b.lastCheckedAt) - new Date(a.lastCheckedAt))[0];
  const failed = latest && latest.history[latest.history.length - 1] === 'DOWN';

  return (
    <section className="ct" aria-label="Check execution queue">
      <div className="ct-scroll">
        <div className={`ct-tube${active ? ' active' : ''}`}>
          <span className="ct-flow" />
          <span className="ct-gate" />
          {stable.map((job) => {
            const slot = jobs.indexOf(job) + offset;
            if (slot >= SLOTS.length) return null;
            return (
              <Link key={`${job.m._id}-${job.at}`} to={`/monitors/${job.m._id}`} className={`ct-job${job.running ? ' running' : ''}`} style={{ left: `${SLOTS[slot]}%` }}>
                <span className="ct-orb">{job.running ? 'Run' : left(job.at - now)}</span>
                <small>{job.m.name}</small>
              </Link>
            );
          })}
          <span className="ct-glass" />
        </div>
      </div>
      <div className="ct-foot">
        <span>{jobs.length ? 'Jobs move right and execute at the ring' : 'No checks are scheduled right now'}</span>
        {latest && (
          <b key={latest.lastCheckedAt} className={failed ? 'down' : ''}>
            Last: {latest.name}, {failed ? 'failed' : formatMs(latest.lastResponse)}
          </b>
        )}
      </div>
    </section>
  );
}