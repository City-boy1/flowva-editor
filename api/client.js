/* FLOWVA API facade. Marketplace auth is the identity authority; editor data uses its authenticated workspace API. */
(function (root) {
  const cfg = root.FLOWVA_CONFIG || {};
  const apiBase = () => String(cfg.API_BASE_URL || '').replace(/\/+$/, '');
  const workspacePrefix = () => String(cfg.API_PREFIX || '/api/delva/workspace').replace(/\/+$/, '');
  let accessToken = '';
  let currentUser = null;
  let refreshPromise = null;
  const enc = encodeURIComponent;
  const TIMEOUT_MS = 20000;
  class ApiError extends Error {
    constructor(message, status, code) { super(message); this.name = 'ApiError'; this.status = status || 0; this.code = code || ''; }
  }
  function emit(name, detail) { try { root.dispatchEvent(new CustomEvent(name, { detail })); } catch {} }
  async function raw(path, method='GET', body, opts={}) {
    const headers = { Accept: 'application/json', ...(opts.headers || {}) };
    if (opts.auth !== false && accessToken) headers.Authorization = 'Bearer ' + accessToken;
    if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : null;
    let res;
    try {
      res = await fetch(apiBase() + path, { method, credentials: 'include', headers,
        body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
        signal: ctl?.signal });
    } catch (e) {
      throw new ApiError(e?.name === 'AbortError' ? 'The Flowva server took too long to respond.' : 'Cannot reach the Flowva server. Check your connection and try again.', 0, 'network');
    } finally { if (timer) clearTimeout(timer); }
    let json = null; try { json = await res.json(); } catch {}
    if (!res.ok) throw new ApiError(json?.message || json?.error || 'Request failed (' + res.status + ')', res.status, json?.code || '');
    return json && typeof json === 'object' && 'data' in json ? json.data : json;
  }
  async function refreshSession() {
    if (refreshPromise) return refreshPromise;
    refreshPromise = raw('/api/auth/refresh', 'POST', {}, { auth: false }).then(data => {
      if (!data?.accessToken) throw new ApiError('Your Flowva session could not be restored.', 401, 'no_access_token');
      accessToken = data.accessToken; currentUser = data.user || null;
      emit('flowva:auth', { user: currentUser, authenticated: true, source: 'refresh' });
      return currentUser;
    }).catch(error => {
      accessToken = ''; currentUser = null;
      emit('flowva:auth', { user: null, authenticated: false, source: 'refresh' });
      throw error;
    }).finally(() => { refreshPromise = null; });
    return refreshPromise;
  }
  async function ensureSession() {
    if (accessToken) return currentUser;
    return refreshSession();
  }
  async function request(method, path, body, options={}) {
    if (cfg.BACKEND_ENABLED === false) throw new ApiError('Flowva backend is not connected.', 0, 'standalone');
    const protectedRequest = options.public !== true;
    if (protectedRequest && !accessToken) {
      try { await ensureSession(); }
      catch (error) { emit('flowva:auth-required', { reason: error.message }); throw new ApiError('Sign in to your FlowvaMarket account to continue.', 401, 'auth_required'); }
    }
    try { return await raw(workspacePrefix() + '/' + String(path).replace(/^\/+/, ''), method, body); }
    catch (error) {
      if (error.status === 401 && protectedRequest) {
        try { await refreshSession(); return await raw(workspacePrefix() + '/' + String(path).replace(/^\/+/, ''), method, body); }
        catch (refreshError) { accessToken = ''; currentUser = null; emit('flowva:auth-required', { reason: refreshError.message }); throw new ApiError('Your FlowvaMarket session has expired. Please sign in again.', 401, 'auth_required'); }
      }
      throw error;
    }
  }
  async function upload(path, formData) {
    if (!accessToken) await ensureSession();
    const headers = { Accept: 'application/json', Authorization: 'Bearer ' + accessToken };
    let res;
    try { res = await fetch(apiBase() + workspacePrefix() + '/' + String(path).replace(/^\/+/, ''), { method: 'POST', credentials: 'include', headers, body: formData }); }
    catch { throw new ApiError('Cannot reach the Flowva server.', 0, 'network'); }
    let json = null; try { json = await res.json(); } catch {}
    if (!res.ok) throw new ApiError(json?.message || json?.error || 'Upload failed (' + res.status + ')', res.status, json?.code || '');
    return json && 'data' in json ? json.data : json;
  }
  async function login(email, password) {
    const data = await raw('/api/auth/login', 'POST', { email: String(email).trim().toLowerCase(), password }, { auth: false });
    if (!data?.accessToken || !data?.user?.id) throw new ApiError('The marketplace did not return a valid account session.', 502, 'invalid_auth_response');
    accessToken = data.accessToken; currentUser = data.user;
    emit('flowva:auth', { user: currentUser, authenticated: true, source: 'login' });
    return currentUser;
  }
  async function signup(input) {
    const data = await raw('/api/auth/signup', 'POST', { role: 'BUYER', name: input.name, email: String(input.email).trim().toLowerCase(), password: input.password, country: input.country || 'ghana' }, { auth: false });
    // Signup may require email verification; only establish a session if the API actually returned one.
    if (data?.accessToken && data?.user?.id) {
      accessToken = data.accessToken; currentUser = data.user;
      emit('flowva:auth', { user: currentUser, authenticated: true, source: 'signup' });
    }
    return data;
  }
  async function me() {
    if (!accessToken) await ensureSession();
    const data = await raw('/api/auth/me');
    currentUser = data?.user || data;
    emit('flowva:auth', { user: currentUser, authenticated: true, source: 'me' });
    return currentUser;
  }
  async function logout() {
    try { await raw('/api/auth/logout', 'POST', {}); } finally {
      accessToken = ''; currentUser = null;
      emit('flowva:auth', { user: null, authenticated: false, source: 'logout' });
    }
  }
  root.FlowvaAPI = {
    ApiError,
    auth: { login, signup, logout, refresh: refreshSession, me, ensureSession, user: () => currentUser },
    setAccessToken(token) { accessToken = typeof token === 'string' ? token : ''; },
    hasAccessToken() { return !!accessToken; },
    me,
    health: () => raw('/api/health', 'GET', undefined, { auth: false }),
    credits: () => request('GET', 'credits'),
    creditPacks: currency => request('GET', 'credits/packs' + (currency ? '?currency=' + enc(currency) : '')),
    projects: {
      list: async () => ({ data: await request('GET', 'projects') }),
      get: async id => ({ data: await request('GET', 'projects/' + enc(id)) }),
      create: async data => ({ data: await request('POST', 'projects', data) }),
      update: async (id, data) => ({ data: await request('PUT', 'projects/' + enc(id), data) }),
      remove: async id => ({ data: await request('DELETE', 'projects/' + enc(id)) })
    },
    templates: { list: async () => { const value = await raw('/api/templates', 'GET', undefined, { auth: false }); return { data: value?.templates || value?.items || value?.data || [] }; }, publish: formData => upload('templates/publish', formData) },
    chats: {
      list: () => request('GET', 'chats'),
      create: data => request('POST', 'chats', data),
      messages: id => request('GET', 'chats/' + enc(id) + '/messages'),
      addMessage: (id, data) => request('POST', 'chats/' + enc(id) + '/messages', data)
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
