import { Scooter } from './bits';

// Vadodara at dusk: kites over the rooftops, and a scooter on its round.
const Window = ({ x, y, w = 18, h = 24, d }) => (
  <rect className={d ? 'win' : undefined} x={x} y={y} width={w} height={h} rx="2" fill="#ffc861" style={d ? { animationDelay: `${d}s` } : undefined} />
);

const Kite = ({ x, y, size, a, b, d, tail }) => (
  <g className="kite" style={{ animationDelay: `${d}s`, transformOrigin: `${x + 60}px 420px` }}>
    <path d={`M${x} ${y + size}Q${x - 40} ${y + 170} ${x + 60} 420`} fill="none" stroke="#fff" strokeOpacity=".28" />
    <g transform={`translate(${x} ${y}) rotate(14)`}>
      <path d={`M0 ${-size}L${size * 0.8} 0 0 ${size}z`} fill={a} />
      <path d={`M0 ${-size}L${-size * 0.8} 0 0 ${size}z`} fill={b} />
      <path d={`M0 ${size}l-7 13h14z`} fill={tail} />
    </g>
  </g>
);

export default function HeroScene() {
  return (
    <svg className="scene" viewBox="0 0 1440 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c1046" />
          <stop offset=".45" stopColor="#5b1f73" />
          <stop offset=".74" stopColor="#c02c74" />
          <stop offset="1" stopColor="#ff9a3c" />
        </linearGradient>
        <radialGradient id="sun"><stop offset="0" stopColor="#ffe2a0" /><stop offset="1" stopColor="#ffb31a" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1440" height="640" fill="url(#sky)" />
      <circle className="sun" cx="1010" cy="470" r="210" fill="url(#sun)" />
      <g fill="#fff">
        {[[90, 70], [240, 40], [420, 96], [610, 36], [760, 84], [930, 48], [1130, 90], [1290, 44], [1390, 120], [330, 150]].map(([x, y], i) => (
          <circle key={x} className="star" cx={x} cy={y} r={i % 3 ? 1.6 : 2.4} style={{ animationDelay: `${i * 0.45}s` }} />
        ))}
      </g>

      <Kite x={860} y={130} size={30} a="#ffb31a" b="#ffd27a" tail="#e0246a" d={0} />
      <Kite x={1240} y={120} size={24} a="#19a3ad" b="#7fe0dc" tail="#ffb31a" d={-2.4} />
      <Kite x={1010} y={270} size={17} a="#ff5b94" b="#ffa8c6" tail="#fff" d={-4} />

      {/* Far rooftops */}
      <path fill="#7a2577" opacity=".75" d="M0 560V430h60v-34h54v34h46v-60h26v-22h20v22h26v60h70v-26h88v26h40l40-34 40 34h50v-70q34-46 68 0v70h60v-38h92v38h70v-54h50v54h36l44-36 44 36h40v-80q26-38 52 0v80h70v-30h84v30h90v-52h60v52h60v130z" />
      <path fill="#4a1a63" d="M0 580V480h92v-30h70v30h64v-52h86v52h96l44-38 44 38h110v-34h76v34h120v-56h94v56h74l46-40 46 40h92v-32h88v32h104v-46h100v46h90v100z" />

      {/* Sender's house */}
      <g>
        <path d="M120 580V416h176v164z" fill="#19a3ad" />
        <path d="M108 416h200v-14H108z" fill="#0a6d76" />
        <path d="M132 402v-26h152v26" fill="none" stroke="#0a6d76" strokeWidth="6" />
        <path d="M158 402v-26m26 26v-26m26 26v-26m26 26v-26m24 26v-26" stroke="#0a6d76" strokeWidth="4" />
        <Window x={140} y={440} w={34} h={40} /><Window x={242} y={440} w={34} h={40} d={1.2} />
        <path d="M186 580v-84q22-22 44 0v84z" fill="#2c1046" /><circle cx="222" cy="542" r="3" fill="#ffb31a" />
        <path d="M140 580v-56h34v56z" fill="#0a6d76" />
      </g>

      {/* Shop and flats */}
      <g>
        <path d="M380 580V458h150v122z" fill="#ffb31a" />
        <path d="M370 458h170l-12 30H382z" fill="#e0246a" />
        <path d="M399 458h28l-3 30h-26zm57 0h28l1 30h-28zm55 0h29l-12 30h-15z" fill="#ffe9f1" />
        <path d="M396 504h64v76h-64z" fill="#2c1046" /><Window x={476} y={506} w={38} h={34} d={2.4} />
      </g>
      <g>
        <path d="M600 580V360h132v220z" fill="#8f3d9c" /><path d="M592 360h148v-12H592z" fill="#5b1f73" />
        {[0, 1, 2, 3].map((r) => [0, 1, 2].map((c) => <Window key={`${r}${c}`} x={618 + c * 36} y={380 + r * 46} h={26} d={(r * 3 + c) % 4 === 1 ? 0.8 + r : 0} />))}
      </g>
      <g>
        <path d="M820 580V440l70-52 70 52v140z" fill="#ff7a59" /><path d="M808 446l82-62 82 62-9 11-73-55-73 55z" fill="#a8321f" />
        <Window x={842} y={466} w={30} h={34} /><Window x={908} y={466} w={30} h={34} d={3} />
        <path d="M872 580v-58h36v58z" fill="#2c1046" />
      </g>

      {/* Recipient's house: the door lights up as the scooter arrives */}
      <g>
        <path d="M1080 580V400h190v180z" fill="#ffe2a6" /><path d="M1066 400h218v-16h-218z" fill="#e88c00" />
        <path d="M1110 384v-44h70v44z" fill="#ffd27a" /><path d="M1100 340h90v-10h-90z" fill="#e88c00" />
        <Window x={1130} y={350} w={30} h={24} d={2} />
        <Window x={1098} y={428} w={38} h={42} /><Window x={1214} y={428} w={38} h={42} d={1.7} />
        <path d="M1154 580v-92q22-22 44 0v92z" fill="#0a6d76" /><path className="door-glow" d="M1154 580v-92q22-22 44 0v92z" fill="#fff3c9" />
        <path d="M1096 580v-52h42v52z" fill="#e0246a" opacity=".85" />
      </g>

      {/* Neem trees */}
      {[[330, 1], [780, 0.85], [1030, 1.05], [1350, 1.2], [50, 1.1]].map(([x, s]) => (
        <g key={x} transform={`translate(${x} 580) scale(${s})`}>
          <path d="M-4 0v-52h8V0z" fill="#2c1046" />
          <g className="leaves"><circle cy="-78" r="32" fill="#1c8552" /><circle cx="-20" cy="-60" r="21" fill="#17704a" /><circle cx="20" cy="-62" r="22" fill="#2aa368" /></g>
        </g>
      ))}

      <path d="M0 578h1440v62H0z" fill="#1d0a30" />
      <path d="M0 578h1440v5H0z" fill="#ffb31a" opacity=".5" />
      <path className="lane" d="M0 614h1440" stroke="#fff" strokeOpacity=".55" strokeWidth="4" strokeDasharray="38 30" />
      <g className="rider"><Scooter x="0" y="536" width="98" height="72" /></g>
    </svg>
  );
}
