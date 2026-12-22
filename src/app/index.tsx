import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, ToyIcon, type ToyArt } from '../components/icons';
import { haptic } from '../lib/haptics';
import { play } from '../lib/sound';
import { prefs, setPrefs } from '../lib/store';
import { font, ink, muted, shadow } from '../theme';

type Card = { href: Href; art: ToyArt; title: string; text: string; bg: string; wide?: boolean };

const CARDS: Card[] = [
  { href: '/boss', art: 'boss', title: 'Beat the boss', text: 'Four animated cartoon bosses. Slap, pie, bonk.', bg: '#DDE3EE', wide: true },
  { href: '/smash', art: 'smash', title: 'Smash room', text: 'Throw plates, glasses and an old printer at a brick wall.', bg: '#F3DED3', wide: true },
  { href: '/shred', art: 'shred', title: 'Worry shredder', text: "Write what's bugging you, then shred, burn or crumple it. Nothing is saved.", bg: '#E3E7F0', wide: true },
  { href: '/pop', art: 'pop', title: 'Pop-it', text: 'Five shapes, a real flip and a race mode.', bg: '#FFE0E9' },
  { href: '/spin', art: 'spin', title: 'Spinner', text: 'Flick it. Unlock metal, glow and rainbow.', bg: '#DCE6FF' },
  { href: '/wrap', art: 'wrap', title: 'Bubble wrap', text: 'An endless roll with golden bubbles.', bg: '#D8F3EB' },
  { href: '/board', art: 'board', title: 'Click board', text: 'Switches, keys, a dial and a joystick.', bg: '#FFE9CC' },
  { href: '/breathe', art: 'breathe', title: 'Breathe', text: 'Calm, box and 4-7-8 breathing.', bg: '#E7E0FF' },
  { href: '/squishy', art: 'squishy', title: 'Squishy', text: 'Blob, bread, peach or cat. Try slime mode.', bg: '#FFDDD2' }
];

export default function Home() {
  const ins = useSafeAreaInsets();
  const [p, setP] = useState(prefs());
  const toggle = (k: 'sound' | 'haptics') => {
    const n = { ...p, [k]: !p[k] };
    setP(n); setPrefs(n);
    if (k === 'sound' && n.sound) play('click');
    if (k === 'haptics' && n.haptics) haptic(true);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#F6F4EF' }} contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: ins.bottom + 24, paddingHorizontal: 16 }}>
      <View style={s.row}>
        <Text style={s.h1} accessibilityRole="header">Unwind</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable accessibilityRole="switch" accessibilityLabel="Sound" accessibilityState={{ checked: p.sound }} onPress={() => toggle('sound')} style={[s.pill, shadow, !p.sound && s.off]}>
            <Icon name={p.sound ? 'soundOn' : 'soundOff'} size={18} color={p.sound ? ink : '#9AA3B8'} />
          </Pressable>
          <Pressable accessibilityRole="switch" accessibilityLabel="Haptics" accessibilityState={{ checked: p.haptics }} onPress={() => toggle('haptics')} style={[s.pill, shadow, !p.haptics && s.off]}>
            <Icon name={p.haptics ? 'hapOn' : 'hapOff'} size={18} color={p.haptics ? ink : '#9AA3B8'} />
          </Pressable>
        </View>
      </View>
      <Text style={s.tag}>Pick a toy. Breathe out.</Text>
      <View style={s.grid}>
        {CARDS.map(c => (
          <Pressable key={c.title} accessibilityRole="button" accessibilityLabel={c.title + '. ' + c.text}
            onPress={() => { play('click', 0.6); haptic(); router.push(c.href); }}
            style={({ pressed }) => [s.card, shadow, c.wide ? s.wide : s.half, pressed && { transform: [{ scale: 0.97 }] }]}>
            <View style={[s.ico, { backgroundColor: c.bg }]}><ToyIcon kind={c.art} /></View>
            <View style={c.wide ? { flex: 1 } : undefined}>
              <Text style={s.cardT}>{c.title}</Text>
              <Text style={s.cardS}>{c.text}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 },
  h1: { fontFamily: font.black, fontSize: 34, color: ink },
  tag: { fontFamily: font.bold, fontSize: 15, color: muted, marginTop: 2, marginBottom: 16 },
  pill: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  off: { backgroundColor: '#ECEEF3' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 14, gap: 10 },
  wide: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14 },
  half: { width: '48%', flexGrow: 1, flexBasis: '45%' },
  ico: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cardT: { fontFamily: font.black, fontSize: 17, color: ink },
  cardS: { fontFamily: font.bold, fontSize: 13, color: muted, marginTop: 2, lineHeight: 17 }
});
