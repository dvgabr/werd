import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'sun'
  | 'mosque'
  | 'beads'
  | 'chart'
  | 'user'
  | 'back'
  | 'chevron'
  | 'chevronDown'
  | 'check'
  | 'plus'
  | 'minus'
  | 'bell'
  | 'location'
  | 'globe'
  | 'moon'
  | 'sliders'
  | 'more'
  | 'database'
  | 'share'
  | 'trash'
  | 'book'
  | 'clock'
  | 'flame'
  | 'edit'
  | 'close'
  | 'info'
  | 'calendar'
  | 'list'
  | 'star'
  | 'shuffle'
  | 'search'
  | 'copy'
  | 'arrowUp'
  | 'refresh'
  | 'download'
  | 'play'
  | 'pause'
  | 'next'
  | 'headphones'
  | 'library'
  | 'alignRight'
  | 'alignCenter'
  | 'alignLeft'
  | 'sunrise'
  | 'toilet'
  | 'droplet'
  | 'shirt'
  | 'door'
  | 'home'
  | 'car'
  | 'walk'
  | 'prayer'
  | 'dua'
  | 'utensils'
  | 'bed'
  | 'night'
  | 'menu';

type Props = {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
  /**
   * Mirror the glyph horizontally. The mirror is drawn inside the SVG rather than
   * applied as a style transform: React Native mirrors style transforms itself on
   * a right-to-left device, so a transform flip cancelled out there and every
   * arrow came out pointing the wrong way.
   */
  flip?: boolean;
  /** Turn the glyph clockwise, for a chevron that opens a list. */
  rotate?: number;
};

export function Icon({ name, size = 22, color, strokeWidth = 1.7, flip, rotate = 0 }: Props) {
  const common = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const body = (() => {
    switch (name) {
      case 'sun':
        return (
          <>
            <Circle cx={12} cy={12} r={4} {...common} />
            <Path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M19.1 4.9l-1.7 1.7M6.6 17.4l-1.7 1.7" {...common} />
          </>
        );
      case 'mosque':
        return (
          <>
            <Path d="M4 20v-5.1c0-2.9 3.6-5.2 8-5.2s8 2.3 8 5.2V20" {...common} />
            <Path d="M2.4 20h19.2" {...common} />
            <Path d="M10 20v-3.1a2 2 0 0 1 4 0V20" {...common} />
            <Path d="M12 3c1.3 1.1 2 2 2 3.1 0 1.2-1 2-2 2.9-1-.9-2-1.7-2-2.9C10 5 10.7 4.1 12 3z" {...common} />
          </>
        );
      case 'beads':
        return (
          <>
            <Circle cx={12} cy={5.2} r={1.7} {...common} />
            <Circle cx={17.6} cy={7.6} r={1.7} {...common} />
            <Circle cx={18.6} cy={13.2} r={1.7} {...common} />
            <Circle cx={15.4} cy={17.4} r={1.7} {...common} />
            <Circle cx={8.6} cy={17.4} r={1.7} {...common} />
            <Circle cx={5.4} cy={13.2} r={1.7} {...common} />
            <Circle cx={6.4} cy={7.6} r={1.7} {...common} />
            <Path d="M12 19.4v1.8M10.2 22.2h3.6" {...common} />
          </>
        );
      case 'chart':
        return (
          <>
            <Rect x={3.6} y={13} width={3.4} height={7.4} rx={1.1} {...common} />
            <Rect x={10.3} y={8.6} width={3.4} height={11.8} rx={1.1} {...common} />
            <Rect x={17} y={4.2} width={3.4} height={16.2} rx={1.1} {...common} />
          </>
        );
      case 'user':
        return (
          <>
            <Circle cx={12} cy={8.4} r={3.6} {...common} />
            <Path d="M4.8 20.2c0-3.6 3.2-5.7 7.2-5.7s7.2 2.1 7.2 5.7" {...common} />
          </>
        );
      case 'back':
      case 'chevron':
        return <Path d={name === 'back' ? 'M14.6 5.4 8 12l6.6 6.6' : 'M9.4 5.4 16 12l-6.6 6.6'} {...common} />;
      case 'play':
        return <Path d="M8 5.5 18.5 12 8 18.5Z" {...common} />;
      case 'pause':
        return (
          <>
            <Path d="M9 5.5v13" {...common} />
            <Path d="M15 5.5v13" {...common} />
          </>
        );
      case 'next':
        return (
          <>
            <Path d="M6.5 6.2 13.8 12l-7.3 5.8Z" {...common} />
            <Path d="M17.5 5.8v12.4" {...common} />
          </>
        );
      case 'headphones':
        return (
          <>
            <Path d="M4.6 15.5v-2.7a7.4 7.4 0 0 1 14.8 0v2.7" {...common} />
            <Path d="M4.6 15.2h1.9a1 1 0 0 1 1 1v2.6a1 1 0 0 1-1 1H5.6a1 1 0 0 1-1-1Z" {...common} />
            <Path d="M19.4 15.2h-1.9a1 1 0 0 0-1 1v2.6a1 1 0 0 0 1 1h.9a1 1 0 0 0 1-1Z" {...common} />
          </>
        );
      case 'library':
        return (
          <>
            <Path d="M4.5 5.2h4.2v13.6H4.5Z" {...common} />
            <Path d="M10.4 5.2h4.2v13.6h-4.2Z" {...common} />
            <Path d="M16.6 6.1l3.2-.9 2.4 12.8-3.2.9Z" {...common} />
          </>
        );
      case 'alignRight':
        return (
          <>
            <Path d="M4 6.5h16M6 12h14M4 17.5h16" {...common} />
          </>
        );
      case 'alignCenter':
        return (
          <>
            <Path d="M4 6.5h16M5 12h14M4 17.5h16" {...common} />
          </>
        );
      case 'alignLeft':
        return (
          <>
            <Path d="M4 6.5h16M4 12h14M4 17.5h16" {...common} />
          </>
        );
      case 'chevronDown':
        return <Path d="m6 9.5 6 6 6-6" {...common} />;
      case 'check':
        return <Path d="M5 12.6 9.4 17 19 7.2" {...common} />;
      case 'plus':
        return <Path d="M12 5.5v13M5.5 12h13" {...common} />;
      case 'minus':
        return <Path d="M5.5 12h13" {...common} />;
      case 'bell':
        return (
          <>
            <Path d="M12 3.6c3.2 0 5.3 2.4 5.3 5.6 0 4 1.5 5 2 5.6H4.7c.5-.6 2-1.6 2-5.6 0-3.2 2.1-5.6 5.3-5.6z" {...common} />
            <Path d="M10 18.6a2 2 0 0 0 4 0" {...common} />
          </>
        );
      case 'location':
        return (
          <>
            <Path d="M12 21s6.4-6.3 6.4-11a6.4 6.4 0 1 0-12.8 0C5.6 14.7 12 21 12 21z" {...common} />
            <Circle cx={12} cy={9.8} r={2.4} {...common} />
          </>
        );
      case 'globe':
        return (
          <>
            <Circle cx={12} cy={12} r={8.4} {...common} />
            <Path d="M3.6 12h16.8M12 3.6c2.4 2.4 3.6 5.3 3.6 8.4S14.4 18 12 20.4C9.6 18 8.4 15.1 8.4 12S9.6 6 12 3.6z" {...common} />
          </>
        );
      case 'moon':
        return <Path d="M20 14.6A8.6 8.6 0 0 1 9.4 4a8.6 8.6 0 1 0 10.6 10.6z" {...common} />;
      case 'sliders':
        return (
          <>
            <Path d="M4 7.5h16M4 12h16M4 16.5h16" {...common} />
            <Circle cx={9} cy={7.5} r={2} fill={color} stroke="none" />
            <Circle cx={15.5} cy={12} r={2} fill={color} stroke="none" />
            <Circle cx={7.5} cy={16.5} r={2} fill={color} stroke="none" />
          </>
        );
      case 'database':
        return (
          <>
            <Path d="M4.4 6.4c0-1.5 3.4-2.6 7.6-2.6s7.6 1.1 7.6 2.6S16.2 9 12 9 4.4 7.9 4.4 6.4z" {...common} />
            <Path d="M4.4 6.4v11.2c0 1.5 3.4 2.6 7.6 2.6s7.6-1.1 7.6-2.6V6.4" {...common} />
            <Path d="M4.4 12c0 1.5 3.4 2.6 7.6 2.6s7.6-1.1 7.6-2.6" {...common} />
          </>
        );
      case 'share':
        return (
          <>
            <Path d="M12 15.4V3.8M8.4 7.4 12 3.8l3.6 3.6" {...common} />
            <Path d="M5 13.4v6.2h14v-6.2" {...common} />
          </>
        );
      case 'copy':
        return (
          <>
            <Rect x={8.4} y={8.4} width={11.6} height={11.6} rx={2.2} {...common} />
            <Path d="M15.6 5.8V5a1.8 1.8 0 0 0-1.8-1.8H5.8A1.8 1.8 0 0 0 4 5v8a1.8 1.8 0 0 0 1.8 1.8h.8" {...common} />
          </>
        );
      case 'trash':
        return (
          <>
            <Path d="M4.8 7h14.4M9.4 7V4.8h5.2V7M6.6 7l.9 13.2h9l.9-13.2" {...common} />
          </>
        );
      case 'book':
        return (
          <>
            <Path d="M4.6 4.6h6.6a2.4 2.4 0 0 1 2.4 2.4v13a2.4 2.4 0 0 0-2.4-2.4H4.6z" {...common} />
            <Path d="M19.4 4.6h-6.6A2.4 2.4 0 0 0 10.4 7v13a2.4 2.4 0 0 1 2.4-2.4h6.6z" {...common} />
          </>
        );
      case 'clock':
        return (
          <>
            <Circle cx={12} cy={12} r={8.4} {...common} />
            <Path d="M12 7.6V12l3.2 2" {...common} />
          </>
        );
      case 'flame':
        return (
          <Path d="M12 21c3.5 0 5.9-2.3 5.9-5.4 0-4.4-4.5-6.2-4.5-11.6-2.2 1.6-3.4 3.6-3.4 5.4 0 1.2.4 2 .4 2s-1.3-.9-2.3-1.6c-.8 1-1.4 2.3-1.4 3.9C6.7 18.6 8.7 21 12 21z" {...common} />
        );
      case 'edit':
        return (
          <>
            <Path d="M4.4 19.6h4l9.6-9.6-4-4-9.6 9.6v4z" {...common} />
            <Path d="M14.4 5.4l4 4" {...common} />
          </>
        );
      case 'more':
        return <>{[5, 12, 19].map((cx) => <Circle key={cx} cx={cx} cy={12} r={1.6} fill={color} />)}</>;
      case 'close':
        return <Path d="M6 6l12 12M18 6 6 18" {...common} />;
      case 'info':
        return (
          <>
            <Circle cx={12} cy={12} r={8.4} {...common} />
            <Path d="M12 11v5.4M12 7.8v.2" {...common} />
          </>
        );
      case 'calendar':
        return (
          <>
            <Rect x={3.8} y={5.2} width={16.4} height={15} rx={2.4} {...common} />
            <Path d="M3.8 9.8h16.4M8.4 3.4v3.4M15.6 3.4v3.4" {...common} />
          </>
        );
      case 'list':
        return (
          <>
            <Path d="M8.4 6.6h11M8.4 12h11M8.4 17.4h11" {...common} />
            <Circle cx={4.9} cy={6.6} r={1.1} fill={color} stroke="none" />
            <Circle cx={4.9} cy={12} r={1.1} fill={color} stroke="none" />
            <Circle cx={4.9} cy={17.4} r={1.1} fill={color} stroke="none" />
          </>
        );
      case 'star':
        return <Path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z" {...common} />;
      case 'search':
        return (
          <>
            <Circle cx={10.8} cy={10.8} r={6.4} {...common} />
            <Path d="m15.6 15.6 4.2 4.2" {...common} />
          </>
        );
      case 'shuffle':
        return (
          <>
            <Path d="M3.4 6.4h3.2c1.5 0 2.9.8 3.7 2l5.4 7.4c.8 1.2 2.2 2 3.7 2h2.2" {...common} />
            <Path d="M3.4 18.2h3.2c1.5 0 2.9-.8 3.7-2l1.4-1.9" {...common} />
            <Path d="M13.6 9.6l2.1-3.2c.8-1.2 2.2-2 3.7-2h2.2" {...common} />
            <Path d="m18.5 2.9 3 2.5-3 2.5M18.5 14.7l3 2.5-3 2.5" {...common} />
          </>
        );
      case 'arrowUp':
        return <Path d="M12 19.4V4.6M6 10.6 12 4.6l6 6" {...common} />;
      case 'refresh':
        return (
          <>
            <Path d="M19.6 12a7.6 7.6 0 1 1-2.2-5.4" {...common} />
            <Path d="M19.6 4.2v5h-5" {...common} />
          </>
        );
      case 'download':
        return (
          <>
            <Path d="M12 3.8v11.4M7 10.4l5 5 5-5" {...common} />
            <Path d="M4.6 19.4h14.8" {...common} />
          </>
        );
      case 'sunrise':
        return (
          <>
            <Path d="M4 18.4h16M7.4 18.4a4.6 4.6 0 0 1 9.2 0" {...common} />
            <Path d="M12 5.2v3M5.4 9.4l1.8 1.6M18.6 9.4 16.8 11M2.6 13.6h2.2M19.2 13.6h2.2" {...common} />
          </>
        );
      case 'droplet':
        return (
          <Path d="M12 3.4c2.6 3.1 5.3 6 5.3 9.4a5.3 5.3 0 0 1-10.6 0c0-3.4 2.7-6.3 5.3-9.4z" {...common} />
        );
      case 'toilet':
        return (
          <>
            <Path d="M7.2 4.6h5.2v5.8H7.2z" {...common} />
            <Path d="M6.1 10.4h9.5c.9 0 1.5.8 1.3 1.7l-.9 4.6a2 2 0 0 1-2 1.6H9.4a2 2 0 0 1-2-1.6l-.9-4.6" {...common} />
            <Path d="M8.4 18.3v1.7M14.8 18.3v1.7" {...common} />
          </>
        );
      case 'shirt':
        return (
          <>
            <Path d="M9 4.4 5.2 6.2 3.6 10l3 1.4v8.2h10.8v-8.2l3-1.4-1.6-3.8L15 4.4a3 3 0 0 1-6 0z" {...common} />
            <Path d="M9.2 4.6a3 3 0 0 0 5.6 0" {...common} />
          </>
        );
      case 'door':
        return (
          <>
            <Path d="M6.2 20V4.8h11.6V20" {...common} />
            <Path d="M4 20h16" {...common} />
            <Path d="M14.2 12.2h.2" {...common} />
          </>
        );
      case 'home':
        return (
          <>
            <Path d="M3.8 11.4 12 4.4l8.2 7" {...common} />
            <Path d="M6.4 10.2v9.4h11.2v-9.4" {...common} />
            <Path d="M10 19.6v-5.2h4v5.2" {...common} />
          </>
        );
      case 'car':
        return (
          <>
            <Path d="M4.4 16.2v-3l1.5-4.2a2 2 0 0 1 1.9-1.3h8.4a2 2 0 0 1 1.9 1.3l1.5 4.2v3" {...common} />
            <Path d="M4.4 16.2h15.2M6.8 12.8h10.4" {...common} />
            <Circle cx={7.6} cy={17.4} r={1.5} {...common} />
            <Circle cx={16.4} cy={17.4} r={1.5} {...common} />
          </>
        );
      case 'walk':
        return (
          <>
            <Circle cx={13} cy={5} r={1.8} {...common} />
            <Path d="M12.6 8.2 10 10.4l-1 3.2M12.6 8.2l2.4 1.8 2.2.8M12.6 8.2l-1.2 5.2 2.4 2.2-.6 3.6M11.4 13.4 8.6 16l.4 3.4" {...common} />
          </>
        );
      case 'prayer':
        return (
          <>
            <Circle cx={12} cy={6} r={2} {...common} />
            <Path d="M7.6 19.5v-4.2c0-2.2 2-3.8 4.4-3.8s4.4 1.6 4.4 3.8v4.2" {...common} />
            <Path d="M5.2 19.5h13.6M9.4 11.5 8 15.8M14.6 11.5 16 15.8" {...common} />
          </>
        );
      case 'dua':
        return (
          <>
            <Path d="M8 13V6.4a1.2 1.2 0 0 1 2.4 0V11M10.4 11V4.8a1.2 1.2 0 0 1 2.4 0V11M12.8 11V5.4a1.2 1.2 0 0 1 2.4 0V12" {...common} />
            <Path d="M15.2 12V8.5a1.2 1.2 0 0 1 2.4 0v5.2c0 3.1-2.4 5.7-5.4 5.7h-1c-2.3 0-4.3-1.3-5.3-3.4l-1.6-3.2a1.3 1.3 0 0 1 2.2-1.4l1.5 1.8" {...common} />
          </>
        );
      case 'utensils':
        return (
          <>
            <Path d="M7.4 4.2v6.2M5.4 4.2v3.2a2 2 0 0 0 4 0V4.2M7.4 10.4v9.4" {...common} />
            <Path d="M16.4 4.2c-1.4 1.6-2.2 3.4-2.2 5.4 0 1.8 1 2.8 2.2 3.2v7.2M16.4 4.2c1.4 1.6 2.2 3.4 2.2 5.4 0 1.8-1 2.8-2.2 3.2" {...common} />
          </>
        );
      case 'bed':
        return (
          <>
            <Path d="M3.8 18.6v-6.2h16.4v6.2M3.8 16h16.4" {...common} />
            <Path d="M6.4 12.4V9.4a1.6 1.6 0 0 1 1.6-1.6h8a1.6 1.6 0 0 1 1.6 1.6v3" {...common} />
            <Path d="M8.6 12.4v-1.8h2.8v1.8" {...common} />
          </>
        );
      case 'night':
        return (
          <>
            <Path d="M18.6 14.4A7.2 7.2 0 0 1 9.6 5.4a7.2 7.2 0 1 0 9 9z" {...common} />
            <Path d="m16.6 4.2.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" {...common} />
          </>
        );
      case 'menu':
        return <Path d="M4 6.5h16M4 12h16M4 17.5h16" {...common} />;
      default:
        return null;
    }
  })();

  // Both the mirror and the turn happen in SVG coordinates, so the layout
  // direction of the device cannot flip them a second time.
  const turns = [rotate ? `rotate(${rotate} 12 12)` : '', flip ? 'translate(24 0) scale(-1 1)' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {turns ? <G transform={turns}>{body}</G> : body}
    </Svg>
  );
}
