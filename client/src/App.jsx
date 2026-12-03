import { useCallback, useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const TIMEZONE = import.meta.env.VITE_APP_TIMEZONE || 'Asia/Kolkata';
const SLOTS = [
  ['MORNING', 'Morning (fasting)'],
  ['AFTER_BREAKFAST', 'After breakfast'],
  ['AFTER_LUNCH', 'After lunch'],
  ['AFTER_DINNER', 'After dinner'],
];
const REPORTS = [
  ['daily', 'Daily'],
  ['month_to_date', 'Month to date'],
  ['monthly', 'Previous month'],
];

function todayInTimezone(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat('en', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`));
}

function formatRange(from, to) {
  if (from === to) return formatDate(from);
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  if (sameMonth) {
    const fromDay = Number(from.slice(8));
    const toDay = Number(to.slice(8));
    return `${fromDay}–${toDay} ${new Intl.DateTimeFormat('en', {
      timeZone: 'UTC',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${to}T00:00:00Z`))}`;
  }
  return `${formatDate(from)} – ${formatDate(to)}`;
}

async function api(path, { token, ...options } = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Cannot reach the Sweety API at ${API_URL}. Start the server and check that PostgreSQL is running.`);
    }
    throw error;
  }
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
  return result;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('sweety-token') || '');
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sweety-user') || 'null');
    } catch {
      return null;
    }
  });
  const [date, setDate] = useState(() => todayInTimezone(TIMEZONE));
  const [reportType, setReportType] = useState('daily');
  const [report, setReport] = useState(null);
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pageError, setPageError] = useState('');
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [value, setValue] = useState('');
  const [slot, setSlot] = useState('MORNING');
  const [authMode, setAuthMode] = useState('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setPageError('');
    try {
      const [nextReport, nextReadings] = await Promise.all([
        api(`/reports?type=${reportType}&date=${date}`, { token }),
        api(`/readings?date=${date}`, { token }),
      ]);
      setReport(nextReport);
      setReadings(nextReadings.data);
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }, [date, reportType, token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  function saveSession(session) {
    localStorage.setItem('sweety-token', session.token);
    localStorage.setItem('sweety-user', JSON.stringify(session.user));
    setToken(session.token);
    setUser(session.user);
    setAuthError('');
  }

  function signOut() {
    localStorage.removeItem('sweety-token');
    localStorage.removeItem('sweety-user');
    setToken('');
    setUser(null);
    setReport(null);
    setReadings([]);
    resetForm();
  }

  function resetForm() {
    setEditingId(null);
    setValue('');
    setSlot('MORNING');
    setFormError('');
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        authMode === 'login'
          ? { email: authEmail, password: authPassword }
          : { name: authName, email: authEmail, password: authPassword };
      saveSession(await api(endpoint, { method: 'POST', body: JSON.stringify(payload) }));
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitReading(event) {
    event.preventDefault();
    setFormError('');
    try {
      await api(editingId ? `/readings/${editingId}` : '/readings', {
        token,
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify({ date, slot, value }),
      });
      resetForm();
      await loadDashboard();
    } catch (error) {
      setFormError(error.message);
    }
  }

  function startEdit(reading) {
    setEditingId(reading.id);
    setSlot(reading.slot);
    setValue(String(reading.value));
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteReading(id) {
    if (!window.confirm('Delete this glucose reading?')) return;
    setPageError('');
    try {
      await api(`/readings/${id}`, { token, method: 'DELETE' });
      if (editingId === id) resetForm();
      await loadDashboard();
    } catch (error) {
      setPageError(error.message);
    }
  }

  if (!token) {
    return (
      <main className="auth-page">
        <div className="auth-intro">
          <a className="brand" href="#" aria-label="Sweety home">
            <span className="brand-mark">s</span> sweety
          </a>
          <div className="auth-message">
            <span className="eyebrow">YOUR HEALTH, GENTLY TRACKED</span>
            <h1>Small steps.<br />A clearer picture.</h1>
            <p>Keep your daily glucose readings in one calm, private place.</p>
            <div className="auth-art" aria-hidden="true">
              <span className="art-sun" />
              <span className="art-line" />
              <span className="art-dot art-dot-one" />
              <span className="art-dot art-dot-two" />
              <span className="art-dot art-dot-three" />
            </div>
          </div>
          <span className="quiet-note">A little more informed, one day at a time.</span>
        </div>
        <section className="auth-card" aria-labelledby="auth-heading">
          <div className="auth-card-head">
            <span className="eyebrow">{authMode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}</span>
            <h2 id="auth-heading">{authMode === 'login' ? 'Log in to Sweety' : 'Create your account'}</h2>
            <p>{authMode === 'login' ? 'Your readings are waiting for you.' : 'Your private health journal starts here.'}</p>
          </div>
          <form onSubmit={submitAuth} className="form-stack">
            {authMode === 'register' && (
              <label>
                Name
                <input value={authName} onChange={(event) => setAuthName(event.target.value)} autoComplete="name" required />
              </label>
            )}
            <label>
              Email address
              <input
                type="email"
                value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                minLength={authMode === 'register' ? 8 : undefined}
                required
              />
              {authMode === 'register' && <span className="field-hint">Use at least 8 characters.</span>}
            </label>
            {authError && <p className="error-message" role="alert">{authError}</p>}
            <button className="button button-primary full-width" type="submit" disabled={authBusy}>
              {authBusy ? 'Please wait…' : authMode === 'login' ? 'Log in' : 'Create account'}
            </button>
          </form>
          <p className="switch-auth">
            {authMode === 'login' ? 'New to Sweety?' : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setAuthError('');
              }}
            >
              {authMode === 'login' ? 'Create an account' : 'Log in'}
            </button>
          </p>
          <p className="privacy-note"><span aria-hidden="true">⌑</span> Your health data is private to your account.</p>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Sweety home"><span className="brand-mark">s</span> sweety</a>
        <div className="account">
          <span className="avatar">{(user?.name || 'S').trim().charAt(0).toUpperCase()}</span>
          <span className="account-name">{user?.name || 'Your account'}</span>
          <button className="button button-quiet" onClick={signOut}>Log out</button>
        </div>
      </header>

      <main className="dashboard">
        <div className="welcome-row">
          <div>
            <span className="eyebrow">YOUR HEALTH JOURNAL</span>
            <h1>Good to see you, {user?.name?.split(' ')[0] || 'there'} </h1>
            <p>One reading at a time. You’re doing great.</p>
          </div>
          <label className="date-picker">
            <span>Selected date</span>
            <input
              type="date"
              value={date}
              max={todayInTimezone(TIMEZONE)}
              onChange={(event) => {
                if (event.target.value) setDate(event.target.value);
              }}
            />
          </label>
        </div>

        {pageError && <p className="error-message page-error" role="alert">{pageError}</p>}

        <div className="dashboard-grid">
          <section className="panel entry-panel" aria-labelledby="entry-heading">
            <div className="panel-title">
              <span className="icon-bubble" aria-hidden="true">＋</span>
              <div>
                <h2 id="entry-heading">{editingId ? 'Edit reading' : 'Add a reading'}</h2>
                <p>{editingId ? 'Update your saved reading.' : `For ${formatDate(date)}`}</p>
              </div>
            </div>
            <form onSubmit={submitReading} className="form-stack">
              <label>
                Time of day
                <select value={slot} onChange={(event) => setSlot(event.target.value)}>
                  {SLOTS.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
                </select>
              </label>
              <label>
                Glucose level <span className="unit">(mg/dl)</span>
                <div className="value-input">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 110"
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    aria-label="Glucose level in mg/dl"
                  />
                  <span>mg/dl</span>
                </div>
              </label>
              {formError && <p className="error-message" role="alert">{formError}</p>}
              <button className="button button-primary full-width" type="submit">
                {editingId ? 'Save changes' : 'Save reading'}
              </button>
              {editingId && <button className="button button-quiet full-width" type="button" onClick={resetForm}>Cancel edit</button>}
            </form>
            <div className="form-footnote"><span aria-hidden="true">✦</span> You can add up to 4 readings each day.</div>
          </section>

          <section className="panel report-panel" aria-labelledby="report-heading">
            <div className="report-header">
              <div>
                <span className="eyebrow">YOUR PROGRESS</span>
                <h2 id="report-heading">Glucose report</h2>
              </div>
              <select aria-label="Report period" value={reportType} onChange={(event) => setReportType(event.target.value)}>
                {REPORTS.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
              </select>
            </div>
            <p className="report-range">
              {report ? formatRange(report.from, report.to) : formatDate(date)}
            </p>
            {loading && <p className="loading-state">Loading your report…</p>}
            {!loading && report?.stats && (
              <>
                <div className="stats-grid">
                  <Stat label="Highest" value={report.stats.highest} />
                  <Stat label="Lowest" value={report.stats.lowest} />
                  <Stat label="Average" value={report.stats.average.toFixed(1)} featured />
                  <Stat label="Readings" value={report.stats.count} unit={report.stats.count === 1 ? 'entry' : 'entries'} />
                </div>
                <div className="report-note"><span aria-hidden="true">↗</span> A helpful snapshot, not a diagnosis.</div>
              </>
            )}
            {!loading && report && !report.stats && (
              <div className="empty-report">
                <span className="empty-icon" aria-hidden="true">◌</span>
                <h3>No readings for this period yet</h3>
                <p>Your readings will appear here once you add one.</p>
              </div>
            )}
          </section>

          <section className="panel readings-panel" aria-labelledby="readings-heading">
            <div className="readings-heading">
              <div>
                <span className="eyebrow">DAILY LOG</span>
                <h2 id="readings-heading">Readings for {formatDate(date)}</h2>
              </div>
              <span className="count-pill">{readings.length} / 4</span>
            </div>
            {readings.length === 0 ? (
              <div className="empty-list">
                <span aria-hidden="true">☼</span>
                <p>No readings for this day. Add your first one whenever you’re ready.</p>
              </div>
            ) : (
              <div className="reading-list">
                {readings.map((reading) => (
                  <article className="reading-row" key={reading.id}>
                    <span className="reading-indicator" aria-hidden="true" />
                    <div className="reading-info">
                      <strong>{reading.slotLabel}</strong>
                      <span>{formatDate(reading.date)}</span>
                    </div>
                    <div className="reading-value">{reading.value}<small> mg/dl</small></div>
                    <div className="reading-actions">
                      <button className="text-button" onClick={() => startEdit(reading)} aria-label={`Edit ${reading.slotLabel} reading`}>Edit</button>
                      <button className="text-button text-danger" onClick={() => deleteReading(reading.id)} aria-label={`Delete ${reading.slotLabel} reading`}>Delete</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
        <footer className="dashboard-footer">Sweety is a tracking tool and does not replace medical advice.</footer>
      </main>
    </div>
  );
}

function Stat({ label, value, unit, featured }) {
  return (
    <div className={`stat-card${featured ? ' stat-featured' : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{unit || 'mg/dl'}</small>
    </div>
  );
}

export default App;
