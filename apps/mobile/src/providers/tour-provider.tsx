import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { createContext, type ElementRef, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { getTourScroller } from '@/lib/tour-scroll';
import { useAuth } from '@/providers/auth-provider';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';

export type TourNode = ElementRef<typeof View>;
type Screen = 'feed' | 'profile' | 'thread' | 'owner';
type Step = { target: string; title: string; body: string; screen: Screen; fixed?: boolean };
type Rect = { x: number; y: number; w: number; h: number };

const USER_STEPS: Step[] = [
  { target: 'streak', screen: 'feed', title: 'Your streak', body: 'Vote or comment every day to keep the flame going. Three days in a row makes you eligible for the weekly Spotlight.' },
  { target: 'bell', screen: 'feed', title: 'Notifications', body: 'Replies, reactions, new prompts, streak reminders and Spotlight news all land here.' },
  { target: 'filters', screen: 'feed', title: 'Filter by category', body: 'Tap a category to see only those prompts. Tap All to go back.' },
  { target: 'prompt', screen: 'feed', title: 'Live prompts', body: 'Tap an option to vote. Tap the card itself to open the discussion.' },
  { target: 'tab-index', screen: 'feed', fixed: true, title: 'Feed', body: "Your home for today's prompts and the Spotlight banner when it's your turn." },
  { target: 'tab-profile', screen: 'feed', fixed: true, title: 'Profile', body: 'Your identity, streak, theme and settings live here.' },
  { target: 'anon', screen: 'profile', title: 'Anonymous by default', body: 'Others see a generated handle. Turn this on to show your name. The app owner can always see who you are.' },
  { target: 'streak-card', screen: 'profile', title: 'Streak stats', body: 'Your current and best streak, this week’s score and your last seven days.' },
  { target: 'theme', screen: 'profile', title: 'Make it yours', body: 'Pick a colour theme, and use the small switch for system, light or dark mode.' },
  { target: 'push', screen: 'profile', title: 'Push alerts', body: 'Turn alerts for new prompts on or off. Replies and reactions still appear in your bell.' },
  { target: 'poll', screen: 'thread', title: 'Vote to join in', body: 'Pick a side to see live results and unlock comments. You can change your vote later.' },
  { target: 'react', screen: 'thread', title: 'React to comments', body: 'Tap to add a reaction, from a like to animated emoji. Reply to build a thread.' },
  { target: 'attach', screen: 'thread', fixed: true, title: 'Attach media', body: 'Add photos, a short video, or files like PDFs and audio to back up your point.' },
  { target: 'compose', screen: 'thread', fixed: true, title: 'Join the discussion', body: 'Your comment is tagged with the side you voted for.' },
];

const OWNER_STEPS: Step[] = [
  { target: 'tab-index', screen: 'owner', fixed: true, title: 'Dashboard', body: 'Live, scheduled and draft prompts in one place. Tap a live prompt to edit it or close voting.' },
  { target: 'viewas', screen: 'owner', fixed: true, title: 'View as User', body: 'Preview exactly what members see, then tap Exit preview to come back.' },
  { target: 'tab-compose-tab', screen: 'owner', fixed: true, title: 'Compose', body: 'Write a prompt, add images, schedule it, repeat it or publish right away.' },
  { target: 'tab-insights', screen: 'owner', fixed: true, title: 'Insights', body: 'Votes over time, opinion shifts and the discussion brief with the top comments per side.' },
  { target: 'tab-users', screen: 'owner', fixed: true, title: 'Users and moderation', body: 'Review reports, hide comments and ban accounts. You can always see real identities.' },
];

type Ctx = {
  active: boolean;
  register: (id: string, node: TourNode | null) => void;
  /** Screens call this once they are ready; the tour starts if this account has not seen it. */
  offer: (firstPromptId?: string | null) => void;
  start: () => void;
};
const TourCtx = createContext<Ctx>({ active: false, register: () => {}, offer: () => {}, start: () => {} });
export const useTour = () => useContext(TourCtx);

/** Ref callback that makes an element a tour target. */
export function useTourTarget(id: string) {
  const { register } = useTour();
  return useCallback((n: TourNode | null) => register(id, n), [id, register]);
}

export function TourTarget({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const ref = useTourTarget(id);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const measure = (n: TourNode) => new Promise<Rect>((res) => n.measureInWindow((x, y, w, h) => res({ x, y, w, h })));

export function TourProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { session } = useAuth();
  const { isOwner, viewAsUser } = useProfile();
  const uid = session?.user.id ?? null;
  const steps = useMemo(() => (isOwner && !viewAsUser ? OWNER_STEPS : USER_STEPS), [isOwner, viewAsUser]);

  const targets = useRef(new Map<string, TourNode>());
  const sample = useRef<string | null>(null);
  const screen = useRef<Screen>('feed');
  const run = useRef(0);
  const offered = useRef<string | null>(null);
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  const register = useCallback((id: string, node: TourNode | null) => {
    if (id === '__none') return;
    if (node) targets.current.set(id, node);
    else targets.current.delete(id);
  }, []);

  const goScreen = useCallback(
    async (to: Screen) => {
      if (screen.current === to) return;
      if (to === 'feed') {
        if (screen.current === 'thread') router.back();
        else router.navigate('/(user)');
      } else if (to === 'profile') {
        if (screen.current === 'thread') router.back();
        router.navigate('/(user)/profile');
      } else if (to === 'thread') {
        router.push({ pathname: '/prompt/[id]', params: { id: sample.current! } });
      } else {
        router.navigate('/(owner)');
      }
      screen.current = to;
      await sleep(550);
    },
    [router],
  );

  const waitFor = useCallback(async (id: string) => {
    for (let i = 0; i < 25; i++) {
      const n = targets.current.get(id);
      if (n) return n;
      await sleep(100);
    }
    return null;
  }, []);

  const place = useCallback(async (node: TourNode, fixed?: boolean): Promise<Rect> => {
    let r = await measure(node);
    const scroller = getTourScroller();
    if (!fixed && scroller) {
      for (let pass = 0; pass < 2; pass++) {
        if (r.y + r.h > 560 || r.y < 120) {
          scroller.scrollBy(r.y - 160);
          await sleep(420);
          r = await measure(node);
        } else break;
      }
    }
    return r;
  }, []);

  const markDone = useCallback(() => {
    if (uid) void AsyncStorage.setItem(`ot.tour_done.${uid}`, '1');
  }, [uid]);

  const finish = useCallback(async () => {
    run.current++;
    setActive(false);
    setRect(null);
    markDone();
    if (screen.current === 'thread') {
      router.back();
      screen.current = 'feed';
    } else if (screen.current === 'profile') {
      router.navigate('/(user)');
      screen.current = 'feed';
    }
  }, [markDone, router]);

  const show = useCallback(
    async (from: number, dir0: 1 | -1) => {
      let dir = dir0;
      const id = ++run.current;
      setRect(null);
      let k = from;
      while (k >= 0 && k < steps.length) {
        const st = steps[k];
        if (st.screen === 'thread' && !sample.current) {
          k += dir;
          if (k < 0) {
            k = 0;
            dir = 1;
          }
          continue;
        }
        await goScreen(st.screen);
        if (run.current !== id) return;
        const node = await waitFor(st.target);
        if (run.current !== id) return;
        if (!node) {
          k += dir;
          if (k < 0) {
            k = 0;
            dir = 1;
          }
          continue;
        }
        const r = await place(node, st.fixed);
        if (run.current !== id) return;
        setIndex(k);
        setRect(r);
        return;
      }
      void finish();
    },
    [steps, goScreen, waitFor, place, finish],
  );

  const start = useCallback(() => {
    screen.current = steps[0].screen === 'owner' ? 'owner' : screen.current;
    setActive(true);
    void show(0, 1);
  }, [show, steps]);

  const offer = useCallback(
    (firstPromptId?: string | null) => {
      if (firstPromptId) sample.current = firstPromptId;
      if (!uid || offered.current === uid || active) return;
      offered.current = uid;
      void AsyncStorage.getItem(`ot.tour_done.${uid}`).then(async (done) => {
        if (done) return;
        await sleep(1400);
        screen.current = isOwner && !viewAsUser ? 'owner' : 'feed';
        setActive(true);
        void show(0, 1);
      });
    },
    [uid, active, show, isOwner, viewAsUser],
  );

  const value = useMemo<Ctx>(() => ({ active, register, offer, start }), [active, register, offer, start]);
  const step = steps[index];

  return (
    <TourCtx.Provider value={value}>
      {children}
      {active && rect && step ? (
        <Overlay
          rect={rect}
          step={step}
          index={index}
          total={steps.length}
          onNext={() => (index >= steps.length - 1 ? void finish() : void show(index + 1, 1))}
          onBack={() => void show(index - 1, -1)}
          onSkip={() => void finish()}
        />
      ) : null}
    </TourCtx.Provider>
  );
}

function Overlay({ rect, step, index, total, onNext, onBack, onSkip }: { rect: Rect; step: Step; index: number; total: number; onNext: () => void; onBack: () => void; onSkip: () => void }) {
  const { colors } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [cardH, setCardH] = useState(190);
  const pad = 6;
  const hx = Math.max(0, rect.x - pad);
  const hy = Math.max(0, rect.y - pad);
  const hw = Math.min(W - hx, rect.w + pad * 2);
  const hh = rect.h + pad * 2;
  const below = hy + hh + 14 + cardH < H - insets.bottom - 12;
  const top = below ? hy + hh + 14 : Math.max(insets.top + 8, hy - 14 - cardH);
  const arrowX = Math.min(W - 44, Math.max(28, rect.x + rect.w / 2 - 8));
  const dim = colors.scrim;
  const last = index === total - 1;
  const block = <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Tour" />;

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 1000, elevation: 1000 }]} pointerEvents="box-none">
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: hy, backgroundColor: dim }}>{block}</View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: hy + hh, bottom: 0, backgroundColor: dim }}>{block}</View>
      <View style={{ position: 'absolute', left: 0, width: hx, top: hy, height: hh, backgroundColor: dim }}>{block}</View>
      <View style={{ position: 'absolute', left: hx + hw, right: 0, top: hy, height: hh, backgroundColor: dim }}>{block}</View>
      <View pointerEvents="none" style={{ position: 'absolute', left: hx, top: hy, width: hw, height: hh, borderRadius: 16, borderWidth: 2, borderColor: colors.accent }} />
      <Pressable style={{ position: 'absolute', left: hx, top: hy, width: hw, height: hh }} accessibilityLabel="Tour highlight" />

      <View
        onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
        accessibilityViewIsModal
        style={{ position: 'absolute', left: 16, right: 16, top, backgroundColor: colors.surface, borderRadius: 22, padding: 16, gap: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
        <View style={{ position: 'absolute', left: arrowX - 16, [below ? 'top' : 'bottom']: -7, width: 16, height: 16, backgroundColor: colors.surface, transform: [{ rotate: '45deg' }] }} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text size={16} weight="semibold" style={{ flex: 1 }}>
            {step.title}
          </Text>
          <Text size={11.5} color="muted">
            {index + 1} / {total}
          </Text>
        </View>
        <Text size={13.5} color="muted" lineHeight={19}>
          {step.body}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 8 }}>
          <Pressable accessibilityRole="button" onPress={onSkip} hitSlop={8} style={{ paddingVertical: 8, paddingRight: 10 }}>
            <Text size={13} color="muted" weight="semibold">
              Skip
            </Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          {index > 0 ? (
            <Pressable accessibilityRole="button" onPress={onBack} style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.surface2 }}>
              <Text size={13.5} weight="semibold">
                Back
              </Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={onNext} style={{ paddingVertical: 10, paddingHorizontal: 20, borderRadius: 999, backgroundColor: colors.accent }}>
            <Text size={13.5} weight="semibold" style={{ color: colors.onAccent }}>
              {last ? 'Done' : 'Next'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
