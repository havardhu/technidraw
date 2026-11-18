// API keys for image services. The user brings their own key; it is kept encrypted in this browser
// (see keys/keyVault.ts) and only ever leaves it in the header of a render request.
import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
import { api } from '../api/client';
import { renderProviders } from '../imaging/renderClient';
import { keyVault } from '../keys/keyVault';

const kt = (en, no) => PLAN.t(en, no);

export function KeysDialog({ provider, onClose }) {
  const [providers, setProviders] = React.useState(null), [failed, setFailed] = React.useState(false);
  const [sel, setSel] = React.useState(provider || ''), [keys, setKeys] = React.useState([]);
  const [value, setValue] = React.useState(''), [busy, setBusy] = React.useState(false), [msg, setMsg] = React.useState(null), [changed, setChanged] = React.useState(false);
  const reload = () => keyVault.list().then(setKeys);
  React.useEffect(() => { renderProviders().then(p => { setProviders(p); setSel(s => s || (p[0] && p[0].id) || ''); }, () => setFailed(true)); reload(); }, []);
  const prov = providers && providers.find(p => p.id === sel), info = keys.find(k => k.provider === sel);
  const save = async force => {
    const key = value.trim(); if (!key || !prov) return;
    setBusy(true); setMsg(null);
    let ok = true, why = '';
    if (!force) { try { const r = await api.validateKey(prov.id, key); ok = r.ok; why = r.message || ''; } catch (e) { ok = false; why = e.code === 'network' ? kt('The API is not answering, so the key could not be checked.', 'API-et svarer ikke, så nøkkelen kunne ikke sjekkes.') : e.message; } }
    if (!ok) { setBusy(false); setMsg({ error: true, text: kt('The key was not accepted: ', 'Nøkkelen ble ikke godtatt: ') + why, retry: true }); return; }
    await keyVault.set(prov.id, key); setValue(''); setChanged(true); await reload(); setBusy(false);
    setMsg({ text: keyVault.persistent() ? kt('Key saved in this browser, encrypted.', 'Nøkkelen er lagret kryptert i denne nettleseren.') : kt('Key kept until you close this tab; this browser cannot store it safely.', 'Nøkkelen beholdes til du lukker fanen; denne nettleseren kan ikke lagre den trygt.') });
  };
  const forget = async () => { await keyVault.forget(sel); setChanged(true); await reload(); setMsg({ text: kt('Key removed from this browser.', 'Nøkkelen er fjernet fra denne nettleseren.') }); };
  return <DS.Modal title={kt('API keys', 'API-nøkler')} eyebrow={kt('3D render', '3D-visning')} onClose={() => onClose(changed)} onSubmit={e => { e.preventDefault(); if (value.trim()) save(false); else onClose(changed); }}>
    {failed ? <DS.Hint>{kt('The Tomteplan API is not answering, so the list of image services is not available. Start the API and open this again.', 'Tomteplan-API-et svarer ikke, så listen over bildetjenester er ikke tilgjengelig. Start API-et og åpne dette igjen.')}</DS.Hint>
      : !providers ? <DS.Hint>{kt('Loading…', 'Laster…')}</DS.Hint> : <>
        {providers.length > 1 && <DS.Field label={kt('Image service', 'Bildetjeneste')}><DS.Select value={sel} onChange={e => { setSel(e.target.value); setValue(''); setMsg(null); }} options={providers.map(p => ({ value: p.id, label: p.name }))} /></DS.Field>}
        {info ? <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 12 }}>{kt(`A ${prov ? prov.name : ''} key is saved, ending in `, `En ${prov ? prov.name : ''}-nøkkel er lagret, slutter på `)}<code style={{ fontFamily: 'var(--font-mono)' }}>…{info.last4}</code></span>
          <DS.Button size="sm" icon="Trash2" onClick={forget}>{kt('Forget key', 'Glem nøkkelen')}</DS.Button>
        </div> : <DS.Hint>{kt(`No ${prov ? prov.name : ''} key saved yet.`, `Ingen ${prov ? prov.name : ''}-nøkkel lagret ennå.`)}</DS.Hint>}
        <DS.Field label={info ? kt('Replace with a new key', 'Bytt til ny nøkkel') : kt('Your API key', 'Din API-nøkkel')}>
          <DS.TextInput mono type="password" autoComplete="off" spellCheck={false} value={value} placeholder={prov ? prov.keyHint : ''} onChange={e => { setValue(e.target.value); setMsg(null); }} /></DS.Field>
        {msg && <div role={msg.error ? 'alert' : 'status'} style={{ fontSize: 12, lineHeight: 1.5, color: msg.error ? 'var(--text-danger)' : 'var(--accent)' }}>{msg.text}
          {msg.retry && <> <a href="#" onClick={e => { e.preventDefault(); save(true); }}>{kt('Save it anyway', 'Lagre den likevel')}</a></>}</div>}
        <DS.Hint>{prov && prov.keyUrl ? kt(`Create a key at ${prov.keyUrl}. `, `Lag en nøkkel på ${prov.keyUrl}. `) : ''}{kt('The key is encrypted and kept in this browser only. It is never saved in the project, and the server uses it for one render at a time without storing it. Renders are billed to your own account, so a key with a spending limit is a good idea.', 'Nøkkelen krypteres og blir bare i denne nettleseren. Den lagres aldri i prosjektet, og serveren bruker den til ett bilde om gangen uten å lagre den. Bildene faktureres din egen konto, så en nøkkel med forbruksgrense er lurt.')}</DS.Hint>
      </>}
    <DS.ButtonRow><DS.Button onClick={() => onClose(changed)}>{kt('Close', 'Lukk')}</DS.Button>
      <DS.Button type="submit" variant="primary" disabled={busy || !value.trim() || !prov}>{busy ? kt('Checking…', 'Sjekker…') : kt('Save key', 'Lagre nøkkel')}</DS.Button></DS.ButtonRow>
  </DS.Modal>;
}
