import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Platform, ScrollView, Text as NativeText, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { getActiveLanguage, localize } from '../core/i18n';
import { storageErrorMessage } from '../core/errors';
import { useReducedMotion } from './motion';
import { TapPressable as Pressable } from './MotionPressable';
import { fonts, radii } from './theme';
import { usePalette } from './voltKit';
import { dismissAppDialog, runAppDialogAction, showAppDialog, subscribeAppDialog, type DialogAction, type DialogEntry } from './appDialogState';

const defaultIcon = { info: 'information-circle-outline', warning: 'warning-outline', error: 'alert-circle-outline', success: 'checkmark-circle-outline', destructive: 'trash-outline' } as const;

export function AppDialogHost() {
  const p = usePalette();
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const { userId } = useAuth();
  const { width, height } = useWindowDimensions();
  const [dialog, setDialog] = useState<DialogEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const busyRef = useRef(false);
  const activeId = useRef<number | null>(null);
  const firstPath = useRef<string | null>(null);
  const firstUser = useRef<string | null | undefined>(undefined);
  const [motion] = useState(() => new Animated.Value(0));

  useEffect(() => subscribeAppDialog(next => {
    activeId.current = next?.id ?? null;
    busyRef.current = false;
    setBusy(false);
    setBusyAction(null);
    if (next) {
      setInput(next.input?.value ?? '');
      setDialog(next);
      motion.setValue(reduced ? 1 : 0);
      Animated.timing(motion, { toValue: 1, duration: reduced ? 0 : 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else {
      Animated.timing(motion, { toValue: 0, duration: reduced ? 0 : 130, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
        if (finished && activeId.current === null) setDialog(null);
      });
    }
  }), [motion, reduced]);
  useEffect(() => {
    if (firstPath.current !== null && firstPath.current !== pathname) dismissAppDialog();
    firstPath.current = pathname;
  }, [pathname]);
  useEffect(() => {
    if (firstUser.current !== undefined && firstUser.current !== userId) dismissAppDialog();
    firstUser.current = userId;
  }, [userId]);

  const language = getActiveLanguage();
  const actions = dialog?.actions?.length ? dialog.actions : [{ label: 'Continue', tone: 'primary' as const }];
  const canDismiss = dialog?.dismissible !== false && !busy;
  function close() { if (canDismiss) dismissAppDialog(dialog?.id); }
  function back() {
    if (busy) return;
    if (dialog?.dismissible === false) {
      const cancel = actions.find(action => action.tone === 'secondary');
      if (cancel) void act(cancel);
    } else close();
  }
  async function act(action: DialogAction) {
    if (!dialog || activeId.current !== dialog.id || busyRef.current || action.disabled) return;
    const id = dialog.id;
    busyRef.current = true;
    setBusy(true);
    setBusyAction(action.label);
    try {
      await runAppDialogAction(id, action, input);
    } catch (error) {
      if (activeId.current === id) {
        dismissAppDialog(id);
        // Keep the original exception text, including local SQLite and network errors.
        const detail = storageErrorMessage(error);
        showAppDialog({ title: 'Please check your entry', message: detail, variant: 'error' });
      }
    } finally {
      if (activeId.current === id) { busyRef.current = false; setBusy(false); setBusyAction(null); }
    }
  }
  if (!dialog) return null;
  const variant = dialog.variant ?? 'info';
  const tint = variant === 'destructive' || variant === 'error' ? p.danger : variant === 'success' ? p.g1 : p.accent;
  const horizontal = actions.length === 2 && actions.every(action => localize(action.label, language).length < 18) && width > 350;
  const textStyle = { writingDirection: language === 'ar' ? 'rtl' as const : 'ltr' as const, fontFamily: language === 'ar' ? fonts.arabic : fonts.medium };
  return <Modal visible transparent animationType="none" onRequestClose={back} statusBarTranslucent accessibilityViewIsModal>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: p.accentInk, opacity: motion.interpolate({ inputRange: [0, 1], outputRange: [0, 0.48] }) }}/>
      <Pressable accessibilityLabel={localize('Cancel', language)} accessibilityRole="button" disabled={!canDismiss} onPress={close} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}/>
      <Animated.View style={{ width: '100%', maxWidth: 440, maxHeight: height * 0.8, alignSelf: 'center', paddingHorizontal: 18, opacity: motion, transform: [{ scale: motion.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>
        <View style={{ backgroundColor: p.elevated, borderRadius: radii.card, borderWidth: 1, borderColor: p.borderStrong, overflow: 'hidden', padding: 20, gap: 16, direction: language === 'ar' ? 'rtl' : 'ltr' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }} style={{ flexGrow: 0 }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: variant === 'destructive' || variant === 'error' ? p.dangerSoft : p.soft1 }}><Ionicons name={dialog.icon ?? defaultIcon[variant]} size={23} color={tint}/></View>
            <NativeText accessibilityRole="header" style={[textStyle, { color: p.text, fontFamily: language === 'ar' ? fonts.arabicBold : fonts.displayHeavy, fontSize: 23, lineHeight: 29, textAlign: language === 'ar' ? 'right' : 'left' }]}>{localize(dialog.title, language)}</NativeText>
            {!!dialog.message && <NativeText style={[textStyle, { color: p.muted, fontSize: 14, lineHeight: 21, textAlign: language === 'ar' ? 'right' : 'left' }]}>{localize(dialog.message, language)}</NativeText>}
            {dialog.input && <TextInput accessibilityLabel={localize(dialog.input.label, language)} value={input} onChangeText={setInput} placeholder={dialog.input.placeholder ? localize(dialog.input.placeholder, language) : undefined} placeholderTextColor={p.subtle} secureTextEntry={dialog.input.secure} style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: p.borderStrong, backgroundColor: p.card2, color: p.text, paddingHorizontal: 14, fontFamily: fonts.medium, textAlign: language === 'ar' ? 'right' : 'left' }}/>}
          </ScrollView>
          <View style={{ flexDirection: horizontal ? 'row' : 'column', gap: 8 }}>
            {actions.map((action, index) => {
              const tone = action.tone ?? (index === actions.length - 1 ? 'primary' : 'secondary');
              const primary = tone === 'primary', danger = tone === 'destructive';
              const ink = primary ? p.accentText : danger ? p.dangerText : p.text;
              return <Pressable key={`${index}:${action.label}`} accessibilityRole="button" accessibilityState={{ disabled: busy || !!action.disabled, busy: busy && !action.disabled }} disabled={busy || action.disabled} onPress={() => { void act(action); }} style={{ flex: horizontal ? 1 : undefined, minHeight: 48, borderRadius: 24, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, backgroundColor: primary ? p.accent : danger ? p.danger : p.card2, borderWidth: danger ? 0 : 1, borderColor: primary ? p.accentChipBorder : p.borderStrong, opacity: action.disabled ? 0.5 : 1 }}>
                {busy && busyAction === action.label && <ActivityIndicator size="small" color={ink}/>}
                <NativeText style={[textStyle, { color: ink, fontFamily: language === 'ar' ? fonts.arabicBold : fonts.bold, fontSize: 14, textAlign: 'center', flexShrink: 1 }]}>{localize(action.label, language)}</NativeText>
              </Pressable>;
            })}
          </View>
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  </Modal>;
}
