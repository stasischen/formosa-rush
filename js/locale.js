// A cached pre-i18n page can import any one new module before main.js runs.
if (!globalThis.MGI18N) await import('../i18n.js');
if (!MGI18N.has('formosa-rush')) await import('../lang/zh-Hant.js');

// Keep this out of the import contract with older versions of core.js.
export const labelWidth = pixels => MGI18N.lang === 'zh-Hant' ? undefined : pixels;
