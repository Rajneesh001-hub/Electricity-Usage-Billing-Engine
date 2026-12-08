import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDownUp, Bolt, Calculator, Check, ChevronDown, RotateCcw, Zap } from 'lucide-react'

const API = 'http://localhost:8080/api'
const SAMPLE = [10, 20, 15, 30, 25, 10, 40]
let initialLoad = null

function Panel({ children, className = '' }) { return <section className={`panel ${className}`}>{children}</section> }
function Field({ label, value, onChange, type = 'number', min, placeholder }) {
  return <label className="field"><span>{label}</span><input type={type} value={value} min={min} placeholder={placeholder} onChange={e => onChange(e.target.value)} /></label>
}
function Button({ children, onClick, secondary = false, icon: Icon, disabled = false }) {
  return <button type="button" className={`button ${secondary ? 'button-secondary' : 'button-primary'}`} onClick={onClick} disabled={disabled}>{Icon && <Icon size={15} strokeWidth={2.2} />}{children}</button>
}
function App() {
  const [input, setInput] = useState(SAMPLE.join(', '))
  const [values, setValues] = useState([])
  const [ready, setReady] = useState(false)
  const [start, setStart] = useState('2')
  const [end, setEnd] = useState('5')
  const [queryStart, setQueryStart] = useState('2')
  const [queryEnd, setQueryEnd] = useState('5')
  const [operation, setOperation] = useState('increment')
  const [amount, setAmount] = useState('5')
  const [queriedRange, setQueriedRange] = useState(null)
  const [queryTotal, setQueryTotal] = useState(0)
  const [queryLabel, setQueryLabel] = useState('No query yet')
  const [lastUpdate, setLastUpdate] = useState('No updates yet')
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const total = useMemo(() => values.reduce((a, b) => a + b, 0), [values])

  const request = async (route, payload) => {
    const response = await fetch(`${API}${route}`, {
      method: payload ? 'POST' : 'GET',
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'The backend request failed.')
    return result
  }
  const notify = message => { setToast(message); window.setTimeout(() => setToast(''), 3200) }
  const run = async action => {
    setBusy(true)
    try { await action() } catch (error) { notify(error.message || 'Could not reach the C++ backend. Start it on port 8080.') }
    finally { setBusy(false) }
  }
  const parseInput = () => {
    const parsed = input.split(',').map(v => v.trim()).filter(Boolean).map(Number)
    if (!parsed.length || parsed.some(v => !Number.isSafeInteger(v))) throw new Error('Enter one or more whole numbers separated by commas.')
    return parsed
  }
  const initialize = () => run(async () => {
    const result = await request('/initialize', { values: parseInput() })
    setValues(result.values); setReady(true); setQueriedRange(null); setQueryLabel('No query yet'); setQueryTotal(0)
    notify(`Initialized ${result.size} days of consumption.`)
  })
  const reset = () => {
    setInput(SAMPLE.join(', '))
    run(async () => {
      const result = await request('/initialize', { values: SAMPLE })
      setValues(result.values); setReady(true); setStart('2'); setEnd('5'); setQueryStart('2'); setQueryEnd('5'); setAmount('5'); setOperation('increment')
      await request('/update', { start: 2, end: 5, value: 5, operation: 'increment' })
      setValues([10, 25, 20, 35, 30, 10, 40]); setQueriedRange([2, 5]); setQueryTotal(110); setQueryLabel('Days 2–5'); setLastUpdate('Increment days 2–5 by 5'); notify('Sample data restored.')
    })
  }
  const update = () => run(async () => {
    const first = Number(start), last = Number(end), value = Number(amount)
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > values.length) throw new Error(`Choose a valid day range from 1 to ${values.length}.`)
    if (!Number.isSafeInteger(value)) throw new Error('Enter a whole number for the update value.')
    const result = await request('/update', { start: first, end: last, value, operation })
    setValues(current => current.map((dayValue, index) => index >= first - 1 && index < last ? operation === 'increment' ? dayValue + value : value : dayValue))
    setLastUpdate(`${operation === 'increment' ? 'Increment' : 'Assign'} days ${first}–${last} ${operation === 'increment' ? 'by' : 'to'} ${value}`)
    notify('Range update applied.')
  })
  const query = () => run(async () => {
    const first = Number(queryStart), last = Number(queryEnd)
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > values.length) throw new Error(`Choose a valid day range from 1 to ${values.length}.`)
    const result = await request('/query', { start: first, end: last })
    setQueriedRange([first, last]); setQueryTotal(result.total); setQueryLabel(`Days ${first}–${last}`)
  })

  useEffect(() => {
    let active = true
    const load = async () => {
      setBusy(true)
      try {
        if (!initialLoad) initialLoad = (async () => {
          const state = await request('/state')
          if (state.size > 0) return { values: state.values, seeded: false }
          await request('/initialize', { values: SAMPLE })
          await request('/update', { start: 2, end: 5, value: 5, operation: 'increment' })
          const result = await request('/query', { start: 2, end: 5 })
          return { values: SAMPLE.map((value, index) => index >= 1 && index <= 4 ? value + 5 : value), seeded: true, total: result.total }
        })()
        const state = await initialLoad
        if (!active) return
        setValues(state.values)
        if (state.seeded) {
          setQueriedRange([2, 5]); setQueryTotal(state.total); setQueryLabel('Days 2–5')
          setLastUpdate('Increment days 2–5 by 5')
        }
      } catch (error) {
        initialLoad = null
        if (active) notify(`Could not connect to the C++ API: ${error.message}`)
      } finally {
        if (active) { setReady(true); setBusy(false) }
      }
    }
    load()
    return () => { active = false }
  }, [])

  return <div className="app-shell">
    <header className="topbar"><div className="header-inner"><div className="brand-mark"><Zap size={22} fill="currentColor" /></div><div className="brand-copy"><h1>Electricity Usage Billing Engine</h1><p>Manage daily electricity consumption efficiently.</p></div><div className="algorithm-pill"><Activity size={15} /><span>Lazy Segment Tree</span></div></div></header>
    <main className="dashboard">
      {toast && <div className="toast" role="status"><Check size={16} />{toast}</div>}
      <Panel className="input-panel"><div className="section-head"><div><h2>Daily Consumption Input</h2><p>Enter comma-separated daily electricity units to build the segment tree.</p></div><Button secondary icon={RotateCcw} onClick={reset} disabled={busy}>Reset Sample</Button></div>
        <div className="input-layout"><div className="input-main"><Field label="Daily Electricity Units (kWh)" type="text" value={input} onChange={setInput} placeholder="e.g. 10, 20, 15, 30"/><p className="field-hint">Example: 10, 20, 15, 30, 25, 10, 40</p></div><div className="input-action"><Button onClick={initialize} disabled={busy || !ready} >{busy ? 'Working…' : 'Initialize Data'}</Button></div></div>
      </Panel>

      <div className="work-grid"><div className="left-stack">
        <Panel><div className="section-head"><div><h2>Range Update</h2><p>Apply a lazy increment or assignment across a contiguous day range.</p></div></div>
          <div className="form-grid"><Field label="Start Day" value={start} onChange={setStart} min="1"/><Field label="End Day" value={end} onChange={setEnd} min="1"/><label className="field"><span>Operation</span><div className="select-wrap"><select value={operation} onChange={e => setOperation(e.target.value)}><option value="increment">Increment</option><option value="assign">Assignment</option></select><ChevronDown size={16}/></div></label><Field label="Value (kWh)" value={amount} onChange={setAmount}/></div>
          <div className="panel-footer"><p>Last applied: <strong>{lastUpdate}</strong></p><Button onClick={update} disabled={busy || !ready} icon={ArrowDownUp}>Apply Update</Button></div>
        </Panel>
        <Panel><div className="section-head"><div><h2>Range Sum Query</h2><p>Calculate total electricity consumption over a day interval.</p></div></div>
          <div className="form-grid query-fields"><Field label="Start Day" value={queryStart} onChange={setQueryStart} min="1"/><Field label="End Day" value={queryEnd} onChange={setQueryEnd} min="1"/></div>
          <div className="query-result"><div><span>Calculated Range Total</span><p>{queryLabel}</p></div><strong>{queryTotal.toLocaleString()} <small>units</small></strong></div>
          <div className="panel-footer query-footer"><span></span><Button onClick={query} disabled={busy || !ready} icon={Calculator}>Calculate Sum</Button></div>
        </Panel>
      </div>

      <Panel className="display-panel"><div className="display-heading"><div><h2>Daily Consumption Display</h2><p>{queriedRange ? `Highlighted rows indicate the active query range (Days ${queriedRange[0]}–${queriedRange[1]}).` : 'Run a range query to highlight the active days.'}</p></div><div className="display-total"><span>Total Consumption</span><strong>{total.toLocaleString()} <small>kWh</small></strong></div></div>
        <div className="table-wrap"><table><thead><tr><th>Day</th><th>Electricity Units (kWh)</th></tr></thead><tbody>{values.map((value, index) => { const day = index + 1; const active = queriedRange && day >= queriedRange[0] && day <= queriedRange[1]; return <tr key={day} className={active ? 'active-row' : ''}><td>Day {day}</td><td>{value.toLocaleString()}</td></tr> })}</tbody></table></div>
        {!ready && <div className="empty-note">Initialize your daily data to begin.</div>}
      </Panel></div>

      <Panel className="summary-panel"><div className="section-head"><div><h2>Results Summary</h2><p>Live output from the Lazy Segment Tree state after updates and queries.</p></div></div><div className="summary-grid"><div className="summary-card"><span>Updated Daily Consumption</span><strong className="array-value">[{values.join(', ')}]</strong></div><div className="summary-card"><span>Total Electricity Consumption</span><strong>{total.toLocaleString()} <small>kWh</small></strong></div><div className="summary-card summary-highlight"><span>Latest Range Query ({queryLabel})</span><strong>{queryTotal.toLocaleString()} <small>units</small></strong></div></div></Panel>
      <footer className="page-footer"><span><Bolt size={14}/> Range operations powered by lazy propagation</span><span>{values.length} days initialized</span></footer>
    </main>
  </div>
}

export default App
