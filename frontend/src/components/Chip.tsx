const pins = Array.from({length: 18}, (_, i) => i * 11 - 93.5);
const faces = [0,90,180,270];

// The four banks share a footprint. Depth offsets are applied in screen space.
export function Chip() {
  const plane = 'matrix(.91 .43 -.81 .51 322 132)';
  return <svg className="processor" viewBox="0 0 620 280" aria-hidden="true">
    <defs>
      <linearGradient id="lid" x2=".85" y2=".95">
        <stop stopColor="#515357"/><stop offset=".28" stopColor="#2c2e34"/><stop offset=".68" stopColor="#191b20"/><stop offset="1" stopColor="#101216"/>
      </linearGradient>
      <linearGradient id="metal">
        {['#5e3928','#e29265','#fff2cd','#855840','#4d352a'].map((color,i)=><stop key={color} offset={i/4} stopColor={color}/>)}
      </linearGradient>
      <radialGradient id="heat"><stop stopColor="#ff661b" stopOpacity=".52"/><stop offset="1" stopColor="#ff4d00" stopOpacity="0"/></radialGradient>
      <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0h4" stroke="#fff" opacity=".055"/></pattern>
      <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4"/></filter>
      <g id="wires">
        {pins.map((x,i)=>{
          const extra=26+Math.abs(x)*.81;
          const d=`M${x} -114 v-${extra} l${x*.85} -${Math.abs(x)*.85} v-${30+22*(i%6)} l${x*.54} -${Math.abs(x)*.54} v-164`;
          return <g key={i}>
            <path d={d} fill="none" stroke={i%4===1?'#f76827':'#ad7255'} strokeWidth={i%4===1?1.65:.9} opacity={i%4===1?.85:.4}/>
            {i%4===1 && <><path d={d} fill="none" stroke="#ff691b" strokeWidth="5" filter="url(#glow)"/><path className="signal" d={d} fill="none" stroke="#ffdbb2" strokeWidth="2" strokeDasharray="9 430" strokeDashoffset={i*17}/></>}
            {i%3===0 && <circle cx={x*1.85} cy={-114-extra-Math.abs(x)*.85} r="3.8" stroke="#bb7047" strokeWidth="1.4" fill="#18171b"/>}
          </g>
        })}
      </g>
      <g id="pins">{pins.map(x=><g key={x}>
        <rect x={x-3} y="-137" width="6" height="31" rx="1" fill="url(#metal)"/>
        <path d={`M${x-3} -128h6v5h-6z`} fill="#211813" opacity=".7"/>
        <path d={`M${x-3} -134h6m-6 13h6`} stroke="#ffc091"/>
      </g>)}</g>
    </defs>
    <ellipse cx="322" cy="162" rx="270" ry="142" fill="url(#heat)"/>
    <g transform={`translate(0 24) ${plane}`}>
      {faces.map(a=><use key={a} href="#wires" transform={`rotate(${a})`}/>)}
      <rect x="-121" y="-121" width="242" height="242" rx="12" stroke="#ff771e" strokeWidth="11" filter="url(#glow)"/>
      {faces.map(a=><use key={a} href="#pins" transform={`rotate(${a})`}/>)}
    </g>
    {Array.from({length:25},(_,i)=><rect key={i} transform={`translate(0 ${22-i}) ${plane}`} x="-113" y="-113" width="226" height="226" rx="10" fill={i===0?'#ffac60':i<4?'#fb621d':i===8?'#393332':i===23?'#757170':'#0b0b0d'}/>)}
    <g transform={`translate(0 -3) ${plane}`}>
      <rect x="-112" y="-112" width="224" height="224" rx="10" fill="url(#lid)" stroke="#616067"/>
      <rect x="-108" y="-108" width="216" height="216" rx="8" fill="url(#hatch)" stroke="#24252a"/>
      <rect x="-93" y="-93" width="186" height="186" rx="6" fill="none" stroke="#ffffff" strokeOpacity=".17"/>
      <circle cx="-81" cy="-81" r="4.5" fill="#ff894a"/>
      <path transform="translate(-71 -21)" fill="#ff773e" d="M10 4h27l-5 8H5zm-2 11h22l-5 8H3zm-2 11h12l-5 8H1z"/>
      <text x="-29" y="10" fontWeight="800" fontSize="34" fill="#fafafa" letterSpacing="-1.6">FirmAI</text>
      <text x="-1" y="37" fontFamily="IBM Plex Mono" fontSize="10" textAnchor="middle" letterSpacing="2.5" fill="#b7b4b3">MCU  •  328P</text>
      <path d="M67 82h14v-14" stroke="#f89b6b" fill="none" strokeWidth="2"/>
    </g>
  </svg>;
}
