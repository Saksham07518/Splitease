import { useEffect, useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, CreditCard, Home, LogOut, Plus, ShieldCheck, ShoppingBasket, Users, Wallet, X, Check, Utensils, CarFront, Zap, MoreHorizontal, Search, CalendarDays, Moon, Sun, Eye, EyeOff, Mail, LockKeyhole, CheckCircle2, UserMinus } from 'lucide-react'
import { apiRequest, personFromMember } from './api.js'

const categoryIcons = { Groceries: ShoppingBasket, Dining: Utensils, Utilities: Zap, Transport: CarFront, Other: MoreHorizontal }
const currency = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n)
const dateLabel = date => new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function App() {
  const [people, setPeople] = useState([])
  const [expenses, setExpenses] = useState([])
  const [settlements, setSettlements] = useState([])
  const [activeNav, setActiveNav] = useState('Overview')
  const [modal, setModal] = useState('')
  const [authPage, setAuthPage] = useState(() => localStorage.getItem('splitease_access') ? '' : 'register')
  const [toast, setToast] = useState('')
  const [month, setMonth] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [query, setQuery] = useState('')
  const [groupName, setGroupName] = useState('Create a household')
  const [auth, setAuth] = useState({ accessToken: localStorage.getItem('splitease_access'), refreshToken: localStorage.getItem('splitease_refresh') })
  const [currentUserId, setCurrentUserId] = useState(localStorage.getItem('splitease_user'))
  const [currentUserName, setCurrentUserName] = useState(localStorage.getItem('splitease_name') || '')
  const [groupId, setGroupId] = useState(localStorage.getItem('splitease_group'))
  const [monthlySummary, setMonthlySummary] = useState(null)
  const [dark, setDark] = useState(() => localStorage.getItem('splitease_theme_v2') !== 'light')
  useEffect(() => { document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); localStorage.setItem('splitease_theme_v2', dark ? 'dark' : 'light') }, [dark])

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
  const categorySummary = monthlySummary?.categories || []
  const myBalance = currentUserId ? balances[currentUserId] || 0 : 0
  const pending = Object.values(balances).filter(n => n > 0.01).reduce((sum, n) => sum + n, 0)
  const filteredExpenses = expenses.filter(e => `${e.title} ${e.category}`.toLowerCase().includes(query.toLowerCase()))

  const notify = text => { setToast(text); window.setTimeout(() => setToast(''), 2800) }
  const addExpense = async data => {
    try {
      if (!groupId) throw new Error('Create a household before adding expenses.')
      const { members, ...expenseData } = data
      const result = await apiRequest(`/api/groups/${groupId}/expenses`, { method: 'POST', body: JSON.stringify({ ...expenseData, splitBetween: members }) })
      const expense = mapExpense(result.expense)
      setExpenses(current => [expense, ...current]); setModal(''); notify('Expense added and split equally.')
    } catch (error) { notify(error.message) }
  }
  const addPerson = async person => {
    try {
      if (!groupId) throw new Error('Create a household before adding housemates.')
      const result = await apiRequest(`/api/groups/${groupId}/members`, { method: 'POST', body: JSON.stringify({ email: person.email }) })
      setPeople(result.group.members.map(personFromMember))
      setModal(''); notify(`${person.name} added to the house.`)
    } catch (error) { notify(error.message) }
  }
  const removePerson = async person => {
    if (!groupId || !window.confirm(`Remove ${person.name} from this household? Their past expenses and payments will remain. Any outstanding balance must be settled first.`)) return
    try {
      const result = await apiRequest(`/api/groups/${groupId}/members/${person.id}`, { method: 'DELETE' })
      setPeople(result.group.members.map(personFromMember))
      notify(`${person.name} was removed from the household.`)
    } catch (error) { notify(error.message) }
  }
  const settle = async (from, to, amount) => {
    try {
      if (!groupId) throw new Error('Create a household before recording payments.')
      await apiRequest(`/api/groups/${groupId}/settlements`, { method: 'POST', body: JSON.stringify({ from, to, amount }) })
      setSettlements(current => [{ from, to, amount, date: new Date().toISOString() }, ...current])
      setModal(''); notify('Payment marked as settled.')
    } catch (error) { notify(error.message) }
  }
  const saveGroup = async name => {
    if (auth.accessToken) {
      const result = await apiRequest(groupId ? `/api/groups/${groupId}` : '/api/groups', { method: groupId ? 'PATCH' : 'POST', body: JSON.stringify({ name }) })
      const group = result.group
      setGroupId(group._id); localStorage.setItem('splitease_group', group._id); setPeople(group.members.map(personFromMember)); setGroupName(group.name)
    } else throw new Error('Sign in before creating a household.')
    setModal(''); notify('Household details saved.')
  }
  const authenticated = async data => {
    localStorage.setItem('splitease_access', data.accessToken); localStorage.setItem('splitease_refresh', data.refreshToken)
    if (data.user?.id) {
      localStorage.setItem('splitease_user', data.user.id); setCurrentUserId(data.user.id)
      localStorage.setItem('splitease_name', data.user.name || ''); setCurrentUserName(data.user.name || '')
    }
    setAuth({ accessToken: data.accessToken, refreshToken: data.refreshToken })
    try {
      const result = await apiRequest('/api/groups')
      const group = result.groups[0]
      if (group) {
        setGroupId(group._id); localStorage.setItem('splitease_group', group._id); setGroupName(group.name); setPeople(group.members.map(personFromMember))
        const [expenseData, settlementData] = await Promise.all([apiRequest(`/api/groups/${group._id}/expenses`), apiRequest(`/api/groups/${group._id}/settlements`)])
        setExpenses(expenseData.expenses.map(mapExpense)); setSettlements(settlementData.settlements.map(s => ({ _id: s._id, from: String(s.from._id), to: String(s.to._id), amount: s.amount, date: s.date })))
      } else {
        setGroupId(null); localStorage.removeItem('splitease_group'); setPeople([]); setExpenses([]); setSettlements([]); setGroupName('Create a household')
      }
    } catch (error) { notify(error.message) }
  }
  useEffect(() => { if (auth.accessToken) authenticated(auth) }, [])
  useEffect(() => {
    if (!groupId) { setMonthlySummary(null); return }
    apiRequest(`/api/groups/${groupId}/summary/monthly?year=${month.getFullYear()}&month=${month.getMonth() + 1}`).then(setMonthlySummary).catch(() => setMonthlySummary(null))
  }, [groupId, month])
  const signOut = async () => {
    try { await apiRequest('/api/auth/logout', { method: 'POST' }) } catch {}
    ;['splitease_access', 'splitease_refresh', 'splitease_group', 'splitease_user', 'splitease_name'].forEach(key => localStorage.removeItem(key))
    setAuth({ accessToken: null, refreshToken: null }); setCurrentUserId(null); setCurrentUserName(''); setGroupId(null); setPeople([]); setExpenses([]); setSettlements([]); setGroupName('Create a household'); setAuthPage('register')
  }
  const completeAuth = async data => { await authenticated(data); setAuthPage('') }
  const currentMember = people.find(person => person.id === currentUserId)
  const isAdmin = !groupId || currentMember?.role === 'admin'
  const primaryAction = !groupId
    ? { label: 'Create household', run: () => setModal('group') }
    : activeNav === 'Housemates'
      ? isAdmin ? { label: 'Add a housemate', run: () => setModal('person') } : { label: 'Admin access required', run: () => notify('Ask a household admin to add a housemate.') }
      : activeNav === 'Balances'
        ? { label: 'Record a payment', run: () => setModal('settle') }
        : { label: 'Add an expense', run: () => setModal('expense') }
  const currentInitials = currentUserName.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase() || 'ME'

  if (authPage) return <AuthScreen type={authPage} dark={dark} setDark={setDark} onSwitch={setAuthPage} onAuthenticated={completeAuth} />

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#home" onClick={() => setActiveNav('Overview')}><span className="brand-mark"><span /><span /><span /><span /></span><span>split<span className="brand-light">ease</span></span></a>
      <button className="house-select" onClick={() => isAdmin ? setModal('group') : notify('Only a household admin can edit household details.')}><span className="house-avatar">{groupName.slice(0, 1).toUpperCase()}</span><span className="house-copy"><b>{groupId ? groupName : 'Create household'}</b><small>{people.length} housemates</small></span><ChevronDown size={16} /></button>
      <div className="nav-label">WORKSPACE</div>
      <nav>{[['Overview', Home], ['Expenses', CreditCard], ['Balances', Wallet], ['Housemates', Users]].map(([label, Icon]) => <button key={label} disabled={!groupId} className={`nav-item ${activeNav === label ? 'active' : ''}`} onClick={() => setActiveNav(label)}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{label === 'Balances' && groupId && <span className="nav-count">{people.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><button className="profile" onClick={() => setModal('profile')}><span className="avatar lilac">{currentInitials}</span><span className="profile-copy"><b>{currentUserName || 'My account'}</b><small>{currentMember?.role === 'admin' ? 'Household admin' : 'Household member'}</small></span><MoreHorizontal size={18} /></button></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="breadcrumb">{groupId ? groupName : 'Your household'}<ChevronRight size={14} /><span>{activeNav}</span></div><div className="top-actions">{groupId && <span className="month-switch"><button aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={15} /></button><CalendarDays size={15} />{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}<button aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={15} /></button></span>}<button className="theme-toggle" aria-label="Toggle dark mode" onClick={() => setDark(d => !d)}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button><button className="top-avatar avatar lilac" onClick={() => setModal('profile')}>{currentInitials}</button></div></header>
      <div className="content">
        <section className="welcome-row"><div><div className="eyebrow"><span className="live-dot" /> YOUR HOME, IN BALANCE</div><h1>{activeNav === 'Overview' ? `Welcome${currentUserName ? `, ${currentUserName.split(' ')[0]}` : ''}` : activeNav}</h1><p className="subhead">{groupId ? groupName : 'Set up a household to start splitting expenses.'}</p></div>{groupId && <button className="button primary" onClick={primaryAction.run}><Plus size={17} /> {primaryAction.label}</button>}</section>

        {!groupId ? <section className="household-setup panel"><div className="setup-mark"><Home size={23} /></div><span className="auth-form-kicker">LET’S GET STARTED</span><h2>Create your household</h2><p>Add a name for your flat, then invite housemates by email. Shared expenses and balances will live here.</p><button className="button primary" onClick={() => setModal('group')}><Plus size={16} /> Create household</button></section>
          : activeNav === 'Overview' ? <>
            <section className="stats-grid"><article className="stat-card balance-card"><div className="stat-head"><span>Your balance</span><span className="stat-icon mint-icon"><Wallet size={17} /></span></div><div className="stat-number">{currency(myBalance)}</div><div className={`stat-note ${myBalance >= 0 ? 'positive' : 'negative'}`}><span className="note-dot" />{myBalance >= 0 ? 'You’re owed' : 'You owe the house'} · {people.length} members</div></article>
              <article className="stat-card"><div className="stat-head"><span>Shared spending</span><span className="stat-icon peach-icon"><CreditCard size={17} /></span></div><div className="stat-number">{currency(displaySpent)}</div><div className="stat-note muted">{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div></article>
              <article className="stat-card"><div className="stat-head"><span>Pending settle-ups</span><span className="stat-icon blue-icon"><ArrowDownLeft size={17} /></span></div><div className="stat-number">{currency(pending)}</div><div className="stat-note muted">Across {people.length} housemates</div></article></section>
            <section className="dashboard-grid"><CategorySummary categories={categorySummary} total={displaySpent} month={month} /><div className="panel balances-panel"><div className="panel-heading"><div><div className="panel-title">Who owes whom</div><div className="panel-sub">Pair-by-pair balances</div></div><button className="text-action" onClick={() => setActiveNav('Balances')}>See balances <ChevronRight size={14} /></button></div><DebtList debts={makeDebts(balances, people).slice(0, 3)} /><button className="settle-all" onClick={() => setModal('settle')}><Check size={15} /> Record a payment</button></div></section>
            <ExpenseTable title="Recent expenses" expenses={filteredExpenses.slice(0, 5)} people={people} query={query} setQuery={setQuery} onViewAll={() => setActiveNav('Expenses')} />
          </> : activeNav === 'Expenses' ? <ExpenseTable title="Expenses" expenses={filteredExpenses} people={people} query={query} setQuery={setQuery} />
            : activeNav === 'Balances' ? <BalancesPage people={people} balances={balances} debts={makeDebts(balances, people)} settlements={settlements} onSettle={() => setModal('settle')} />
              : <HousematesPage people={people} balances={balances} currentUserId={currentUserId} onAdd={() => setModal('person')} onRemove={removePerson} />}
        <footer className="footer"><span>SplitEase <span className="footer-dot">·</span> Keep shared living simple.</span></footer>
      </div>
    </main>

    {modal && <Modal type={modal} people={people} groupName={groupName} setGroupName={setGroupName} onClose={() => setModal('')} onExpense={addExpense} onPerson={addPerson} onSettle={settle} onSaveGroup={saveGroup} onSignOut={signOut} currentUserName={currentUserName} currentInitials={currentInitials} currentRole={currentMember?.role || 'member'} notify={notify} />}
    {toast && <div className="toast"><Check size={16} />{toast}</div>}
  </div>
}

function AuthScreen({ type, dark, setDark, onSwitch, onAuthenticated }) {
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

  return <main className={`auth-screen ${isRegister ? 'register-screen' : ''}`}>
    <header className="auth-topbar">
      <div className="brand auth-brand"><span className="brand-mark"><span /><span /><span /><span /></span><span>split<span className="brand-light">ease</span></span></div>
      <div className="auth-top-actions"><button className="auth-theme-toggle" onClick={() => setDark(!dark)} aria-label={`Switch to ${dark ? 'light' : 'dark'} mode`}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button></div>
    </header>
    <div className={`auth-layout ${isRegister ? 'is-register' : ''}`}>
      <section className="auth-story">
        <div className="auth-story-copy"><span className="auth-overline"><span className="live-dot" /> SHARED LIVING, MADE LIGHTER</span><h1>Good house vibes.<br /><em>Clear balances.</em></h1><p>Keep the little things between roommates simple. Add a bill, split it fairly, and know where everyone stands.</p>
          <div className="auth-benefits"><div><CheckCircle2 size={17} /><span>Every shared expense, in one place</span></div><div><CheckCircle2 size={17} /><span>Fair splits and clear balances</span></div><div><CheckCircle2 size={17} /><span>Settle up without the awkwardness</span></div></div>
        </div>
      </section>
      <section className="auth-panel-wrap"><div className="auth-panel">
        <div className="auth-mobile-mark"><span className="brand-mark"><span /><span /><span /><span /></span><span>split<span className="brand-light">ease</span></span></div>
        <div className="auth-heading"><span className="auth-form-kicker">YOUR HOME, IN BALANCE</span><h2>{isRegister ? 'Make yourself at home' : 'Welcome back'}</h2><p>{isRegister ? 'Create an account and bring your household together.' : 'Sign in to pick up where your household left off.'}</p></div>
        <div className="auth-tabs" role="tablist" aria-label="Account access"><button className={!isRegister ? 'selected' : ''} role="tab" aria-selected={!isRegister} onClick={() => onSwitch('login')}>Sign in</button><button className={isRegister ? 'selected' : ''} role="tab" aria-selected={isRegister} onClick={() => onSwitch('register')}>Create account</button></div>
        <form className="auth-form" onSubmit={submit}>
          {isRegister && <label className="auth-field"><span>Your name</span><div className="auth-input-wrap"><Users size={16} /><input autoComplete="name" autoFocus required value={name} onChange={e => setName(e.target.value)} placeholder="Enter your name" /></div></label>}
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

function CategorySummary({ categories, total, month }) {
  return <section className="panel spending-panel"><div className="panel-heading"><div><div className="panel-title">Monthly category spend</div><div className="panel-sub">{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div></div><span className="select-pill">{currency(total)} total</span></div>
    {categories.length ? <div className="category-breakdown">{categories.map(category => { const Icon = categoryIcons[category._id] || MoreHorizontal; const share = total > 0 ? Math.min(category.total / total * 100, 100) : 0; return <div className="category-breakdown-row" key={category._id}><span className={`expense-icon ${category._id.toLowerCase()}`}><Icon size={16} /></span><span className="category-breakdown-name">{category._id}<i><span style={{ width: `${share}%` }} /></i></span><b>{currency(category.total)}</b></div> })}</div> : <div className="list-empty">No expenses recorded this month.</div>}
  </section>
}

function DebtList({ debts }) {
  if (!debts.length) return <div className="list-empty compact-empty">Everyone is settled up.</div>
  return <div className="owe-list">{debts.map((debt, index) => <div className="owe-row" key={`${debt.from.id}-${debt.to.id}-${index}`}><span className={`avatar ${debt.from.color}`}>{debt.from.initials}</span><span className="owe-name"><b>{debt.from.name.split(' ')[0]}</b><small>owes</small></span><ArrowUpRight className="owe-arrow" size={16} /><span className={`avatar ${debt.to.color}`}>{debt.to.initials}</span><span className="owe-name"><b>{debt.to.name.split(' ')[0]}</b><small>gets back</small></span><strong className="owe-amount">{currency(debt.amount)}</strong></div>)}</div>
}

function ExpenseTable({ title, expenses, people, query, setQuery, onViewAll, compact = false }) {
  return <section className={`panel expenses-panel ${compact ? 'compact-expenses' : ''}`}><div className="panel-heading"><div><div className="panel-title">{title} <span className="count-pill">{expenses.length}</span></div><div className="panel-sub">Shared household transactions</div></div><div className="expense-actions"><label className="search-box"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search expenses" /></label>{onViewAll && <button className="text-action" onClick={onViewAll}>View all <ChevronRight size={14} /></button>}</div></div>
    {expenses.length ? <><div className="table-head expense-columns"><span>EXPENSE</span><span>PAID BY</span><span>DATE</span><span>SPLIT BETWEEN</span><span>AMOUNT</span></div><div className="expense-list">{expenses.map(expense => { const Icon = categoryIcons[expense.category] || MoreHorizontal; const payer = people.find(person => person.id === expense.paidBy); return <div className="expense-row expense-columns" key={expense.id}><div className="expense-name"><span className={`expense-icon ${expense.category.toLowerCase()}`}><Icon size={17} /></span><span><b>{expense.title}</b><small>{expense.category}</small></span></div><div className="payer">{payer && <span className={`avatar tiny ${payer.color}`}>{payer.initials}</span>}{payer?.name.split(' ')[0] || 'Unknown'}</div><span className="date-text">{expense.date}</span><div className="split-avatars">{expense.members.slice(0, 4).map(id => { const person = people.find(item => item.id === id); return person && <span title={person.name} key={id} className={`avatar tiny ${person.color}`}>{person.initials}</span> })}<span className="split-count">{expense.members.length} people</span></div><b className="expense-amount">{currency(expense.amount)}</b></div> })}</div></> : <div className="list-empty">{query ? 'No expenses match your search.' : 'No expenses yet. Add one to start tracking shared costs.'}</div>}
  </section>
}

function BalancesPage({ people, balances, debts, settlements, onSettle }) {
  const nameFor = id => people.find(person => person.id === String(id))?.name || 'Housemate'
  return <div className="page-stack"><section className="balance-cards">{people.map(person => { const balance = balances[person.id] || 0; return <article className="panel member-balance-card" key={person.id}><div className="member-card-top"><span className={`avatar ${person.color}`}>{person.initials}</span><span><b>{person.name}</b><small>{person.role === 'admin' ? 'Admin' : 'Member'}</small></span></div><span className={balance >= 0 ? 'balance-positive' : 'balance-negative'}>{balance >= 0 ? 'Gets back' : 'Owes'} <b>{currency(Math.abs(balance))}</b></span></article> })}</section>
    <section className="panel balances-panel balances-full"><div className="panel-heading"><div><div className="panel-title">Who owes whom</div><div className="panel-sub">Each person-to-person balance</div></div><button className="button primary small-button" onClick={onSettle}><Plus size={15} /> Record payment</button></div><DebtList debts={debts} /></section>
    <section className="panel settlement-history"><div className="panel-heading"><div><div className="panel-title">Recent payments</div><div className="panel-sub">Recorded settle-ups</div></div></div>{settlements.length ? settlements.map((payment, index) => <div className="payment-row" key={payment._id || `${payment.from}-${payment.to}-${index}`}><span><b>{nameFor(payment.from?._id || payment.from)}</b><small>paid</small><b>{nameFor(payment.to?._id || payment.to)}</b></span><time>{payment.date ? dateLabel(payment.date) : 'Recently'}</time><strong>{currency(payment.amount)}</strong></div>) : <div className="list-empty">No payments recorded yet.</div>}</section>
  </div>
}

function HousematesPage({ people, balances, currentUserId, onAdd, onRemove }) {
  const canAdd = people.find(person => person.id === currentUserId)?.role === 'admin'
  return <section className="panel housemates-panel"><div className="panel-heading"><div><div className="panel-title">Housemates <span className="count-pill">{people.length}</span></div><div className="panel-sub">People sharing this household</div></div>{canAdd && <button className="button primary small-button" onClick={onAdd}><Plus size={15} /> Add housemate</button>}</div>
    <div className="housemate-list">{people.map(person => { const balance = balances[person.id] || 0; return <div className="housemate-row" key={person.id}><span className={`avatar ${person.color}`}>{person.initials}</span><span className="housemate-identity"><b>{person.name}{person.id === currentUserId && <small className="you-tag">YOU</small>}</b><small>{person.email}</small></span><span className={`role-chip ${person.role === 'admin' ? '' : 'member-chip'}`}>{person.role}</span><strong className={balance >= 0 ? 'balance-positive' : 'balance-negative'}>{balance >= 0 ? '+' : '−'}{currency(Math.abs(balance))}</strong>{canAdd && person.id !== currentUserId && <button className="remove-housemate" onClick={() => onRemove(person)} aria-label={`Remove ${person.name}`} title={`Remove ${person.name}`}><UserMinus size={16} /></button>}</div> })}</div>
  </section>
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

function Modal({ type, people, groupName, setGroupName, onClose, onExpense, onPerson, onSettle, onSaveGroup, onSignOut, currentUserName, currentInitials, currentRole }) {
  const [form, setForm] = useState({ title: '', amount: '', category: 'Groceries', paidBy: people[0]?.id || '', members: people.map(p => p.id), name: '', email: '', from: people[0]?.id || '', to: people[1]?.id || '', password: '' })
  const [error, setError] = useState('')
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const title = { expense: 'Add an expense', person: 'Add a housemate', settle: 'Record a payment', group: 'Your household', profile: 'Your account' }[type]
  return <div className="modal-backdrop" onClick={onClose}><section className="modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><span className="modal-kicker">{type === 'expense' ? 'HOUSEHOLD SPENDING' : 'SPLITEASE'}</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
    {type === 'expense' && <form onSubmit={e => { e.preventDefault(); onExpense({ title: form.title, amount: Number(form.amount), category: form.category, paidBy: form.paidBy, members: form.members }) }}><label>What was it for?<input required autoFocus value={form.title} onChange={e => update('title', e.target.value)} placeholder="e.g. Sunday groceries" /></label><div className="form-grid"><label>Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e => update('amount', e.target.value)} placeholder="₹ 0.00" /></label><label>Category<select value={form.category} onChange={e => update('category', e.target.value)}>{['Groceries', 'Dining', 'Utilities', 'Transport', 'Other'].map(c => <option key={c}>{c}</option>)}</select></label></div><label>Paid by<select value={form.paidBy} onChange={e => update('paidBy', e.target.value)}>{people.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label><label>Split equally between <div className="check-list">{people.map(p => <label className="check-person" key={p.id}><input type="checkbox" checked={form.members.includes(p.id)} onChange={e => update('members', e.target.checked ? [...form.members, p.id] : form.members.filter(id => id !== p.id))} /><span className={`avatar tiny ${p.color}`}>{p.initials}</span>{p.name}</label>)}</div></label><div className="split-preview">Each person’s share <b>{form.amount && form.members.length ? currency(Number(form.amount) / form.members.length) : '₹0.00'}</b></div><button className="button primary full" disabled={!form.members.length}><Plus size={16} /> Add and split expense</button></form>}
    {type === 'person' && <form onSubmit={e => { e.preventDefault(); onPerson({ name: form.name, email: form.email, initials: form.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(), color: ['lilac', 'peach', 'mint', 'blue'][people.length % 4] }) }}><p className="modal-copy">Bring your household into one place. They’ll be added as a member of <b>{groupName}</b>.</p><label>Full name<input required autoFocus value={form.name} onChange={e => update('name', e.target.value)} placeholder="Taylor Morgan" /></label><label>Email address<input required type="email" value={form.email} onChange={e => update('email', e.target.value)} placeholder="taylor@example.com" /></label><button className="button primary full"><Users size={16} /> Add housemate</button></form>}
    {type === 'settle' && <form onSubmit={e => { e.preventDefault(); onSettle(form.from, form.to, Number(form.amount)) }}><p className="modal-copy">Record a payment between housemates. This updates everyone’s running balance.</p><label>Who paid?<select value={form.from} onChange={e => update('from', e.target.value)}>{people.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label><label>Who received it?<select value={form.to} onChange={e => update('to', e.target.value)}>{people.filter(p => p.id !== form.from).map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label><label>Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e => update('amount', e.target.value)} placeholder="₹ 0.00" /></label><button className="button primary full"><Check size={16} /> Mark as settled</button></form>}
    {type === 'group' && <form onSubmit={e => { e.preventDefault(); onSaveGroup(groupName).catch(err => setError(err.message)) }}><p className="modal-copy">Name your household. You can add housemates after creating it.</p><label>Household name<input required maxLength="80" value={groupName === 'Create a household' ? '' : groupName} onChange={e => setGroupName(e.target.value)} placeholder="e.g. Cedar Street Flat" /></label><div className="group-summary"><span className="house-avatar">S</span><span><b>{people.length} members</b><small>You’ll be the household admin</small></span><span className="role-chip">ADMIN</span></div>{error && <div className="form-error">{error}</div>}<button className="button primary full">Create household</button></form>}
    {type === 'profile' && <div><div className="profile-detail"><span className="avatar large lilac">{currentInitials}</span><div><b>{currentUserName || 'Account'}</b><small>Signed in to SplitEase</small></div><span className="role-chip">{currentRole.toUpperCase()}</span></div><div className="account-status"><ShieldCheck size={17} /><span><b>Account connected</b><small>Your household data syncs with your account.</small></span></div><button className="button secondary full" onClick={() => { onSignOut(); onClose() }}><LogOut size={16} /> Sign out</button></div>}
  </section></div>
}

export default App;
