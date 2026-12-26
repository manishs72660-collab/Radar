import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, PauseCircle, Plus, RefreshCw, Search, Server, Timer } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errorMessage } from '../api';
import { liveRefresh } from '../liveRefresh';
import MonitorRow from '../components/MonitorRow';
import MonitorModal from '../components/MonitorModal';
import { formatMs, formatPct } from '../utils';
import CheckTube from '../components/CheckTube';
const STEP = 10 * 60 * 1000;
const formatTime = (v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function ResponseTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <strong>{new Date(label).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong>
      <span>{formatMs(point.avg)} average response</span>
      {point.down > 0 && <span className="text-down">{point.down} failed {point.down === 1 ? 'check' : 'checks'}</span>}
    </div>
  );
}

function StatCard({ label, value, note, icon: Icon, featured, alert }) {
  return (
    <article className={`ix-card ix-stat${featured ? ' featured' : ''}${alert ? ' alert' : ''}`}>
      <span className="ix-icon"><Icon size={18} aria-hidden="true" /></span>
      <span className="ix-label">{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

// Bubble positions, biggest first
const SPOTS = [[50, 44], [73, 70], [26, 68], [77, 25]];

function HealthBubbles({ counts, total }) {
  const items = [
    { key: 'up', label: 'Operational', value: counts.up },
    { key: 'down', label: 'Failing', value: counts.down },
    { key: 'paused', label: 'Paused', value: counts.paused },
    { key: 'waiting', label: 'Waiting', value: counts.waiting },
  ];
  const bubbles = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  return (
    <section className="ix-card ix-health">
      <h2>Monitor health</h2>
      {total ? (
        <>
          <div className="ix-bubbles" aria-hidden="true">
            {bubbles.map((b, i) => {
              const size = 52 + (b.value / total) * 76;
              return (
                <span key={b.key} className={`ix-bubble ${b.key}`} style={{ width: size, height: size, left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%` }}>
                  {Math.round((b.value / total) * 100)}%
                </span>
              );
            })}
          </div>
          <ul className="ix-legend">
            {items.map((i) => (
              <li key={i.key}><i className={i.key} />{i.label}<b>{i.value}</b></li>
            ))}
          </ul>
        </>
      ) : <p className="empty">Add a monitor to see its health here.</p>}
    </section>
  );
}

export default function Overview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await api.get('/dashboard/summary');
      setData(response.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const stop = liveRefresh(load);
    return () => stop();
  }, [load]);

  if (loading && !data) return <div className="page-state" role="status"><span className="loading-mark" /> Loading monitoring data…</div>;
  if (!data) {
    return (
      <div className="page-state page-state-error" role="alert">
        <AlertTriangle size={20} />
        <div><strong>Dashboard unavailable</strong><p>{error || 'Could not load monitoring data.'}</p></div>
        <button className="btn btn-sm" onClick={load}>Try again</button>
      </div>
    );
  }

  const { totals, monitors, timeline } = data;
  const counts = { up: 0, down: 0, paused: 0, waiting: 0 };
  monitors.forEach((m) => {
    if (!m.isActive) counts.paused += 1;
    else if (m.currentStatus === 'UP') counts.up += 1;
    else if (m.currentStatus === 'DOWN') counts.down += 1;
    else counts.waiting += 1;
  });

  const chartData = [];
  [...timeline].sort((a, b) => Number(a.time) - Number(b.time)).forEach((point) => {
    const time = Number(point.time);
    const last = chartData[chartData.length - 1];
    if (last) {
      for (let gap = last.time + STEP; gap < time; gap += STEP) chartData.push({ time: gap, avg: null, down: 0 });
    }
    chartData.push({ time, avg: point.avg, down: point.down || 0 });
  });
  const downPoints = chartData.filter((p) => p.down > 0);

  const search = query.trim().toLowerCase();
  const shown = monitors.filter((m) => `${m.name} ${m.url}`.toLowerCase().includes(search)).slice(0, 8);

  return (
    <>
      <header className="ix-top">
        <CheckTube monitors={monitors} />
        <h1>Overview</h1>
        <label className="ix-search">
          <Search size={17} aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search monitors" aria-label="Search monitors" />
        </label>
        <button className="ix-round" onClick={load} disabled={refreshing} aria-label="Refresh dashboard" title="Refreshes every 15s">
          <RefreshCw size={17} className={refreshing ? 'spin' : ''} />
        </button>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} /> Add monitor</button>
      </header>

      {error && (
        <div className="inline-alert" role="alert">
          <AlertTriangle size={16} /><span>Refresh failed: {error}. Showing the last loaded data.</span>
          <button className="text-btn" onClick={load}>Retry</button>
        </div>
      )}
      {counts.down > 0 && (
        <div className="system-banner system-banner-down" role="alert">
          <AlertTriangle size={18} />
          <span><strong>{counts.down} {counts.down === 1 ? 'service needs' : 'services need'} attention.</strong></span>
          <Link to="/incidents" className="banner-link">View incidents</Link>
        </div>
      )}

      <div className="ix-grid">
        <StatCard featured label="Uptime" value={formatPct(totals.uptime24h)} note="From all checks in the last 24 hours" icon={Activity} />
        <StatCard label="Average response" value={formatMs(totals.avgResponse)} note="From all checks in the last 24 hours" icon={Timer} />
        <StatCard label="Open incidents" value={totals.openIncidents} note={totals.openIncidents ? 'Needs your attention' : 'No active incidents'} icon={Server} alert={totals.openIncidents > 0} />

        <section className="ix-card ix-chart">
          <div className="ix-chart-head">
            <h2>Response time</h2>
            <span>Last 24 hours, 10-minute averages</span>
          </div>
          {chartData.length < 2 ? (
            <div className="chart-empty"><Activity size={20} /><strong>Not enough history yet</strong><span>Response trends appear after checks have run.</span></div>
          ) : (
            <div className="ix-plot">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ixFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#a9dc45" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#a9dc45" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="time" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={formatTime} stroke="var(--muted)" tickLine={false} axisLine={false} fontSize={11} minTickGap={44} />
                  <YAxis stroke="var(--muted)" tickLine={false} axisLine={false} fontSize={11} width={56} tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${v}ms`)} />
                  <Tooltip content={<ResponseTooltip />} cursor={{ stroke: '#fff', strokeDasharray: '4 4' }} />
                  {downPoints.map((p) => (
                    <ReferenceArea key={p.time} x1={p.time - STEP / 2} x2={p.time + STEP / 2} fill="var(--down)" fillOpacity={0.15} stroke="none" />
                  ))}
                  <Area type="monotone" dataKey="avg" stroke="#a9dc45" strokeWidth={2} fill="url(#ixFill)" activeDot={{ r: 5, fill: '#fff' }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          {downPoints.length > 0 && <p className="chart-footnote"><i className="legend-down" /> Red areas show failed checks.</p>}
        </section>

        <div className="ix-side">
          <div className="ix-pair">
            <StatCard label="Failing" value={counts.down} note="Active and down" icon={AlertTriangle} alert={counts.down > 0} />
            <StatCard label="Paused" value={counts.paused} note="Not being checked" icon={PauseCircle} />
          </div>
          <HealthBubbles counts={counts} total={monitors.length} />
        </div>
      </div>

      <section className="panel monitor-panel">
        <div className="panel-head">
          <h2>Monitors</h2>
          <Link to="/monitors" className="btn btn-sm">View all monitors</Link>
        </div>
        {shown.length === 0 ? (
          <div className="empty">
            <Server size={24} />
            <h3>{monitors.length ? 'No matching monitors' : 'No monitors yet'}</h3>
            <p>{monitors.length ? 'Try another name or URL.' : 'Add a website or API endpoint to start collecting data.'}</p>
            {!monitors.length && <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} /> Add your first monitor</button>}
          </div>
        ) : (
          <div className="table-wrap monitor-table-wrap">
            <table className="table monitor-table">
              <thead><tr><th>Monitor</th><th>Recent checks</th><th>Response (latest / avg)</th><th>Uptime (24h)</th><th>Last checked</th></tr></thead>
              <tbody>{shown.map((m) => <MonitorRow key={m._id} m={m} />)}</tbody>
            </table>
          </div>
        )}
      </section>

      {showAdd && <MonitorModal onClose={() => setShowAdd(false)} onSaved={load} />}
    </>
  );
}