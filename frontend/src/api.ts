export async function api(path: string, body?: object) {
  const res = await fetch(((import.meta as any).env.VITE_API_URL ?? '') + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem('token')}` },
    body: body && JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(res.status >= 500 ? 'Server is not reachable' : typeof data.detail === 'string' ? data.detail : 'Check the details and try again')
  return data
}
