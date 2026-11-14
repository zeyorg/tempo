import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Linking, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import * as WebBrowser from 'expo-web-browser';
import type { WebView as WebViewInstance } from 'react-native-webview';
import { AppText, Button, IconButton } from '../components';
import { MotionPressable } from '../shared/components/MotionPressable';
import {
  FEATUREBASE_PORTAL_URL,
  FEATUREBASE_PRIVACY_URL,
  FEATUREBASE_COOKIE_POLICY_URL,
  FEATUREBASE_TERMS_URL,
  FEATUREBASE_VENDOR_PRIVACY_URL,
  handleFeaturebaseOpenWindow,
  handleFeaturebaseBack,
  handleFeaturebaseNavigationRequest,
  isFeaturebaseBoardAvailable,
  isFeaturebasePortalUrl,
} from '../shared/lib/featurebase';
import { COLORS } from '../shared/lib/colors';

type FeaturebaseBoardScreenProps = {
  enabled: boolean;
  onBack: () => void;
};

type FeaturebaseWebViewHandle = Pick<WebViewInstance, 'goBack'>;

export function FeaturebaseBoardScreen({ enabled, onBack }: FeaturebaseBoardScreenProps) {
  const [portalOpen, setPortalOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [browserOpening, setBrowserOpening] = useState(false);
  const [browserOpened, setBrowserOpened] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const webViewRef = useRef<FeaturebaseWebViewHandle | null>(null);

  const handleWebViewRef = useCallback((webView: FeaturebaseWebViewHandle | null) => {
    webViewRef.current = webView;
    if (!webView) setCanGoBack(false);
  }, []);

  const handleBack = useCallback(() => {
    const canNavigateBack = portalOpen && canGoBack && webViewRef.current !== null;
    handleFeaturebaseBack(canNavigateBack, () => webViewRef.current?.goBack(), onBack);
  }, [canGoBack, onBack, portalOpen]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  }, [handleBack]);

  const openPolicyLink = useCallback((url: string) => {
    void WebBrowser.openBrowserAsync(url).catch(() => {
      setOpenError('Could not open the policy. Please try again.');
    });
  }, []);

  const continueToBoard = useCallback(async () => {
    setOpenError(null);
    if (!isFeaturebaseBoardAvailable(enabled)) {
      setOpenError('The feedback board is not configured securely.');
      return;
    }

    // iOS uses in-app Safari (SFSafariViewController) instead of the embedded WebView.
    if (Platform.OS === 'android') {
      setPortalOpen(true);
      return;
    }

    setBrowserOpening(true);
    try {
      await WebBrowser.openBrowserAsync(FEATUREBASE_PORTAL_URL);
      setBrowserOpened(true);
    } catch {
      setOpenError('Could not open the feedback board. Please try again.');
    } finally {
      setBrowserOpening(false);
    }
  }, [enabled]);

  if (!isFeaturebaseBoardAvailable(enabled)) {
    return (
      <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-paper">
        <View className="flex-row items-center gap-3 border-b border-rule px-6 py-3">
          <IconButton icon={ArrowLeft} label="Back to Settings" onPress={onBack} />
          <Text accessibilityRole="header" className="text-base font-bold text-ink">Product feedback</Text>
        </View>
        <View className="flex-1 justify-center px-6">
          <Text accessibilityRole="header" className="text-lg font-semibold text-ink">The feedback board is not available yet.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-paper">
      <View className="flex-1">
        <View className="flex-row items-center gap-3 border-b border-rule px-6 py-3">
          <IconButton
            icon={ArrowLeft}
            label={portalOpen && canGoBack ? 'Back in feedback board' : 'Back to Settings'}
            onPress={handleBack}
          />
          <Text accessibilityRole="header" className="text-base font-bold text-ink">Share product feedback</Text>
        </View>
        {portalOpen ? (
          <FeaturebasePortal
            url={FEATUREBASE_PORTAL_URL}
            onCanGoBackChange={setCanGoBack}
            onWebViewRef={handleWebViewRef}
          />
        ) : (
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
          >
            <Text accessibilityRole="header" className="text-xl font-semibold text-ink">Share an idea for Tempo</Text>
            <AppText className="mt-4 text-base leading-6 text-ink">
              Share product ideas on our public feedback board. Anyone can read, vote, post, and comment without a Tempo or Featurebase account. Posts and comments can be seen by anyone and appear immediately. Tempo does not review them before publication, so please leave out personal or sensitive information.
            </AppText>
            <AppText className="mt-3 text-base leading-6 text-ink">
              This board is for Tempo product ideas, not support or personal disclosures. Do not submit account information, work goals, rep or urge details, reflections, health details, or other personal or sensitive information.
            </AppText>
            <Button
              onPress={continueToBoard}
              disabled={browserOpening}
              className="mt-6"
              style={{
                alignItems: 'center',
                backgroundColor: COLORS.ember,
                borderRadius: 12,
                justifyContent: 'center',
                marginTop: 24,
                minHeight: 56,
                paddingHorizontal: 20,
                paddingVertical: 16,
              }}
            >
              {browserOpening ? 'Opening feedback board…' : 'I’m 13 or older. Continue to Featurebase'}
            </Button>
            <MotionPressable onPress={() => setShowDetails(value => !value)} accessibilityRole="button" accessibilityState={{ expanded: showDetails }} className="mt-4 min-h-11 justify-center">
              <Text className="text-sm font-semibold text-ember underline">{showDetails ? 'Hide feedback board details' : 'Read feedback board details'}</Text>
            </MotionPressable>
            {showDetails && <View>
            <AppText className="mt-4 text-base leading-6 text-ink">
              Tempo is for people aged 13 and older. By continuing, you confirm you are at least 13. Tempo does not collect your date of birth or verify your age during sign-up; this is a self-attestation, not age verification.
            </AppText>
            <AppText className="mt-3 text-base leading-6 text-ink">
              The board is public. Anyone with the link can read it, vote, post an idea, and comment. Posts and comments appear immediately. Tempo does not review them before publication and may remove them afterward. Anything you post or comment, and your name if you enter one, may be visible to anyone and may appear in search engines.
            </AppText>
            <AppText className="mt-3 text-base leading-6 text-ink">
              Tempo does not send your email, account ID, reps, urges, reflections, goals, or analytics to Featurebase. When you vote, post, or comment, Featurebase receives that action or content directly. If Featurebase asks for your email or an account, you provide it directly to Featurebase, not Tempo.
            </AppText>
            <AppText className="mt-3 text-base leading-6 text-ink">
              Featurebase may collect your IP address, device/browser/OS details, portal activity, and cookie or similar data. Its Cookie Policy describes essential, analytics, and marketing/advertising cookies and says non-essential preferences can be managed in its cookie settings.
            </AppText>
            <AppText className="mt-3 text-base leading-6 text-ink">
              Featurebase’s Terms say it may use suggestions you submit without restriction or compensation. Don’t submit confidential or proprietary ideas.
            </AppText>
            <AppText className="mt-3 text-base leading-6 text-ink">
              Deleting your Tempo account does not delete feedback on Featurebase. To report offensive content or request removal, email support@focustempo.app. Guest users do not receive replies or status-change notifications for posts or comments.
            </AppText>
            <View className="mt-4 flex-row flex-wrap gap-x-5 gap-y-1">
              <MotionPressable
                onPress={() => openPolicyLink(FEATUREBASE_PRIVACY_URL)}
                accessibilityRole="link"
                accessibilityLabel="Read Tempo's privacy policy"
                className="min-h-11 justify-center py-2"
              >
                <Text className="text-sm font-semibold text-ember underline">Tempo privacy policy</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => openPolicyLink(FEATUREBASE_VENDOR_PRIVACY_URL)}
                accessibilityRole="link"
                accessibilityLabel="Read Featurebase's privacy policy"
                className="min-h-11 justify-center py-2"
              >
                <Text className="text-sm font-semibold text-ember underline">Featurebase privacy policy</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => openPolicyLink(FEATUREBASE_COOKIE_POLICY_URL)}
                accessibilityRole="link"
                accessibilityLabel="Read Featurebase's cookie policy"
                className="min-h-11 justify-center py-2"
              >
                <Text className="text-sm font-semibold text-ember underline">Featurebase cookie policy</Text>
              </MotionPressable>
              <MotionPressable
                onPress={() => openPolicyLink(FEATUREBASE_TERMS_URL)}
                accessibilityRole="link"
                accessibilityLabel="Read Featurebase's terms of service"
                className="min-h-11 justify-center py-2"
              >
                <Text className="text-sm font-semibold text-ember underline">Featurebase terms</Text>
              </MotionPressable>
            </View>
            </View>}
            {browserOpened && (
              <AppText accessibilityLiveRegion="polite" className="mt-3 text-sm leading-6 text-ink-mute">
                The feedback board opened in your browser. Return here when you’re done.
              </AppText>
            )}
            {openError && (
              <AppText accessibilityLiveRegion="polite" className="mt-3 text-sm leading-6 text-rust">
                {openError}
              </AppText>
            )}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

function FeaturebasePortal({
  url,
  onCanGoBackChange,
  onWebViewRef,
}: {
  url: string;
  onCanGoBackChange: (canGoBack: boolean) => void;
  onWebViewRef: (webView: FeaturebaseWebViewHandle | null) => void;
}) {
  const [retry, setRetry] = useState(0);
  const [activeUrl, setActiveUrl] = useState(url);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!loading) return;
    // The portal is a single-page app and can finish with a client-side route that never fires onLoadEnd.
    const timer = setTimeout(() => setLoading(false), 8000);
    return () => clearTimeout(timer);
  }, [loading]);

  if (Platform.OS === 'web' || !isFeaturebasePortalUrl(url)) return null;

  // The native WebView is required only after the explicit notice; avoiding a static import keeps Expo Web on its external-browser path.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WebView } = require('react-native-webview') as { WebView: typeof import('react-native-webview').WebView };

  const openExternalLink = (targetUrl: string) => {
    void Linking.openURL(targetUrl).catch(() => {
      Alert.alert('Unable to open link', 'The feedback board is still open. Try the link again from there.');
    });
  };

  const handleOpenWindow = (targetUrl: string) => {
    handleFeaturebaseOpenWindow(targetUrl, url, setActiveUrl, openExternalLink);
  };

  const retryLoad = () => {
    setFailed(false);
    setLoading(true);
    setRetry(value => value + 1);
  };

  return (
    <View className="flex-1">
      {failed ? (
        <View className="flex-1 justify-center px-6">
          <Text className="text-lg font-semibold text-ink">Couldn’t load the feedback board</Text>
          <AppText className="mt-2 text-sm leading-6 text-ink-mute">Check your connection, then try again.</AppText>
          <Button onPress={retryLoad} className="mt-6">Retry</Button>
        </View>
      ) : (
        <View className="flex-1">
          <WebView
            ref={onWebViewRef}
            key={retry}
            source={{ uri: activeUrl }}
            // shortcut: Android incognito leaves DOM storage persistent; add origin-scoped cleanup if Android becomes a shipping target.
            incognito={true}
            // WebView otherwise sends origins outside originWhitelist to Linking before our scheme policy can block them.
            originWhitelist={['*']}
            // shortcut: Android omits inner-frame navigation callbacks; add native subresource filtering if Android becomes a shipping target.
            onShouldStartLoadWithRequest={request => handleFeaturebaseNavigationRequest(request.url, url, openExternalLink, request.isTopFrame)}
            onNavigationStateChange={navigationState => {
              onCanGoBackChange(navigationState.canGoBack);
              if (!navigationState.loading) setLoading(false);
            }}
            onOpenWindow={event => handleOpenWindow(event.nativeEvent.targetUrl)}
            onLoadStart={() => { setLoading(true); setFailed(false); }}
            onLoadProgress={event => {
              if (event.nativeEvent.progress >= 1) setLoading(false);
            }}
            onLoadEnd={() => setLoading(false)}
            onError={() => { setLoading(false); setFailed(true); }}
            onHttpError={event => {
              if (event.nativeEvent.statusCode >= 400) {
                setLoading(false);
                setFailed(true);
              }
            }}
            style={{ flex: 1, backgroundColor: COLORS.paper }}
          />
          {loading && (
            <View pointerEvents="none" accessibilityLiveRegion="polite" className="absolute inset-0 items-center justify-center bg-paper">
              <ActivityIndicator color={COLORS.ember} accessibilityLabel="Loading feedback board" />
              <AppText className="mt-3 text-sm text-ink-mute">Loading feedback board…</AppText>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
