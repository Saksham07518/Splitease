require('dotenv').config()
const express = require('express')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const cors = require('cors')
const { User, Group, Expense, Settlement } = require('./models')

const app = express()
const allowedOrigins = (process.env.CLIENT_ORIGINS || process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(origin => origin.trim()).filter(Boolean)
app.use(cors({ origin: (origin, callback) => {
  if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
  return callback(new Error('This frontend origin is not allowed by the API CORS configuration.'))
} }))
app.use(express.json({ limit: '32kb' }))

const accessSecret = process.env.JWT_ACCESS_SECRET
const refreshSecret = process.env.JWT_REFRESH_SECRET
const requireSecrets = (req, res, next) => accessSecret && refreshSecret && accessSecret.length >= 32 && refreshSecret.length >= 32 && accessSecret !== refreshSecret && !accessSecret.startsWith('replace-with-') && !refreshSecret.startsWith('replace-with-') ? next() : res.status(503).json({ message: 'Set two different random JWT secrets of at least 32 characters in the server environment.' })
const auth = (req, res, next) => {
  const header = req.get('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : header
  try { req.userId = jwt.verify(token, accessSecret).sub; return next() }
  catch { return res.status(401).json({ message: 'Please log in to continue.' }) }
}
const signed = (user) => ({
  accessToken: jwt.sign({ sub: user.id }, accessSecret, { expiresIn: '15m' }),
  refreshToken: jwt.sign({ sub: user.id, type: 'refresh' }, refreshSecret, { expiresIn: '30d' }),
})
const safeUser = user => ({ id: user.id, name: user.name, email: user.email })
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
app.post('/api/auth/register', requireSecrets, asyncRoute(async (req, res) => {
  const { name, email, password } = req.body
  if (!name?.trim() || !email?.trim() || typeof password !== 'string' || password.length < 8) return res.status(400).json({ message: 'Name, email, and a password of at least 8 characters are required.' })
  if (await User.exists({ email: email.trim().toLowerCase() })) return res.status(409).json({ message: 'An account with this email already exists.' })
  const user = await User.create({ name: name.trim(), email: email.trim().toLowerCase(), password: await bcrypt.hash(password, 12) })
  const tokens = signed(user)
  user.refreshTokenHash = await bcrypt.hash(tokens.refreshToken, 10); await user.save()
  res.status(201).json({ ...tokens, user: safeUser(user) })
}))
app.post('/api/auth/login', requireSecrets, asyncRoute(async (req, res) => {
  const email = req.body.email?.trim().toLowerCase()
  const user = await User.findOne({ email }).select('+password')
  if (!user || !await bcrypt.compare(req.body.password || '', user.password)) return res.status(401).json({ message: 'Email or password is incorrect.' })
  const tokens = signed(user)
  user.refreshTokenHash = await bcrypt.hash(tokens.refreshToken, 10); await user.save()
  res.json({ ...tokens, user: safeUser(user) })
}))
app.post('/api/auth/refresh', requireSecrets, asyncRoute(async (req, res) => {
  let payload
  try { payload = jwt.verify(req.body.refreshToken, refreshSecret) } catch { return res.status(401).json({ message: 'Refresh session expired. Please log in again.' }) }
  if (payload.type !== 'refresh') return res.status(401).json({ message: 'Invalid refresh session.' })
  const user = await User.findById(payload.sub).select('+refreshTokenHash')
  if (!user?.refreshTokenHash || !await bcrypt.compare(req.body.refreshToken, user.refreshTokenHash)) return res.status(401).json({ message: 'Refresh session expired. Please log in again.' })
  const tokens = signed(user); user.refreshTokenHash = await bcrypt.hash(tokens.refreshToken, 10); await user.save()
  res.json({ ...tokens, user: safeUser(user) })
}))
app.post('/api/auth/logout', auth, asyncRoute(async (req, res) => { await User.findByIdAndUpdate(req.userId, { $unset: { refreshTokenHash: 1 } }); res.status(204).end() }))
app.get('/api/auth/me', auth, asyncRoute(async (req, res) => { const user = await User.findById(req.userId); if (!user) return res.status(404).json({ message: 'Account not found.' }); res.json({ user: safeUser(user) }) }))

const getGroup = asyncRoute(async (req, res, next) => {
  const group = await Group.findById(req.params.groupId).populate('members.user', 'name email')
  if (!group) { res.status(404).json({ message: 'Household not found.' }); return }
  const membership = group.members.find(m => String(m.user._id) === req.userId)
  if (!membership) { res.status(403).json({ message: 'You are not a member of this household.' }); return }
  req.group = group; req.membership = membership; next()
})
const requireAdmin = (req, res, next) => req.membership.role === 'admin' ? next() : res.status(403).json({ message: 'Household admin access required.' })
app.post('/api/groups', auth, asyncRoute(async (req, res) => {
  if (!req.body.name?.trim()) return res.status(400).json({ message: 'A household name is required.' })
  const group = await Group.create({ name: req.body.name.trim(), createdBy: req.userId, members: [{ user: req.userId, role: 'admin' }] })
  await group.populate('members.user', 'name email')
  res.status(201).json({ group })
}))
app.get('/api/groups', auth, asyncRoute(async (req, res) => {
  const groups = await Group.find({ 'members.user': req.userId }).populate('members.user', 'name email')
  res.json({ groups })
}))
app.get('/api/groups/:groupId', auth, getGroup, asyncRoute(async (req, res) => res.json({ group: req.group })))
app.patch('/api/groups/:groupId', auth, getGroup, requireAdmin, asyncRoute(async (req, res) => {
  if (!req.body.name?.trim()) return res.status(400).json({ message: 'A household name is required.' })
  req.group.name = req.body.name.trim(); await req.group.save(); res.json({ group: req.group })
}))
app.post('/api/groups/:groupId/members', auth, getGroup, requireAdmin, asyncRoute(async (req, res) => {
  const invite = await User.findOne({ email: req.body.email?.trim().toLowerCase() })
  if (!invite) return res.status(404).json({ message: 'No account found for that email. Ask them to register first.' })
  if (req.group.members.some(m => String(m.user._id) === invite.id)) return res.status(409).json({ message: 'This person is already in the household.' })
  req.group.members.push({ user: invite._id, role: 'member' }); await req.group.save(); await req.group.populate('members.user', 'name email')
  res.status(201).json({ group: req.group })
}))
app.patch('/api/groups/:groupId/members/:userId/role', auth, getGroup, requireAdmin, asyncRoute(async (req, res) => {
  if (req.body.role !== 'admin' && req.body.role !== 'member') return res.status(400).json({ message: 'Role must be member or admin.' })
  const member = req.group.members.find(m => String(m.user._id) === req.params.userId)
  if (!member) return res.status(404).json({ message: 'Housemate not found.' })
  member.role = req.body.role; await req.group.save(); res.json({ group: req.group })
}))
app.delete('/api/groups/:groupId/members/:userId', auth, getGroup, requireAdmin, asyncRoute(async (req, res) => {
  const memberId = req.params.userId
  const member = req.group.members.find(m => String(m.user._id) === memberId)
  if (!member) return res.status(404).json({ message: 'Housemate not found.' })
  if (memberId === req.userId) return res.status(400).json({ message: 'You cannot remove yourself. Ask another admin to remove you.' })
  if (member.role === 'admin' && req.group.members.filter(m => m.role === 'admin').length === 1) return res.status(400).json({ message: 'Promote another housemate to admin before removing this admin.' })

  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: req.group._id }),
    Settlement.find({ group: req.group._id }),
  ])
  let balance = 0
  for (const expense of expenses) {
    if (String(expense.paidBy) === memberId) balance += expense.amount
    if (expense.splitBetween.some(id => String(id) === memberId)) balance -= expense.amount / expense.splitBetween.length
  }
  for (const payment of settlements) {
    if (String(payment.from) === memberId) balance += payment.amount
    if (String(payment.to) === memberId) balance -= payment.amount
  }
  if (Math.abs(balance) > 0.01) return res.status(409).json({ message: 'Settle this housemate’s outstanding balance before removing them.' })

  req.group.members = req.group.members.filter(m => String(m.user._id) !== memberId)
  await req.group.save()
  await req.group.populate('members.user', 'name email')
  res.json({ group: req.group })
}))

app.get('/api/groups/:groupId/expenses', auth, getGroup, asyncRoute(async (req, res) => {
  const expenses = await Expense.find({ group: req.group._id }).sort({ date: -1 }).populate('paidBy', 'name email').populate('splitBetween', 'name email')
  res.json({ expenses })
}))
app.post('/api/groups/:groupId/expenses', auth, getGroup, asyncRoute(async (req, res) => {
  const { title, amount, category, paidBy, splitBetween } = req.body
  const memberIds = req.group.members.map(m => String(m.user._id))
  if (!title?.trim() || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || !Array.isArray(splitBetween) || !splitBetween.length) return res.status(400).json({ message: 'Title, positive amount, and at least one person to split with are required.' })
  if (!memberIds.includes(paidBy) || splitBetween.some(id => !memberIds.includes(id))) return res.status(400).json({ message: 'Payer and split members must belong to this household.' })
  const expense = await Expense.create({ group: req.group._id, title: title.trim(), amount: Number(amount), category, paidBy, splitBetween: [...new Set(splitBetween)] })
  await expense.populate('paidBy splitBetween', 'name email'); res.status(201).json({ expense })
}))
app.get('/api/groups/:groupId/settlements', auth, getGroup, asyncRoute(async (req, res) => {
  const settlements = await Settlement.find({ group: req.group._id }).sort({ date: -1 }).populate('from to', 'name email')
  res.json({ settlements })
}))
app.post('/api/groups/:groupId/settlements', auth, getGroup, asyncRoute(async (req, res) => {
  const { from, to, amount } = req.body
  const memberIds = req.group.members.map(m => String(m.user._id))
  if (from === to || !memberIds.includes(from) || !memberIds.includes(to) || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return res.status(400).json({ message: 'Choose two different household members and a positive payment amount.' })
  const settlement = await Settlement.create({ group: req.group._id, from, to, amount: Number(amount) })
  await settlement.populate('from to', 'name email'); res.status(201).json({ settlement })
}))
app.get('/api/groups/:groupId/balances', auth, getGroup, asyncRoute(async (req, res) => {
  const [expenses, settlements] = await Promise.all([Expense.find({ group: req.group._id }), Settlement.find({ group: req.group._id })])
  const balances = Object.fromEntries(req.group.members.map(m => [String(m.user._id), { user: m.user, balance: 0 }]))
  for (const expense of expenses) {
    const share = expense.amount / expense.splitBetween.length
    for (const id of expense.splitBetween) if (balances[String(id)]) balances[String(id)].balance -= share
    if (balances[String(expense.paidBy)]) balances[String(expense.paidBy)].balance += expense.amount
  }
  for (const payment of settlements) {
    if (balances[String(payment.from)]) balances[String(payment.from)].balance += payment.amount
    if (balances[String(payment.to)]) balances[String(payment.to)].balance -= payment.amount
  }
  const creditors = Object.values(balances).filter(x => x.balance > .005).sort((a, b) => b.balance - a.balance)
  const debtors = Object.values(balances).filter(x => x.balance < -.005).map(x => ({ ...x, balance: -x.balance })).sort((a, b) => b.balance - a.balance)
  const debts = []; let i = 0, j = 0
  while (i < debtors.length && j < creditors.length) { const amount = Math.min(debtors[i].balance, creditors[j].balance); debts.push({ from: debtors[i].user, to: creditors[j].user, amount: Math.round(amount * 100) / 100 }); debtors[i].balance -= amount; creditors[j].balance -= amount; if (debtors[i].balance < .005) i++; if (creditors[j].balance < .005) j++ }
  res.json({ balances: Object.values(balances).map(x => ({ ...x, balance: Math.round(x.balance * 100) / 100 })), debts })
}))
app.get('/api/groups/:groupId/summary/monthly', auth, getGroup, asyncRoute(async (req, res) => {
  const now = new Date(); const year = Number(req.query.year) || now.getFullYear(); const month = Number(req.query.month) || now.getMonth() + 1
  if (month < 1 || month > 12) return res.status(400).json({ message: 'Month must be between 1 and 12.' })
  const start = new Date(Date.UTC(year, month - 1, 1)); const end = new Date(Date.UTC(year, month, 1))
  const summary = await Expense.aggregate([{ $match: { group: req.group._id, date: { $gte: start, $lt: end } } }, { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } }, { $sort: { total: -1 } }])
  res.json({ year, month, total: summary.reduce((sum, row) => sum + row.total, 0), categories: summary })
}))

app.use((err, req, res, next) => {
  console.error(err.message)
  if (err.code === 11000) return res.status(409).json({ message: 'An account with this email already exists.' })
  if (err.name === 'ValidationError' || err.name === 'CastError') return res.status(400).json({ message: 'Please check the submitted details.' })
  res.status(500).json({ message: 'Something went wrong. Please try again.' })
})

const port = process.env.PORT || 5000
const mongoUrl = process.env.MONGODB_URL || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/splitease'
mongoose.connect(mongoUrl)
  .then(() => app.listen(port, '0.0.0.0', () => console.log(`SplitEase API listening on ${port}`)))
  .catch(error => {
    if (mongoUrl.startsWith('mongodb+srv://') && error.code === 'ECONNREFUSED') {
      console.error('MongoDB SRV lookup was refused. Check the Atlas cluster URI and whether your network/DNS resolver allows SRV lookups. You can use the standard (non-SRV) connection string from Atlas Connect > Drivers if SRV DNS is blocked.')
    } else console.error('MongoDB connection failed:', error.message)
    process.exit(1)
  })
