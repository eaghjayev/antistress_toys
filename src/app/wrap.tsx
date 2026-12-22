// Bubble wrap: an endless roll. Rare golden bubbles burst with sparks. Big or small bubbles.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, StyleSheet, Text, View } from 'react-native';
import { Note, Screen, Seg, TopBar, styles as ui } from '../components/ui';
import { haptic } from '../lib/haptics';
import { pick, play, preload, type SoundName } from '../lib/sound';
import { get, set } from '../lib/store';
import { screens } from '../theme';

const T = screens.wrap;
type Row = { id: number; gold: boolean[]; popped: boolean[]; v: number };
type St = { popped: number; golden: number; big: boolean };
const BIG: SoundName[] = ['wrap0', 'wrap1', 'wrap2', 'wrap3', 'wrap4', 'wrap5'];
const SMALL: SoundName[] = ['wrapS0', 'wrapS1', 'wrapS2', 'wrapS3'];

let nextId = 1;
const makeRows = (n: number, cols: number): Row[] =>
  Array.from({ length: n }, () => ({ id: nextId++, gold: Array.from({ length: cols }, () => Math.random() < 1 / 45), popped: Array(cols).fill(false), v: 0 }));

function Sparks({ size }: { size: number }) {
  const parts = useMemo(() => Array.from({ length: 10 }, () => { const a = Math.random() * 6.28, d = 30 + Math.random() * 30; return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, t: new Animated.Value(0) }; }), []);
  useEffect(() => { Animated.parallel(parts.map(p => Animated.timing(p.t, { toValue: 1, duration: 600, useNativeDriver: true }))).start(); }, [parts]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      {parts.map((p, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFC21A',
          opacity: p.t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateX: p.t.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) }, { translateY: p.t.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] }) }, { scale: p.t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] }) }]
        }} />
      ))}
      <View style={{ width: size, height: size }} />
    </View>
  );
}

const Bubble = memo(function Bubble({ size, gold, popped: was, onPop }: { size: number; gold: boolean; popped: boolean; onPop: () => void }) {
  // Popped state is local so the bubble flattens on the same frame as the tap,
  // without waiting for the whole list to re-render.
  const [popped, setPopped] = useState(was);
  const sc = useRef(new Animated.Value(was ? 0.8 : 1)).current;
  useEffect(() => { setPopped(was); sc.setValue(was ? 0.8 : 1); }, [was, sc]);
  const pop = () => {
    if (popped) return;
    onPop(); // sound and haptic first
    setPopped(true);
    sc.setValue(0.74);
    Animated.spring(sc, { toValue: 0.8, useNativeDriver: true, speed: 60, bounciness: 10 }).start();
  };
  return (
    <View onTouchStart={pop} style={{ width: size, height: size }}
      accessible accessibilityRole="button" accessibilityLabel={gold ? 'Golden bubble' : 'Bubble'} accessibilityState={{ selected: popped }}>
      <Animated.View style={[
        s.b, { width: size, height: size, borderRadius: size / 2, transform: [{ scale: sc }] },
        gold ? s.gold : null, popped && (gold ? s.goldP : s.popped)
      ]}>
        {!popped ? <View style={[s.hi, { width: size * 0.42, height: size * 0.32, borderRadius: size, left: size * 0.16, top: size * 0.14 }]} /> : null}
      </Animated.View>
      {popped && gold ? <Sparks size={size} /> : null}
    </View>
  );
});

const RowView = memo(function RowView({ row, cols, size, onPop }: { row: Row; v: number; cols: number; size: number; onPop: (r: Row, c: number) => void }) {
  const shift = (row.id % 2 ? 0.28 : -0.28) * size;
  return (
    <View style={{ flexDirection: 'row', gap: 7, justifyContent: 'center', transform: [{ translateX: shift }], marginBottom: 7 }}>
      {Array.from({ length: cols }, (_, c) => (
        <Bubble key={c} size={size} gold={row.gold[c]} popped={row.popped[c]} onPop={() => onPop(row, c)} />
      ))}
    </View>
  );
}, (a, b) => a.row === b.row && a.v === b.v && a.size === b.size && a.cols === b.cols);

export default function Wrap() {
  const st = useRef(get<St>('wrap', { popped: 0, golden: 0, big: true })).current;
  const [big, setBig] = useState(st.big);
  const [w, setW] = useState(0);
  const cols = big ? 5 : 8;
  const size = w ? Math.floor(Math.min(big ? 60 : 38, (w - 20 - 7 * (cols - 1)) / (cols + 0.6))) : 0;
  const [rows, setRows] = useState<Row[]>(() => makeRows(30, cols));
  const [counts, setCounts] = useState({ popped: st.popped, golden: st.golden });
  const list = useRef<FlatList<Row>>(null);

  useEffect(() => { preload([...BIG, ...SMALL], 4); preload(['gold']); return () => set('wrap', st); }, [st]);
  const bigRef = useRef(big); bigRef.current = big;

  const fresh = (c = cols) => { setRows(makeRows(30, c)); list.current?.scrollToOffset({ offset: 0, animated: false }); };
  const onPop = useCallback((r: Row, c: number) => {
    play(pick(bigRef.current ? BIG : SMALL));
    if (r.gold[c]) { play('gold', 0.8); haptic(true); st.golden++; } else haptic();
    r.popped[c] = true; // remembered for when the row scrolls back into view
    st.popped++;
    setCounts({ popped: st.popped, golden: st.golden });
    if (st.popped % 10 === 0) set('wrap', st);
  }, [st]);
  const renderRow = useCallback(({ item }: { item: Row }) => <RowView row={item} v={item.v} cols={cols} size={size} onPop={onPop} />, [cols, size, onPop]);

  return (
    <Screen bg={T.bg}>
      <TopBar title="Bubble wrap" right="refresh" rightLabel="Fresh roll" onRight={() => { fresh(); play('squish', 0.4); haptic(true); }} />
      <View style={s.head}>
        <View>
          <Text style={[ui.big, { fontSize: 38, lineHeight: 44 }]}>{counts.popped}</Text>
          <Text style={[ui.sub, { color: T.note }]}>popped · {counts.golden} golden</Text>
        </View>
        <Seg items={[['big', 'Big'], ['small', 'Small']]} value={big ? 'big' : 'small'}
          onChange={v => { const b = v === 'big'; setBig(b); st.big = b; set('wrap', st); fresh(b ? 5 : 8); }} />
      </View>
      <View style={s.sheet} onLayout={e => setW(e.nativeEvent.layout.width)}>
        {size > 0 ? (
          <FlatList ref={list} data={rows} keyExtractor={r => String(r.id)}
            renderItem={renderRow}
            contentContainerStyle={{ paddingTop: 12, paddingBottom: 40 }}
            onEndReachedThreshold={1.5} onEndReached={() => setRows(x => [...x, ...makeRows(12, cols)])}
            showsVerticalScrollIndicator={false} initialNumToRender={14} windowSize={9} />
        ) : null}
      </View>
      <View style={[ui.foot, { paddingTop: 10 }]}><Note color={T.note}>Endless roll: scroll for more. Golden bubbles are rare.</Note></View>
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12 },
  sheet: { flex: 1, marginHorizontal: 16, marginTop: 12, borderRadius: 24, backgroundColor: 'rgba(255,255,255,.6)', borderWidth: 1, borderColor: 'rgba(31,156,127,.2)', overflow: 'hidden' },
  b: { backgroundColor: '#DDF3EA', borderWidth: 1.5, borderColor: 'rgba(31,156,127,.35)', shadowColor: '#1F9C7F', shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 3 }, overflow: 'hidden' },
  hi: { position: 'absolute', backgroundColor: 'rgba(255,255,255,.95)' },
  gold: { backgroundColor: '#FFD95C', borderColor: '#D9A21E', shadowColor: '#FFC828', shadowOpacity: 0.7, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  popped: { backgroundColor: 'rgba(31,156,127,.1)', borderColor: 'rgba(31,156,127,.22)', shadowOpacity: 0 },
  goldP: { backgroundColor: 'rgba(232,178,28,.25)', borderColor: 'rgba(217,162,30,.4)', shadowOpacity: 0 }
});

