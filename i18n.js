// Classic scripts only. The page and the shared score form have separate dictionaries.
(() => {
  const base = 'zh-Hant', storage = 'mg:lang';
  const requested = new URL(location.href).searchParams.get('lang');
  let saved;
  try { saved = localStorage.getItem(storage); } catch {} // file: or private browsing
  const preferences = [requested, saved, ...(navigator.languages || [])].filter(Boolean);
  const tables = new Map();
  let page, available = [base], active = base;
  const used = new Set(), drawn = new Set(), missing = new Set();
  const pseudo = requested === 'qps';
  function choose(codes) {
    if (pseudo) return 'qps';
    for (const tag of preferences) {
      const lower = tag.toLowerCase();
      const match = codes.find(c => c.toLowerCase() === lower)
        || codes.find(c => c.toLowerCase() === lower.split('-')[0])
        || (lower.split('-')[0] === 'zh' && base);
      if (match) return match;
    }
    return base;
  }
  function wrap(value) {
    if (typeof value === 'string') return '［' + value + '］';
    if (Array.isArray(value)) return value.map(wrap);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, wrap(v)]));
    return value;
  }
  function get(key, scope = page) {
    if (pseudo) used.add(scope + '.' + key);
    const dict = tables.get(scope);
    const current = dict?.get(api.lang), fallback = dict?.get(base);
    if (current && Object.hasOwn(current, key)) return current[key];
    if (fallback && Object.hasOwn(fallback, key)) return fallback[key];
    const id = scope + '.' + key;
    const message = 'Missing translation: ' + id;
    if (pseudo) throw Error(message);
    if (!missing.has(id)) {
      missing.add(id);
      console.error(message);
    }
    return key;
  }
  function t(key, args = {}, scope) {
    const value = get(key, scope);
    if (typeof value !== 'string' || !value.includes('{')) return value;
    return value.replace(/\{(\w+)\}/g, (token, k) => Object.hasOwn(args,k) ? args[k] : token);
  }
  const api = window.MGI18N = {
    get, t,
    has: scope => tables.has(scope),
    get lang() { return pseudo ? 'qps' : active; },
    languages: () => [...available],
    add(scope, code, data) {
      if (!tables.has(scope)) tables.set(scope, new Map());
      tables.get(scope).set(code, pseudo ? wrap(data) : data);
      if (scope !== 'score') {
        page = scope;
        if (!available.includes(code)) available.push(code);
        active = choose([...tables.get(page).keys()]);
        document.documentElement.lang = pseudo ? base : active;
      }
    },
    // Call from a parser-blocking inline script after the fallback dictionary.
    load(codes, folder = 'lang/') {
      available = [...new Set([base, ...codes.filter(c => c !== 'qps')])];
      const code = choose(available);
      if (code !== base && !pseudo && /^[a-zA-Z0-9-]+$/.test(code))
        document.write('<script src="' + folder + code + '.js"><\/script>');
    },
    set(code) {
      if (!available.includes(code)) return false;
      try { localStorage.setItem(storage, code); } catch {}
      const url = new URL(location.href);
      url.searchParams.set('lang', code);
      location.replace(url);
      return true;
    },
    apply() {
      // A cached page may call apply before a failed dictionary can be reported by the entry.
      if (!page) return;
      for (const el of document.querySelectorAll('[data-i18n]')) {
        const text = t(el.dataset.i18n);
        if (el.dataset.i18nAttr) el.setAttribute(el.dataset.i18nAttr, text);
        else el.textContent = text;
      }
    }
  };
  if (pseudo) {
    api.debug = { used, drawn };
    for (const method of ['fillText','strokeText']) {
      const proto = CanvasRenderingContext2D.prototype, draw = proto[method];
      proto[method] = function(text, ...args) {
        // Split lines, animated letters and separately styled numbers need visual review.
        let rest = String(text);
        while (/［[^［］]*］/.test(rest)) rest = rest.replace(/［[^［］]*］/g, '');
        if (/\p{Script=Han}/u.test(rest)) drawn.add(String(text));
        return draw.call(this, text, ...args);
      };
    }
  }
})();
