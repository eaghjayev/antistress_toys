// Line icons and the home-screen toy artwork, ported from the web version's inline SVGs.
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

export type IconName = 'back' | 'stop' | 'timer' | 'refresh' | 'lock' | 'star' | 'soundOn' | 'soundOff' | 'hapOn' | 'hapOff' | 'people' | 'wipe' | 'broom';

export function Icon({ name, size = 20, color = '#1E2233' }: { name: IconName; size?: number; color?: string }) {
  const s = { stroke: color, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'back' && <Path d="M15 18l-6-6 6-6" {...s} strokeWidth={2.6} />}
      {name === 'stop' && <Rect x={6} y={6} width={12} height={12} rx={2.5} fill={color} />}
      {name === 'timer' && <G {...s}><Circle cx={12} cy={13} r={8} /><Path d="M12 9v4l2.5 2M9 2h6" /></G>}
      {name === 'refresh' && <G {...s}><Path d="M3 12a9 9 0 1 0 3-6.7" /><Path d="M3 4v5h5" /></G>}
      {name === 'lock' && <G {...s} strokeWidth={2.6}><Rect x={5} y={11} width={14} height={10} rx={2} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" /></G>}
      {name === 'star' && <Path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z" fill={color} />}
      {(name === 'soundOn' || name === 'soundOff') && (
        <G {...s}>
          <Path d="M11 5L6 9H3v6h3l5 4V5z" />
          {name === 'soundOn' ? <Path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <Path d="M16 9l5 6M21 9l-5 6" />}
        </G>
      )}
      {(name === 'hapOn' || name === 'hapOff') && (
        <G {...s}>
          <Rect x={7} y={3} width={10} height={18} rx={2.5} />
          {name === 'hapOn' ? <Path d="M3 9v6M21 9v6" /> : <Path d="M3 3l18 18" />}
        </G>
      )}
      {name === 'people' && <G {...s}><Circle cx={9} cy={8} r={3.5} /><Path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" /><Circle cx={17} cy={9} r={2.5} /><Path d="M16 14c3 0 5 2 5 5" /></G>}
      {name === 'broom' && <G {...s}><Path d="M15 3l-4 9" /><Path d="M6 12h10l2 9H4z" /><Path d="M8 15l-1 6M11.5 15v6M15 15l1 6" /></G>}
      {name === 'wipe' && <G {...s}><Path d="M4 20h16" /><Path d="M7 16l9-9 3 3-9 9H7z" /></G>}
    </Svg>
  );
}

export type ToyArt = 'boss' | 'smash' | 'shred' | 'pop' | 'spin' | 'wrap' | 'board' | 'breathe' | 'squishy';

export function ToyIcon({ kind }: { kind: ToyArt }) {
  switch (kind) {
    case 'boss':
      return (
        <Svg width={50} height={50} viewBox="0 0 50 50">
          <Ellipse cx={25} cy={20} rx={12} ry={14} fill="#F1C6A4" />
          <Path d="M13 17c1-8 23-8 24 0-3-3-6-4-12-4s-9 1-12 4z" fill="#8E8E96" />
          <Circle cx={20.5} cy={20} r={1.8} fill="#1E2233" /><Circle cx={29.5} cy={20} r={1.8} fill="#1E2233" />
          <Path d="M21 27q4-2 8 0" stroke="#8B3A3A" strokeWidth={2} fill="none" strokeLinecap="round" />
          <Path d="M8 50c1-9 8-13 17-13s16 4 17 13z" fill="#2D3A5C" />
          <Path d="M22 37h6l-1 3 2 10h-8l2-10z" fill="#C8323C" />
        </Svg>
      );
    case 'smash':
      return (
        <Svg width={48} height={48} viewBox="0 0 48 48">
          <Rect x={2} y={4} width={44} height={26} rx={3} fill="#C46A4E" />
          <Path d="M2 13h44M2 22h44M14 4v9M30 4v9M22 13v9M38 13v9M8 22v8M30 22v8" stroke="#E9D3C6" strokeWidth={1.6} />
          <Path d="M24 17l-4-5M24 17l6-4M24 17l1 6M24 17l-7 2" stroke="#2A1A14" strokeWidth={1.8} strokeLinecap="round" />
          <Path d="M8 40l5-4 4 3-3 5zM22 42l4-6 5 2-2 6zM34 39l6-3 2 5-5 3z" fill="#fff" stroke="#8A93AE" strokeWidth={1} />
          <Path d="M2 46h44" stroke="#8B6B4E" strokeWidth={3} />
        </Svg>
      );
    case 'shred':
      return (
        <Svg width={46} height={46} viewBox="0 0 46 46">
          <Rect x={11} y={4} width={24} height={18} rx={2} fill="#FFFDF6" stroke="#8A93AE" strokeWidth={1.5} />
          <Path d="M15 10h16M15 15h12" stroke="#2B3A67" strokeWidth={1.8} strokeLinecap="round" />
          <Rect x={5} y={21} width={36} height={10} rx={3} fill="#1E2233" />
          <Path d="M13 31v12M18 31v9M23 31v13M28 31v8M33 31v11" stroke="#8A93AE" strokeWidth={2.6} strokeLinecap="round" />
        </Svg>
      );
    case 'pop':
      return (
        <Svg width={44} height={44} viewBox="0 0 44 44">
          <Circle cx={13} cy={13} r={8} fill="#F06A97" /><Circle cx={31} cy={13} r={8} fill="#FFB347" />
          <Circle cx={13} cy={31} r={8} fill="#4FC3A1" /><Circle cx={31} cy={31} r={8} fill="#7C8CF8" />
        </Svg>
      );
    case 'spin':
      return (
        <Svg width={46} height={46} viewBox="-24 -24 48 48">
          <G stroke="#3F6FE0" strokeWidth={13} strokeLinecap="round">
            <Line x1={0} y1={0} x2={0} y2={-13} /><Line x1={0} y1={0} x2={11.3} y2={6.5} /><Line x1={0} y1={0} x2={-11.3} y2={6.5} />
          </G>
          <Circle cx={0} cy={-13} r={4} fill="#DCE6FF" /><Circle cx={11.3} cy={6.5} r={4} fill="#DCE6FF" /><Circle cx={-11.3} cy={6.5} r={4} fill="#DCE6FF" />
          <Circle r={5} fill="#fff" />
        </Svg>
      );
    case 'wrap':
      return (
        <Svg width={44} height={44} viewBox="0 0 44 44">
          <G fill="#fff" stroke="#1F9C7F" strokeWidth={2.5}>
            <Circle cx={11} cy={11} r={7} /><Circle cx={33} cy={11} r={7} /><Circle cx={22} cy={22} r={7} /><Circle cx={11} cy={33} r={7} /><Circle cx={33} cy={33} r={7} />
          </G>
        </Svg>
      );
    case 'board':
      return (
        <Svg width={46} height={46} viewBox="0 0 46 46">
          <Rect x={3} y={8} width={40} height={13} rx={6.5} fill="#E08A2E" /><Circle cx={36.5} cy={14.5} r={4.5} fill="#fff" />
          <Rect x={3} y={25} width={40} height={13} rx={6.5} fill="#fff" stroke="#E08A2E" strokeWidth={2} /><Circle cx={9.5} cy={31.5} r={4.5} fill="#E08A2E" />
        </Svg>
      );
    case 'breathe':
      return (
        <Svg width={46} height={46} viewBox="0 0 46 46">
          <Circle cx={23} cy={23} r={20} fill="#C9BBFF" /><Circle cx={23} cy={23} r={13} fill="#9A85F0" /><Circle cx={23} cy={23} r={6} fill="#6B4FD8" />
        </Svg>
      );
    case 'squishy':
      return (
        <Svg width={48} height={48} viewBox="0 0 48 48">
          <Ellipse cx={24} cy={27} rx={20} ry={15} fill="#F07A55" />
          <Circle cx={17} cy={25} r={2.4} fill="#1E2233" /><Circle cx={31} cy={25} r={2.4} fill="#1E2233" />
          <Path d="M20 31 Q24 34 28 31" stroke="#1E2233" strokeWidth={2.2} fill="none" strokeLinecap="round" />
        </Svg>
      );
  }
}
