import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Small motion kit. Principles it applies: anticipation + squash (press in), follow-through
 * (spring overshoot on release), slow in / slow out (ease curves), staging (stagger the focus).
 */
export const APressable = Animated.createAnimatedComponent(Pressable);

/** Press feedback: wind-up squash on touch down, springy overshoot on release. */
export function useSquish(depth = 0.94) {
  const [scale] = useState(() => new Animated.Value(1));
  const onPressIn = useCallback(() => {
    Animated.timing(scale, { toValue: depth, duration: 80, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [scale, depth]);
  const onPressOut = useCallback(() => {
    Animated.spring(scale, { toValue: 1, friction: 3.5, tension: 260, useNativeDriver: true }).start();
  }, [scale]);
  return { scale, onPressIn, onPressOut };
}

/** Squash-and-stretch bump whenever `trigger` changes to a truthy value (e.g. a vote lands). */
export function useBump(trigger: unknown) {
  const [x] = useState(() => new Animated.Value(1));
  const [y] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!trigger) return;
    Animated.sequence([
      Animated.parallel([
        Animated.timing(x, { toValue: 1.05, duration: 90, useNativeDriver: true }),
        Animated.timing(y, { toValue: 0.9, duration: 90, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.spring(x, { toValue: 1, friction: 4, tension: 200, useNativeDriver: true }),
        Animated.spring(y, { toValue: 1, friction: 4, tension: 200, useNativeDriver: true }),
      ]),
    ]).start();
  }, [trigger, x, y]);
  return { scaleX: x, scaleY: y };
}

/** Fades and rises into place; stagger with `index` so the eye is led down the list. */
export function FadeRise({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 480, delay: Math.min(index, 6) * 70, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [t, index]);
  return (
    <Animated.View style={[style, { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
