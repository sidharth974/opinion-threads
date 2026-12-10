import { useFocusEffect, useRouter } from "expo-router";
import { registerTourScroller } from "@/lib/tour-scroll";
import { ChevronLeft } from "lucide-react-native";
import { useCallback, useRef, type ElementRef, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme-provider";

/** Full-screen container that respects the top safe area. Bottom inset is owned by tab bars / inputs. */
export function Screen({
  children,
  bottomInset,
}: {
  children: ReactNode;
  bottomInset?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.bg,
        paddingTop: insets.top,
        paddingBottom: bottomInset ? insets.bottom : 0,
      }}
    >
      {children}
    </View>
  );
}

export function AppBar({
  title,
  subtitle,
  right,
  back,
  onSubtitlePress,
  titleSize = 20,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  back?: boolean;
  onSubtitlePress?: () => void;
  titleSize?: number;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 8,
      }}
    >
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={10}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/")
          }
        >
          <ChevronLeft size={22} color={colors.text} strokeWidth={1.8} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text
          size={titleSize}
          weight="semibold"
          numberOfLines={1}
          accessibilityRole="header"
        >
          {title}
        </Text>
        {subtitle ? (
          <Pressable
            disabled={!onSubtitlePress}
            onPress={onSubtitlePress}
            hitSlop={6}
          >
            <Text size={11} color="muted" numberOfLines={1}>
              {subtitle}
              {onSubtitlePress ? "  ▾" : ""}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/** Scrolling body with the mockup's 14px gutter and 12px rhythm. */
export function Body({
  children,
  gap = 12,
  refreshing,
  onRefresh,
  contentStyle,
}: {
  children: ReactNode;
  gap?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const scrollRef = useRef<ElementRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  useFocusEffect(
    useCallback(() => {
      registerTourScroller({
        scrollBy: (dy) => scrollRef.current?.scrollTo({ y: Math.max(0, offset.current + dy), animated: true }),
      });
      return () => registerTourScroller(null);
    }, []),
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        ref={scrollRef}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={32}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 24, gap },
          contentStyle,
        ]}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accentInk}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
