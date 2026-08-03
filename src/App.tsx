import { useMemo, useState } from 'react'
import { ArrowRight, Check, CheckCircle2, ChevronDown, CircleDot, Copy, ExternalLink, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, Route, ShieldCheck, Sparkles, Wallet } from 'lucide-react'
import { executeRoute, parseSecret, type HopUpdate } from './solana'

const NETWORKS = {
  devnet: { label: 'Devnet', rpc: 'https://api.devnet.solana.com', explorer: 'https://explorer.solana.com/tx/' },
  mainnet: { label: 'Mainnet beta', rpc: 'https://api.mainnet-beta.solana.com', explorer: 'https://explorer.solana.com/tx/' },
}
type Network = keyof typeof NETWORKS

const short = (value: string) => value ? `${value.slice(0, 4)}...${value.slice(-4)}` : '—'

export default function App() {
  const [network, setNetwork] = useState<Network>('devnet')
  const [secret, setSecret] = useState('')
  const [destination, setDestination] = useState('')
  const [amount, setAmount] = useState('0.01')
  const [hops, setHops] = useState(2)
  const [showSecret, setShowSecret] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [running, setRunning] = useState(false)
  const [updates, setUpdates] = useState<HopUpdate[]>([])
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const sourceAddress = useMemo(() => { try { return secret ? parseSecret(secret).publicKey.toBase58() : '' } catch { return '' } }, [secret])

  async function run() {
    setError(''); setDone(false); setUpdates([]); setRunning(true)
    try {
      await executeRoute({ rpc: NETWORKS[network].rpc, secret, destination, amountSol: Number(amount), hopCount: hops, onUpdate: (update) => setUpdates((old) => [...old, update]) })
      setDone(true); setSecret('')
    } catch (err) { setError(err instanceof Error ? err.message : 'The route could not be completed.') }
    finally { setRunning(false) }
  }

  const explorer = (sig: string) => `${NETWORKS[network].explorer}${sig}${network === 'devnet' ? '?cluster=devnet' : ''}`
  return <div className="app-shell">
    <div className="aurora aurora-one"/><div className="aurora aurora-two"/>
    <header><a className="brand" href="#"><span className="brand-mark"><Route size={20}/></span><span>Solana<span>Hop</span></span></a><div className="header-actions"><div className="status"><i/> Browser-only</div><label className="network"><CircleDot size={14}/><select value={network} onChange={(e) => setNetwork(e.target.value as Network)} disabled={running}><option value="devnet">Devnet</option><option value="mainnet">Mainnet beta</option></select><ChevronDown size={14}/></label></div></header>
    <main>
      <section className="hero"><div className="eyebrow"><Sparkles size={14}/> PRIVATE KEY NEVER LEAVES THIS DEVICE</div><h1>Move SOL.<br/><em>Leave no keys behind.</em></h1><p>Route a transfer through fresh, one-time wallets. Every step is signed locally in your browser and settled on Solana.</p></section>
      <section className="workspace">
        <div className="panel form-panel">
          <div className="panel-heading"><div><span className="step-num">01</span><h2>Configure your route</h2></div><span className="chain-chip">{NETWORKS[network].label}</span></div>
          <div className="field"><label><KeyRound size={15}/> Wallet A private key</label><div className="input-wrap"><input type={showSecret ? 'text' : 'password'} value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Base58 key or [JSON byte array]" autoComplete="off" spellCheck={false}/><button className="icon-btn" onClick={() => setShowSecret(!showSecret)} aria-label="Toggle key visibility">{showSecret ? <EyeOff/> : <Eye/>}</button></div>{sourceAddress && <div className="detected"><Check size={13}/> Source detected: {short(sourceAddress)}</div>}</div>
          <div className="route-line"><span/><ArrowRight/><span/></div>
          <div className="field"><label><Wallet size={15}/> Wallet B destination</label><input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Solana wallet address" spellCheck={false}/></div>
          <div className="grid-two"><div className="field"><label>Amount to deliver</label><div className="amount-input"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}/><span>SOL</span></div></div><div className="field"><label>One-time wallets</label><div className="counter"><button onClick={() => setHops(Math.max(0, hops - 1))}>−</button><strong>{hops}</strong><button onClick={() => setHops(Math.min(8, hops + 1))}>+</button></div></div></div>
          <div className="route-preview"><div className="preview-head"><span>Route preview</span><span>{hops + 1} transactions</span></div><div className="nodes"><div className="node source"><Wallet size={16}/><small>A</small></div>{Array.from({length: hops}).map((_, i) => <div className="node-group" key={i}><i/><div className="node hop"><Sparkles size={14}/><small>{i + 1}</small></div></div>)}<div className="node-group"><i/><div className="node target"><Wallet size={16}/><small>B</small></div></div></div><p>One-time keypairs exist only in memory and are discarded when complete.</p></div>
          <label className="consent"><input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)}/><span className="fake-check">{acknowledged && <Check/>}</span><span>I understand transactions are irreversible and all transfers remain publicly visible on-chain.</span></label>
          {error && <div className="error">{error}</div>}
          <button className="primary" onClick={run} disabled={!acknowledged || running}>{running ? <><LoaderCircle className="spin"/>Routing transfer…</> : <><Route/>Start secure route<ArrowRight/></>}</button>
        </div>
        <aside>
          <div className="panel safety"><div className="shield"><ShieldCheck/></div><h3>Built for self-custody</h3><p>No accounts. No database. No key storage. Your private key is parsed and used only inside this tab.</p><ul><li><LockKeyhole/><span><b>Local signing</b><small>Nothing sensitive is sent to a server</small></span></li><li><Sparkles/><span><b>Fresh keypairs</b><small>Generated with secure browser randomness</small></span></li><li><CheckCircle2/><span><b>Confirmed hops</b><small>Each transfer settles before the next</small></span></li></ul></div>
          {(running || updates.length > 0) && <div className="panel progress"><div className="progress-title"><h3>{done ? 'Route complete' : 'Route progress'}</h3><span>{updates.length}/{hops + 1}</span></div><div className="bar"><i style={{width: `${updates.length/(hops+1)*100}%`}}/></div>{updates.map((u) => <div className="tx" key={u.signature}><CheckCircle2/><div><b>{u.index === 0 ? 'Wallet A' : `Hop ${u.index}`} → {u.index === hops ? 'Wallet B' : `Hop ${u.index + 1}`}</b><small>{u.amount.toFixed(6)} SOL · {short(u.signature)}</small></div><a href={explorer(u.signature)} target="_blank" rel="noreferrer"><ExternalLink/></a></div>)}</div>}
          <div className="notice"><b>Before you continue</b><p>Test on Devnet first. Keep this tab open until every hop confirms. Closing or refreshing mid-route may strand funds in an unrecoverable one-time wallet.</p></div>
        </aside>
      </section>
    </main>
    <footer><span>SolanaHop</span><span>Open interface · Client-side only</span><button onClick={() => navigator.clipboard.writeText(location.href)}><Copy/> Copy app link</button></footer>
  </div>
}
