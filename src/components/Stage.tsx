// A full-size Skia canvas that redraws every frame and reports every finger.
// Toys pass a draw(canvas, w, h, dt) callback and touch handlers; nothing else to wire up.
import { Canvas, Picture, Skia, type SkCanvas, type SkPicture } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, useManualGesture } from 'react-native-gesture-handler';

export type Touch = { id: number; x: number; y: number };

type Props = {
  style?: StyleProp<ViewStyle>;
  /** Draw one frame. Return false to skip redrawing (nothing changed). */
  draw: (c: SkCanvas, w: number, h: number, dt: number) => void | boolean;
  /** Pause the frame loop (e.g. while a sheet covers the toy). */
  paused?: boolean;
  /** Hide the last drawn frame (e.g. after an animation ends). */
  blank?: boolean;
  onDown?: (changed: Touch[], all: Touch[]) => void;
  onMove?: (all: Touch[]) => void;
  onUp?: (changed: Touch[], all: Touch[]) => void;
  onSize?: (w: number, h: number) => void;
  children?: React.ReactNode;
  testID?: string;
};

const toT = (a: readonly { id: number; x: number; y: number }[]): Touch[] => a.map(t => ({ id: t.id, x: t.x, y: t.y }));

/** Calls cb(dt) every animation frame while active. */
export function useLoop(cb: (dt: number) => void, active = true) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let raf = 0, last = 0;
    const f = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      ref.current(dt);
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

export function Stage(p: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [pic, setPic] = useState<SkPicture | null>(null);
  const recorder = useMemo(() => Skia.PictureRecorder(), []);
  const props = useRef(p);
  props.current = p;

  useLoop(dt => {
    const c = recorder.beginRecording(Skia.XYWHRect(0, 0, size.w, size.h));
    const keep = props.current.draw(c, size.w, size.h, dt);
    const next = recorder.finishRecordingAsPicture();
    if (keep !== false) setPic(next);
  }, !p.paused && size.w > 0);

  const gesture = useManualGesture({
    runOnJS: true,
    onTouchesDown: e => props.current.onDown?.(toT(e.changedTouches), toT(e.allTouches)),
    onTouchesMove: e => props.current.onMove?.(toT(e.allTouches)),
    onTouchesUp: e => props.current.onUp?.(toT(e.changedTouches), toT(e.allTouches)),
    onTouchesCancel: e => props.current.onUp?.(toT(e.changedTouches), toT(e.allTouches))
  });

  const hasTouch = !!(p.onDown || p.onMove || p.onUp);
  const body = (
      <View
        style={[styles.fill, p.style]}
        testID={p.testID}
        onLayout={e => {
          const { width, height } = e.nativeEvent.layout;
          setSize({ w: width, h: height });
          props.current.onSize?.(width, height);
        }}>
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">{pic && !p.blank ? <Picture picture={pic} /> : null}</Canvas>
        {p.children}
      </View>
  );
  return hasTouch ? <GestureDetector gesture={gesture}>{body}</GestureDetector> : body;
}

/** Touch handling without a canvas, for widgets like dials and sliders. */
export function useTouches(h: { onDown?: (t: Touch[]) => void; onMove?: (all: Touch[]) => void; onUp?: (t: Touch[], all: Touch[]) => void }) {
  const ref = useRef(h);
  ref.current = h;
  return useManualGesture({
    runOnJS: true,
    onTouchesDown: e => ref.current.onDown?.(toT(e.changedTouches)),
    onTouchesMove: e => ref.current.onMove?.(toT(e.allTouches)),
    onTouchesUp: e => ref.current.onUp?.(toT(e.changedTouches), toT(e.allTouches)),
    onTouchesCancel: e => ref.current.onUp?.(toT(e.changedTouches), toT(e.allTouches))
  });
}

const styles = StyleSheet.create({ fill: { flex: 1, overflow: 'hidden' } });
