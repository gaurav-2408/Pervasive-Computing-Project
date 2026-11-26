import { useState } from 'react';
import type { Walkway } from './types';
import { useWalkingPace } from './useWalkingPace';
import { ArrowUp, CornerDownLeft, CornerDownRight, LocateFixed, Navigation, Square, Volume2, VolumeX } from 'lucide-react';
import type { useLiveNavigation } from './useLiveNavigation';
import { clockTime } from './time';
type Live = ReturnType<typeof useLiveNavigation>;
export default function LiveNavigationPanel({live,onStart,available,ways}:{live:Live;onStart:()=>void;available:boolean;ways:Walkway[]}) {
  const labels:Record<string,string>={idle:'Live walking navigation',locating:'Finding your location',routing:'Updating route',navigating:'Navigation active','off-route':'Recalculating your walk','weak-signal':'Waiting for reliable GPS',error:'Navigation unavailable',arrived:'Mapped arrival point reached'};
  const [sharePace, setSharePace] = useState(false);
  const sharing = sharePace && live.active && live.status !== 'arrived' && live.status !== 'error';
  const paceStatus = useWalkingPace(sharing, live.fix, ways);
  const p=live.progress;
  const Icon=p?.next.maneuver==='LEFT'?CornerDownLeft:p?.next.maneuver==='RIGHT'?CornerDownRight:ArrowUp;
  return <section className={`panel live-navigation ${live.active?'is-live':''}`} aria-label="Live walking navigation">
    <div className="live-header"><span className="icon-box"><LocateFixed size={21}/></span><div><h2>{labels[live.status]}</h2><p>{live.active?'Device GPS · campus walking':'Follow mapped campus paths with GPS guidance.'}</p></div>
      {live.active?<button className="secondary" onClick={live.stop}><Square size={14}/> Stop</button>:<button className="primary" onClick={onStart} disabled={!available}><Navigation size={16}/> Start live navigation</button>}
    </div>
    {live.message&&<p className={`live-message ${live.status==='error'||live.status==='weak-signal'?'live-warning':''}`} role="status">{live.message}</p>}
    {live.active && live.planNotice && <p className="live-message" role="status">{live.planNotice}</p>}
    {live.active&&p&&live.status==='navigating'&&<div className="live-guidance"><Icon size={35}/><div><strong>{p.distanceToTurn<15?'Now':`In ${Math.round(p.distanceToTurn)} m`}</strong><p>{p.next.instruction}</p></div><div className="live-eta"><strong>{Math.max(1,Math.ceil(p.minutesRemaining))} min</strong><span>{p.distanceRemaining} m remaining</span><span>Arrival about {clockTime(new Date(Date.now() + p.minutesRemaining * 60_000))} IST</span></div></div>}
    {live.active&&<div className="live-tools"><span>{live.fix?`GPS accuracy ±${Math.round(live.fix.accuracy)} m`:'Awaiting GPS permission / fix'}</span><span>Keep the page open while walking</span><button aria-pressed={live.voice} onClick={()=>live.setVoice(!live.voice)}>{live.voice?<Volume2 size={16}/>:<VolumeX size={16}/>} Voice {live.voice?'on':'off'}</button>{live.status!=='arrived'&&<button onClick={live.retry}>Retry location</button>}</div>}
    <div className="pace-control"><label><input type="checkbox" checked={sharePace}
      onChange={event => setSharePace(event.target.checked)}/>Share my walking pace during live navigation</label>
      <small>Shares the matched path and speed for a two-minute congestion estimate.</small>
      {sharing && <small role="status">{paceStatus}</small>}</div>
    {!live.active&&<p className="live-privacy">The app requests your location when you detect it or start live navigation. The campus server uses it to calculate routes. On a phone, use HTTPS and allow precise location.</p>}
  </section>;
}
