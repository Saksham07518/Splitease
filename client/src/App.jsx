import { useEffect, useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ArrowLeft, Bell, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, CreditCard, Home, LogOut, Plus, Settings2, ShieldCheck, ShoppingBasket, Sparkles, Users, Wallet, X, Check, Utensils, CarFront, Zap, MoreHorizontal, Search, TrendingUp, CalendarDays, Moon, Sun, Eye, EyeOff, Mail, LockKeyhole, CheckCircle2 } from 'lucide-react'
import { apiRequest, personFromMember } from './api.js'

const seedPeople = [
  { id: 'maya', name: 'Maya Chen', initials: 'MC', color: 'lilac', email: 'maya@home.com' },
  { id: 'alex', name: 'Alex Rivera', initials: 'AR', color: 'peach', email: 'alex@home.com' },
  { id: 'jordan', name: 'Jordan Lee', initials: 'JL', color: 'mint', email: 'jordan@home.com' },
  { id: 'sam', name: 'Sam Patel', initials: 'SP', color: 'blue', email: 'sam@home.com' },
]
const seedExpenses = [
  { id: 1, title: 'Weekly groceries', category: 'Groceries', paidBy: 'maya', amount: 86.4, date: 'Today', icon: 'groceries', members: seedPeople.map(p => p.id) },
  { id: 2, title: 'Electricity bill', category: 'Utilities', paidBy: 'alex', amount: 124.8, date: 'Yesterday', icon: 'utilities', members: seedPeople.map(p => p.id) },
  { id: 3, title: 'Friday dinner', category: 'Dining', paidBy: 'jordan', amount: 68.0, date: 'Oct 18', icon: 'dining', members: ['maya', 'jordan', 'sam'] },
  { id: 4, title: 'Cleaning supplies', category: 'Groceries', paidBy: 'sam', amount: 32.5, date: 'Oct 16', icon: 'groceries', members: seedPeople.map(p => p.id) },
]
const categoryIcons = { Groceries: ShoppingBasket, Dining: Utensils, Utilities: Zap, Transport: CarFront, Other: MoreHorizontal }
const currency = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n)
const dateLabel = date => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function App() {
  const [people, setPeople] = useState(seedPeople)
  const [expenses, setExpenses] = useState(seedExpenses)
  const [settlements, setSettlements] = useState([])
  const [activeNav, setActiveNav] = useState('Overview')
  const [modal, setModal] = useState('')
  const [authPage, setAuthPage] = useState(() => localStorage.getItem('splitease_access') ? '' : 'register')
  const [toast, setToast] = useState('')
  const [month, setMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [query, setQuery] = useState('')
  const [groupName, setGroupName] = useState('The Sunday House')
  const [auth, setAuth] = useState({ accessToken: localStorage.getItem('splitease_access'), refreshToken: localStorage.getItem('splitease_refresh') })
  const [currentUserId, setCurrentUserId] = useState(localStorage.getItem('splitease_user'))
  const [groupId, setGroupId] = useState(localStorage.getItem('splitease_group'))
  const [monthlySummary, setMonthlySummary] = useState(null)
  const [dark, setDark] = useState(() => localStorage.getItem('splitease_theme_v2') !== 'light')
  useEffect(() => { document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); localStorage.setItem('splitease_theme_v2', dark ? 'dark' : 'light') }, [dark])
  useEffect(() => {
    const openAuth = e => { setModal(''); setAuthPage(e.detail) }
    window.addEventListener('modal-auth', openAuth)
    return () => window.removeEventListener('modal-auth', openAuth)
  }, [])

  const balances = useMemo(() => {
    const ledger = Object.fromEntries(people.map(p => [p.id, 0]))
    expenses.forEach(e => {
      const share = e.amount / e.members.length
      e.members.forEach(id => { if (ledger[id] !== undefined) ledger[id] -= share })
      if (ledger[e.paidBy] !== undefined) ledger[e.paidBy] += e.amount
    })
    settlements.forEach(s => { if (ledger[s.from] !== undefined) ledger[s.from] += s.amount; if (ledger[s.to] !== undefined) ledger[s.to] -= s.amount })
    return ledger
  }, [expenses, people, settlements])
  const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0)
  const displaySpent = monthlySummary ? monthlySummary.total : totalSpent
  const categorySummary = monthlySummary?.categories || Object.entries(expenses.reduce((totals, expense) => ({ ...totals, [expense.category]: (totals[expense.category] || 0) + expense.amount }), {})).map(([category, total]) => ({ _id: category, total }))
  const topCategory = categorySummary.reduce((top, item) => item.total > top.total ? item : top, { _id: 'Groceries', total: 0 })
  const chartMonth = month.toLocaleDateString('en-US', { month: 'short' })
  const monthDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const myBalance = balances[currentUserId || 'maya'] || 0
  const pending = Object.values(balances).filter(n => n > 0.01).reduce((sum, n) => sum + n, 0)
  const groupShare = people.length ? totalSpent / people.length : 0
  const filteredExpenses = expenses.filter(e => `${e.title} ${e.category}`.toLowerCase().includes(query.toLowerCase()))

  const notify = text => { setToast(text); window.setTimeout(() => setToast(''), 2800) }
  const addExpense = async data => {
    try {
      let expense = { ...data, id: Date.now(), date: 'Just now', icon: data.category.toLowerCase() === 'groceries' ? 'groceries' : data.category.toLowerCase() === 'utilities' ? 'utilities' : 'dining' }
      if (groupId) {
        const result = await apiRequest(`/api/groups/${groupId}/expenses`, { method: 'POST', body: JSON.stringify(data) })
        expense = mapExpense(result.expense)
      }
      setExpenses(current => [expense, ...current]); setModal(''); notify('Expense added and split equally.')
    } catch (error) { notify(error.message) }
  }
  const addPerson = async person => {
    try {
      if (groupId) {
        const result = await apiRequest(`/api/groups/${groupId}/members`, { method: 'POST', body: JSON.stringify({ email: person.email }) })
        setPeople(result.group.members.map(personFromMember))
      } else setPeople(current => [...current, { ...person, id: `p${Date.now()}` }])
      setModal(''); notify(`${person.name} added to the house.`)
    } catch (error) { notify(error.message) }
  }
  const settle = async (from, to, amount) => {
    try {
      if (groupId) await apiRequest(`/api/groups/${groupId}/settlements`, { method: 'POST', body: JSON.stringify({ from, to, amount }) })
      setSettlements(current => [...current, { from, to, amount }]); setModal(''); notify('Payment marked as settled.')
    } catch (error) { notify(error.message) }
  }
  const saveGroup = async name => {
    if (auth.accessToken) {
      const result = await apiRequest(groupId ? `/api/groups/${groupId}` : '/api/groups', { method: groupId ? 'PATCH' : 'POST', body: JSON.stringify({ name }) })
      const group = result.group
      setGroupId(group._id); localStorage.setItem('splitease_group', group._id); setPeople(group.members.map(personFromMember)); setGroupName(group.name)
    } else setGroupName(name)
    setModal(''); notify('Household details saved.')
  }
  const authenticated = async data => {
    localStorage.setItem('splitease_access', data.accessToken); localStorage.setItem('splitease_refresh', data.refreshToken)
    if (data.user?.id) { localStorage.setItem('splitease_user', data.user.id); setCurrentUserId(data.user.id) }
    setAuth({ accessToken: data.accessToken, refreshToken: data.refreshToken })
    try {
      const result = await apiRequest('/api/groups')
      const group = result.groups[0]
      if (group) {
        setGroupId(group._id); localStorage.setItem('splitease_group', group._id); setGroupName(group.name); setPeople(group.members.map(personFromMember))
        const [expenseData, settlementData] = await Promise.all([apiRequest(`/api/groups/${group._id}/expenses`), apiRequest(`/api/groups/${group._id}/settlements`)])
        setExpenses(expenseData.expenses.map(mapExpense)); setSettlements(settlementData.settlements.map(s => ({ from: String(s.from._id), to: String(s.to._id), amount: s.amount })))
      } else { setGroupId(null); localStorage.removeItem('splitease_group'); setGroupName('Your new household') }
    } catch (error) { notify(error.message) }
  }
  useEffect(() => { if (auth.accessToken) authenticated(auth) }, [])
  useEffect(() => {
    if (!groupId) { setMonthlySummary(null); return }
    apiRequest(`/api/groups/${groupId}/summary/monthly?year=${month.getFullYear()}&month=${month.getMonth() + 1}`).then(setMonthlySummary).catch(() => setMonthlySummary(null))
  }, [groupId, month])
  const signOut = async () => {
    try { await apiRequest('/api/auth/logout', { method: 'POST' }) } catch {}
    ;['splitease_access', 'splitease_refresh', 'splitease_group', 'splitease_user'].forEach(key => localStorage.removeItem(key))
    setAuth({ accessToken: null, refreshToken: null }); setCurrentUserId(null); setGroupId(null); setPeople(seedPeople); setExpenses(seedExpenses); setSettlements([]); setGroupName('The Sunday House'); notify('Signed out.')
  }
  const completeAuth = async data => { await authenticated(data); setAuthPage('') }

  if (authPage) return <AuthScreen type={authPage} dark={dark} setDark={setDark} onSwitch={setAuthPage} onBack={() => setAuthPage('')} onAuthenticated={completeAuth} />

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#home" onClick={() => setActiveNav('Overview')}><span className="brand-mark"><span /><span /><span /><span /></span><span>split<span className="brand-light">ease</span></span></a>
      <button className="house-select" onClick={() => setModal('group')}><span className="house-avatar">S</span><span className="house-copy"><b>{groupName}</b><small>{people.length} housemates</small></span><ChevronDown size={16} /></button>
      <div className="nav-label">WORKSPACE</div>
      <nav>{[['Overview', Home], ['Expenses', CreditCard], ['Balances', Wallet], ['Housemates', Users]].map(([label, Icon]) => <button key={label} className={`nav-item ${activeNav === label ? 'active' : ''}`} onClick={() => setActiveNav(label)}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Balances' && <span className="nav-count">{people.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="side-tip"><span className="tip-icon"><Sparkles size={15} /></span><b>House harmony</b><p>Everyone's all caught up. Nice work, team.</p><div className="tip-progress"><span /></div></div><button className="nav-item subtle"><CircleHelp size={18} /><span>Help & support</span></button><button className="profile" onClick={() => setModal('profile')}><span className="avatar lilac">MC</span><span className="profile-copy"><b>Maya Chen</b><small>{auth.accessToken ? 'Connected account' : 'My account'}</small></span><MoreHorizontal size={18} /></button></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="breadcrumb">{groupName}<ChevronRight size={14} /><span>{activeNav}</span></div><div className="top-actions"><span className="month-switch"><button aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={15} /></button><CalendarDays size={15} />{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}<button aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={15} /></button></span><button className="theme-toggle" aria-label="Toggle dark mode" onClick={() => setDark(d => !d)}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button><button className="icon-button notification" aria-label="Notifications" onClick={() => notify('You’re all caught up!')}><Bell size={18} /><i /></button><button className="top-avatar avatar lilac" onClick={() => setModal('profile')}>MC</button></div></header>
      <div className="content">
        <section className="welcome-row"><div><div className="eyebrow"><span className="live-dot" /> YOUR HOME, IN BALANCE</div><h1>{activeNav === 'Overview' ? <>Good morning, Maya <span className="wave">✳</span></> : activeNav}</h1><p className="subhead">Here’s what’s happening around the house.</p></div><button className="button primary" onClick={() => setModal(activeNav === 'Housemates' ? 'person' : 'expense')}><Plus size={17} /> {activeNav === 'Housemates' ? 'Add a housemate' : 'Add an expense'}</button></section>

        <section className="stats-grid"><article className="stat-card balance-card"><div className="stat-head"><span>Your balance</span><span className="stat-icon mint-icon"><Wallet size={17} /></span></div><div className="stat-number">{currency(myBalance)}</div><div className={`stat-note ${myBalance >= 0 ? 'positive' : 'negative'}`}><span className="note-dot" />{myBalance >= 0 ? 'You’re owed' : 'You owe the house'} <span className="note-sep">·</span> across {people.length - 1} people</div><div className="balance-decoration"><div /><div /><div /></div></article>
          <article className="stat-card"><div className="stat-head"><span>Total shared spending</span><span className="stat-icon peach-icon"><CreditCard size={17} /></span></div><div className="stat-number">{currency(displaySpent)}</div><div className="stat-note muted">Shared across {people.length} housemates</div><div className="mini-bars"><i style={{height:'35%'}} /><i style={{height:'47%'}} /><i style={{height:'38%'}} /><i style={{height:'61%'}} /><i style={{height:'54%'}} /><i style={{height:'77%'}} /><i style={{height:'65%'}} /><i style={{height:'92%'}} /><i style={{height:'70%'}} /><i style={{height:'100%'}} /></div></article>
          <article className="stat-card"><div className="stat-head"><span>Pending settle-ups</span><span className="stat-icon blue-icon"><ArrowDownLeft size={17} /></span></div><div className="stat-number">{currency(pending)}</div><div className="stat-note muted">Across {people.length} housemates</div><div className="avatar-stack">{people.slice(0, 4).map(p => <span key={p.id} className={`avatar tiny ${p.color}`}>{p.initials}</span>)}<span className="stack-label">+{Math.max(people.length - 4, 0)} pending</span></div></article></section>

        <section className="dashboard-grid"><div className="panel spending-panel"><div className="panel-heading"><div><div className="panel-title">Spending overview</div><div className="panel-sub">A little less “who bought what?”</div></div><span className="select-pill">{month.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span></div><div className="chart-area"><div className="chart-y"><span>₹400</span><span>₹300</span><span>₹200</span><span>₹100</span><span>₹0</span></div><div className="chart"><div className="grid-lines"><i /><i /><i /><i /><i /></div><svg className="chart-svg" viewBox="0 0 660 190" preserveAspectRatio="none" aria-label="Monthly spending chart"><defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#8e9a70" stopOpacity=".22"/><stop offset="100%" stopColor="#8e9a70" stopOpacity="0"/></linearGradient></defs><path d="M0,131 C25,125 33,99 63,109 S99,151 132,126 S168,72 198,87 S240,125 264,94 S307,51 330,72 S360,101 396,75 S438,111 462,62 S508,89 528,56 S568,70 594,42 S632,58 660,23 L660,190 L0,190Z" fill="url(#areaFill)"/><path d="M0,131 C25,125 33,99 63,109 S99,151 132,126 S168,72 198,87 S240,125 264,94 S307,51 330,72 S360,101 396,75 S438,111 462,62 S508,89 528,56 S568,70 594,42 S632,58 660,23" fill="none" stroke="#87936b" strokeWidth="2.5" strokeLinecap="round"/><circle cx="660" cy="23" r="4.5" fill="#fff" stroke="#87936b" strokeWidth="2.5"/></svg><div className="chart-x"><span>{chartMonth} 1</span><span>{chartMonth} 5</span><span>{chartMonth} 10</span><span>{chartMonth} 15</span><span>{chartMonth} 20</span><span>{chartMonth} 25</span><span>{chartMonth} {monthDays}</span></div></div></div><div className="category-row">{categorySummary.slice(0, 3).map(category => { const Icon = categoryIcons[category._id] || MoreHorizontal; return <div className="category-total" key={category._id}><span>{category._id}</span><b><Icon size={14} /> {currency(category.total)}</b></div> })}<div className="category-progress"><i /></div></div></div>
          <div className="panel balances-panel"><div className="panel-heading"><div><div className="panel-title">Who owes whom</div><div className="panel-sub">Let’s make it even</div></div><button className="text-action" onClick={() => setActiveNav('Balances')}>See all <ChevronRight size={14} /></button></div><div className="owe-list">{makeDebts(balances, people).slice(0, 3).map((debt, i) => <div className="owe-row" key={i}><span className={`avatar ${debt.from.color}`}>{debt.from.initials}</span><span className="owe-name"><b>{debt.from.name.split(' ')[0]}</b><small>owes</small></span><ArrowUpRight className="owe-arrow" size={16} /><span className={`avatar ${debt.to.color}`}>{debt.to.initials}</span><span className="owe-name"><b>{debt.to.name.split(' ')[0]}</b><small>gets back</small></span><strong className="owe-amount">{currency(debt.amount)}</strong></div>)}</div><button className="settle-all" onClick={() => setModal('settle')}><Check size={15} /> Record a settle-up</button><div className="settle-caption"><ShieldCheck size={13} /> Payments are tracked, never awkward.</div></div></section>

        <section className="panel expenses-panel"><div className="panel-heading"><div><div className="panel-title">Recent expenses <span className="count-pill">{expenses.length}</span></div><div className="panel-sub">The latest from your household</div></div><div className="expense-actions"><label className="search-box"><Search size={15} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search expenses" /></label><button className="text-action" onClick={() => setActiveNav('Expenses')}>View all <ChevronRight size={14} /></button></div></div><div className="table-head"><span>EXPENSE</span><span>PAID BY</span><span>DATE</span><span>SPLIT BETWEEN</span><span>AMOUNT</span><span /></div><div className="expense-list">{filteredExpenses.slice(0, 5).map(e => { const Icon = categoryIcons[e.category] || MoreHorizontal; const payer = people.find(p => p.id === e.paidBy) || people[0]; return <div className="expense-row" key={e.id}><div className="expense-name"><span className={`expense-icon ${e.category.toLowerCase()}`}><Icon size={17} /></span><span><b>{e.title}</b><small>{e.category}</small></span></div><div className="payer"><span className={`avatar tiny ${payer.color}`}>{payer.initials}</span>{payer.name.split(' ')[0]}</div><span className="date-text">{e.date}</span><div className="split-avatars">{e.members.slice(0, 4).map(id => { const person = people.find(p => p.id === id); return person && <span title={person.name} key={id} className={`avatar tiny ${person.color}`}>{person.initials}</span> })}<span className="split-count">{e.members.length} people</span></div><b className="expense-amount">{currency(e.amount)}</b><button className="row-more" aria-label="Expense options" onClick={() => notify('Expense details are up to date.')}><MoreHorizontal size={18} /></button></div> })}</div><button className="load-more" onClick={() => setActiveNav('Expenses')}>See all expenses <ArrowUpRight size={14} /></button></section>
        <footer className="footer"><span>Made for living together <span className="footer-heart">♥</span></span><span>SplitEase <span className="footer-dot">·</span> Keep it easy.</span></footer>
      </div>
    </main>

    {modal && <Modal type={modal} people={people} groupName={groupName} setGroupName={setGroupName} onClose={() => setModal('')} onExpense={addExpense} onPerson={addPerson} onSettle={settle} onSaveGroup={saveGroup} onAuthenticated={authenticated} onSignOut={signOut} auth={auth} setAuth={setAuth} notify={notify} />}
    {toast && <div className="toast"><Check size={16} />{toast}</div>}
  </div>
}

function AuthScreen({ type, dark, setDark, onSwitch, onBack, onAuthenticated }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isRegister = type === 'register'

  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest(isRegister ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ ...(isRegister ? { name } : {}), email, password }),
      })
      await onAuthenticated(data)
    } catch (err) {
      setError(err.message || 'Unable to reach SplitEase. Check that the server is running.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-screen">
    <header className="auth-topbar">
      <a className="brand auth-brand" href="#home" onClick={event => { event.preventDefault(); onBack() }}><span className="brand-mark"><span /><span /><span /><span /></span><span>split<span className="brand-light">ease</span></span></a>
      <div className="auth-top-actions"><button className="auth-theme-toggle" onClick={() => setDark(!dark)} aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button><button className="auth-back" onClick={onBack}><ArrowLeft size={15} /> Back to demo</button></div>
    </header>
    <div className={`auth-layout ${isRegister ? 'is-register' : ''}`}>
      <section className="auth-story">
        <div className="auth-story-copy"><span className="auth-overline"><span className="live-dot" /> SHARED LIVING, MADE LIGHTER</span><h1>Good house vibes.<br /><em>Clear balances.</em></h1><p>Keep the little things between roommates simple. Add a bill, split it fairly, and know where everyone stands.</p>
          <div className="auth-benefits"><div><CheckCircle2 size={17} /><span>Every shared expense, in one place</span></div><div><CheckCircle2 size={17} /><span>Fair splits and clear balances</span></div><div><CheckCircle2 size={17} /><span>Settle up without the awkwardness</span></div></div>
        </div>
        <div className="auth-preview"><div className="auth-preview-head"><span className="preview-house-icon">S</span><span><b>The Sunday House</b><small>October household recap</small></span><span className="preview-live">● LIVE</span></div><div className="auth-preview-balance"><span>Your balance</span><b>+₹42.80</b></div><div className="auth-preview-foot"><span className="preview-avatars"><i>MC</i><i>AR</i><i>JL</i><i>SP</i></span><span>All caught up, together.</span><Sparkles size={15} /></div></div>
        <div className="auth-story-foot">A little more ease, under one roof. <span>✳</span></div>
      </section>
      <section className="auth-panel-wrap"><div className="auth-panel">
        <div className="auth-mobile-mark"><span className="brand-mark"><span /><span /><span /><span /></span><span>split<span className="brand-light">ease</span></span></div>
        <div className="auth-heading"><span className="auth-form-kicker">YOUR HOME, IN BALANCE</span><h2>{isRegister ? 'Make yourself at home' : 'Welcome back'}</h2><p>{isRegister ? 'Create an account and bring your household together.' : 'Sign in to pick up where your household left off.'}</p></div>
        <div className="auth-tabs" role="tablist" aria-label="Account access"><button className={!isRegister ? 'selected' : ''} role="tab" aria-selected={!isRegister} onClick={() => onSwitch('login')}>Sign in</button><button className={isRegister ? 'selected' : ''} role="tab" aria-selected={isRegister} onClick={() => onSwitch('register')}>Create account</button></div>
        <form className="auth-form" onSubmit={submit}>
          {isRegister && <label className="auth-field"><span>Your name</span><div className="auth-input-wrap"><Users size={16} /><input autoComplete="name" autoFocus required value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Maya Chen" /></div></label>}
          <label className="auth-field"><span>Email address</span><div className="auth-input-wrap"><Mail size={16} /><input type="email" autoComplete="email" autoFocus={!isRegister} required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></div></label>
          <label className="auth-field"><span>Password</span><div className="auth-input-wrap"><LockKeyhole size={16} /><input type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={isRegister ? 8 : undefined} required value={password} onChange={e => setPassword(e.target.value)} placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'} /><button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>{isRegister && <small className="field-hint">Use at least 8 characters.</small>}</label>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="auth-submit" disabled={busy}>{busy ? <><span className="button-spinner" /> {isRegister ? 'Creating your account…' : 'Signing you in…'}</> : <>{isRegister ? 'Create your account' : 'Sign in'} <ArrowUpRight size={17} /></>}</button>
        </form>
        <div className="auth-secure"><ShieldCheck size={15} /><span>Your password is encrypted and kept private.</span></div>
        <p className="auth-switch-line">{isRegister ? 'Already have an account?' : 'New to SplitEase?'} <button onClick={() => onSwitch(isRegister ? 'login' : 'register')}>{isRegister ? 'Sign in' : 'Create an account'}</button></p>
      </div><div className="auth-mobile-footer">Made for living together <span>♥</span></div></section>
    </div>
  </main>
}

function makeDebts(balances, people) {
  const creditors = people.map(p => ({ person: p, amount: balances[p.id] || 0 })).filter(x => x.amount > .01).sort((a, b) => b.amount - a.amount)
  const debtors = people.map(p => ({ person: p, amount: -(balances[p.id] || 0) })).filter(x => x.amount > .01).sort((a, b) => b.amount - a.amount)
  const result = []
  let i = 0, j = 0
  while (i < debtors.length && j < creditors.length) { const amount = Math.min(debtors[i].amount, creditors[j].amount); result.push({ from: debtors[i].person, to: creditors[j].person, amount }); debtors[i].amount -= amount; creditors[j].amount -= amount; if (debtors[i].amount < .01) i++; if (creditors[j].amount < .01) j++ }
  return result
}

function mapExpense(item) {
  const category = item.category || 'Other'
  return { id: item._id || item.id, title: item.title, category, amount: item.amount, paidBy: String(item.paidBy?._id || item.paidBy), date: item.date ? dateLabel(item.date) : 'Just now', icon: category.toLowerCase(), members: (item.splitBetween || []).map(person => String(person?._id || person)) }
}

function Modal({ type, people, groupName, setGroupName, onClose, onExpense, onPerson, onSettle, onSaveGroup, onAuthenticated, onSignOut, auth, setAuth, notify }) {
  const [form, setForm] = useState({ title: '', amount: '', category: 'Groceries', paidBy: people[0]?.id || '', members: people.map(p => p.id), name: '', email: '', from: people[0]?.id || '', to: people[1]?.id || '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const handleAuth = async e => {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const endpoint = type === 'register' ? '/api/auth/register' : '/api/auth/login'
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json(); if (!response.ok) throw new Error(data.message || 'Could not sign in.')
      localStorage.setItem('splitease_access', data.accessToken); localStorage.setItem('splitease_refresh', data.refreshToken); setAuth({ accessToken: data.accessToken, refreshToken: data.refreshToken }); await onAuthenticated(data); onClose(); notify(type === 'register' ? 'Your account is ready.' : 'Welcome back.')
    } catch (err) { setError(err.message || 'API unavailable. Start the server to connect your account.') }
    finally { setBusy(false) }
  }
  const isAuth = type === 'login' || type === 'register'
  const title = { expense: 'Add an expense', person: 'Invite a housemate', settle: 'Record a settle-up', group: 'Your household', profile: 'Your account', login: 'Welcome back', register: 'Make yourself at home' }[type]
  return <div className="modal-backdrop" onClick={onClose}><section className="modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><span className="modal-kicker">{type === 'expense' ? 'HOUSEHOLD SPENDING' : 'SPLITEASE'}</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
    {type === 'expense' && <form onSubmit={e => { e.preventDefault(); onExpense({ title: form.title, amount: Number(form.amount), category: form.category, paidBy: form.paidBy, members: form.members }) }}><label>What was it for?<input required autoFocus value={form.title} onChange={e => update('title', e.target.value)} placeholder="e.g. Sunday groceries" /></label><div className="form-grid"><label>Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e => update('amount', e.target.value)} placeholder="₹ 0.00" /></label><label>Category<select value={form.category} onChange={e => update('category', e.target.value)}>{['Groceries', 'Dining', 'Utilities', 'Transport', 'Other'].map(c => <option key={c}>{c}</option>)}</select></label></div><label>Paid by<select value={form.paidBy} onChange={e => update('paidBy', e.target.value)}>{people.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label><label>Split equally between <div className="check-list">{people.map(p => <label className="check-person" key={p.id}><input type="checkbox" checked={form.members.includes(p.id)} onChange={e => update('members', e.target.checked ? [...form.members, p.id] : form.members.filter(id => id !== p.id))} /><span className={`avatar tiny ${p.color}`}>{p.initials}</span>{p.name}</label>)}</div></label><div className="split-preview">Each person’s share <b>{form.amount && form.members.length ? currency(Number(form.amount) / form.members.length) : '₹0.00'}</b></div><button className="button primary full" disabled={!form.members.length}><Plus size={16} /> Add and split expense</button></form>}
    {type === 'person' && <form onSubmit={e => { e.preventDefault(); onPerson({ name: form.name, email: form.email, initials: form.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(), color: ['lilac', 'peach', 'mint', 'blue'][people.length % 4] }) }}><p className="modal-copy">Bring your household into one place. They’ll be added as a member of <b>{groupName}</b>.</p><label>Full name<input required autoFocus value={form.name} onChange={e => update('name', e.target.value)} placeholder="Taylor Morgan" /></label><label>Email address<input required type="email" value={form.email} onChange={e => update('email', e.target.value)} placeholder="taylor@example.com" /></label><button className="button primary full"><Users size={16} /> Add housemate</button></form>}
    {type === 'settle' && <form onSubmit={e => { e.preventDefault(); onSettle(form.from, form.to, Number(form.amount)) }}><p className="modal-copy">Record a payment between housemates. This updates everyone’s running balance.</p><label>Who paid?<select value={form.from} onChange={e => update('from', e.target.value)}>{people.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label><label>Who received it?<select value={form.to} onChange={e => update('to', e.target.value)}>{people.filter(p => p.id !== form.from).map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label><label>Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e => update('amount', e.target.value)} placeholder="₹ 0.00" /></label><button className="button primary full"><Check size={16} /> Mark as settled</button></form>}
    {type === 'group' && <form onSubmit={e => { e.preventDefault(); onSaveGroup(groupName).catch(err => setError(err.message)) }}><p className="modal-copy">One home, all the shared stuff. Give your flat a name everyone recognizes.</p><label>Household name<input value={groupName} onChange={e => setGroupName(e.target.value)} /></label><div className="group-summary"><span className="house-avatar">S</span><span><b>{people.length} housemates</b><small>Household {auth.accessToken ? 'members' : 'demo'}</small></span><span className="role-chip">ADMIN</span></div>{error && <div className="form-error">{error}</div>}<button className="button primary full">Save household</button></form>}
    {type === 'profile' && <div><div className="profile-detail"><span className="avatar large lilac">MC</span><div><b>Maya Chen</b><small>maya@home.com</small></div><span className="role-chip">ADMIN</span></div><div className="account-status"><ShieldCheck size={17} /><span><b>{auth.accessToken ? 'Account connected' : 'Demo mode'}</b><small>{auth.accessToken ? 'JWT access and refresh tokens enabled' : 'Sign in to sync your household across devices'}</small></span></div>{!auth.accessToken ? <div className="auth-switch"><button onClick={() => { window.dispatchEvent(new CustomEvent('modal-auth', { detail: 'login' })); onClose() }}>Sign in</button><span>or</span><button onClick={() => { window.dispatchEvent(new CustomEvent('modal-auth', { detail: 'register' })); onClose() }}>Create an account</button></div> : <button className="button secondary full" onClick={() => { onSignOut(); onClose() }}><LogOut size={16} /> Sign out</button>}</div>}
    {isAuth && <form onSubmit={handleAuth}>{type === 'register' && <label>Your name<input required autoFocus value={form.name} onChange={e => update('name', e.target.value)} placeholder="Maya Chen" /></label>}<label>Email address<input required type="email" autoFocus={type === 'login'} value={form.email} onChange={e => update('email', e.target.value)} placeholder="you@example.com" /></label><label>Password<input required type="password" minLength="8" value={form.password} onChange={e => update('password', e.target.value)} placeholder="At least 8 characters" /></label>{error && <div className="form-error">{error}</div>}<button className="button primary full" disabled={busy}>{busy ? 'Just a moment…' : type === 'register' ? 'Create account' : 'Sign in'} <ArrowUpRight size={16} /></button><div className="auth-switch"><span>{type === 'login' ? 'New around here?' : 'Already have an account?'}</span><button onClick={() => { window.dispatchEvent(new CustomEvent('modal-auth', { detail: type === 'login' ? 'register' : 'login' })); onClose() }}>{type === 'login' ? 'Create an account' : 'Sign in'}</button></div></form>}
  </section></div>
}

export default App;
