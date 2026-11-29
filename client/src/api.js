const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export async function apiRequest(path, options = {}) {
  const send = token => fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  })
  let response = await send(localStorage.getItem('splitease_access'))
  if (response.status === 401 && localStorage.getItem('splitease_refresh')) {
    const renewed = await fetch(`${API_BASE}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: localStorage.getItem('splitease_refresh') }) })
    if (renewed.ok) {
      const tokens = await renewed.json()
      localStorage.setItem('splitease_access', tokens.accessToken)
      localStorage.setItem('splitease_refresh', tokens.refreshToken)
      response = await send(tokens.accessToken)
    }
  }
  const data = response.status === 204 ? null : await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data?.message || 'The request could not be completed.')
  return data
}

export const personFromMember = member => {
  const user = member.user || member
  const name = user.name || 'Housemate'
  return { id: user._id || user.id, name, email: user.email, initials: name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase(), color: ['lilac', 'peach', 'mint', 'blue'][Array.from(String(user._id || user.id)).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 4], role: member.role || 'member' }
}
