// Projects saved on the server. The planner always works locally; this dialog links the open project to a
// server copy (so it opens on any computer that reaches the same API) and lists the others.
import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
import { api } from '../api/client';

const jt = (en, no) => PLAN.t(en, no);
const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(PLAN.lang === 'no' ? 'nb-NO' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }); };

export function ProjectsDialog({ project, link, syncState, onClose, onSaveNew, onOpen, onUnlink, onRestore, onDeleted }) {
  const [list, setList] = React.useState(null), [failed, setFailed] = React.useState(false), [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState(null), [versions, setVersions] = React.useState(null);
  const load = () => { setFailed(false); api.listProjects().then(setList, () => { setList(null); setFailed(true); }); };
  React.useEffect(load, [link && link.id, link && link.version]);
  React.useEffect(() => { setVersions(null); if (link) api.listVersions(link.id).then(setVersions, () => setVersions([])); }, [link && link.id, link && link.version]);
  const run = async f => { setBusy(true); try { await f(); } finally { setBusy(false); } };
  const row = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', gap: 8, alignItems: 'center', padding: '6px 8px', borderRadius: 3 };
  return <DS.Modal title={jt('Projects on the server', 'Prosjekter på serveren')} eyebrow={jt('Open on any computer', 'Åpne på hvilken som helst maskin')} width={560} onClose={onClose} onSubmit={e => { e.preventDefault(); onClose(); }}>
    {failed ? <>
      <DS.Hint>{jt('The Tomteplan API is not answering. Start it (dotnet run in api/Tomteplan.Api) and try again. Until then the project is kept in this browser, and Open / Save work with files as before.', 'Tomteplan-API-et svarer ikke. Start det (dotnet run i api/Tomteplan.Api) og prøv igjen. Inntil da ligger prosjektet i denne nettleseren, og Åpne / Lagre virker med filer som før.')}</DS.Hint>
      <DS.Button size="sm" icon="RefreshCw" onClick={load}>{jt('Try again', 'Prøv igjen')}</DS.Button>
    </> : <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <DS.Eyebrow>{jt('The open project', 'Det åpne prosjektet')}</DS.Eyebrow>
        {link ? <>
          <div style={{ fontSize: 12, lineHeight: 1.5 }}><strong style={{ fontWeight: 600 }}>{project.name}</strong>{' · '}
            {syncState === 'conflict' ? <span style={{ color: 'var(--text-danger)' }}>{jt('a newer version was saved somewhere else; saving is paused', 'en nyere versjon er lagret et annet sted; lagring er satt på pause')}</span>
              : syncState === 'offline' ? <span style={{ color: 'var(--text-danger)' }}>{jt('the server is not answering; changes are kept in this browser', 'serveren svarer ikke; endringer ligger i denne nettleseren')}</span>
              : jt(`saved on the server automatically (version ${link.version})`, `lagres automatisk på serveren (versjon ${link.version})`)}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {syncState === 'conflict' && <DS.Button size="sm" variant="primary" disabled={busy} onClick={() => run(() => onOpen(link.id))}>{jt('Load the newer version', 'Hent den nyere versjonen')}</DS.Button>}
            {syncState === 'conflict' && <DS.Button size="sm" disabled={busy} onClick={() => run(onSaveNew)}>{jt('Keep mine as a new project', 'Behold min som nytt prosjekt')}</DS.Button>}
            <DS.Button size="sm" disabled={busy} onClick={onUnlink}>{jt('Stop saving to the server', 'Slutt å lagre på serveren')}</DS.Button>
          </div>
          {versions && versions.length > 1 && <details>
            <summary style={{ fontSize: 12, cursor: 'pointer' }}>{jt(`History (${versions.length} saved versions)`, `Historikk (${versions.length} lagrede versjoner)`)}</summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 6, maxHeight: 150, overflow: 'auto' }}>
              {versions.map(v => <div key={v.version} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center', fontSize: 11.5 }}>
                <span>{jt('Version ', 'Versjon ') + v.version} · {when(v.savedAt)}</span>
                {v.version !== link.version && <DS.Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => onRestore(v.version))}>{jt('Bring back', 'Hent tilbake')}</DS.Button>}
              </div>)}
            </div>
          </details>}
        </> : <>
          <DS.Hint>{jt(`“${project.name}” is kept in this browser only. Save it to the server and it opens on any computer that reaches this API, with its photos and renders.`, `«${project.name}» ligger bare i denne nettleseren. Lagre det på serveren, så åpnes det på alle maskiner som når dette API-et, med bilder og foto.`)}</DS.Hint>
          <DS.Button variant="primary" icon="Upload" disabled={busy} onClick={() => run(onSaveNew)}>{jt('Save this project to the server', 'Lagre dette prosjektet på serveren')}</DS.Button>
        </>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <DS.Eyebrow>{jt('All projects', 'Alle prosjekter')}</DS.Eyebrow>
        {!list ? <DS.Hint>{jt('Loading…', 'Laster…')}</DS.Hint> : !list.length ? <DS.Hint>{jt('Nothing saved on the server yet.', 'Ingenting er lagret på serveren ennå.')}</DS.Hint>
          : <div role="list" style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 260, overflow: 'auto' }}>
            {list.map(p => <div role="listitem" key={p.id} style={{ ...row, border: '1px solid ' + (link && link.id === p.id ? 'var(--accent)' : 'var(--border)') }}>
              <span style={{ minWidth: 0 }}><span style={{ display: 'block', fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{when(p.updatedAt)}{link && link.id === p.id ? ' · ' + jt('open now', 'åpent nå') : ''}</span></span>
              {confirm === p.id ? <>
                <DS.Button size="sm" variant="primary" disabled={busy} onClick={() => run(async () => { await api.deleteProject(p.id); setConfirm(null); onDeleted(p.id); load(); })}>{jt('Delete for good', 'Slett for godt')}</DS.Button>
                <DS.Button size="sm" onClick={() => setConfirm(null)}>{jt('Keep', 'Behold')}</DS.Button>
              </> : <>
                <DS.Button size="sm" disabled={busy || (link && link.id === p.id && syncState !== 'conflict')} onClick={() => run(() => onOpen(p.id))}>{jt('Open', 'Åpne')}</DS.Button>
                <DS.IconButton icon="Trash2" label={jt('Delete ', 'Slett ') + p.name} onClick={() => setConfirm(p.id)} />
              </>}
            </div>)}
          </div>}
        <DS.Hint>{jt('There is no sign-in yet: everyone who can reach this API sees the same projects.', 'Det er ingen innlogging ennå: alle som når dette API-et ser de samme prosjektene.')}</DS.Hint>
      </div>
    </>}
    <DS.ButtonRow><DS.Button type="submit" variant="primary">{jt('Done', 'Ferdig')}</DS.Button></DS.ButtonRow>
  </DS.Modal>;
}
