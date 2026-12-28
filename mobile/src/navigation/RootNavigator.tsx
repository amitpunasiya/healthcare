import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { FontFamily, FontSize, Palette, Spacing } from '../theme/tokens';
import { Button } from '../components/ui';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import {
  setupPushNotificationListeners,
  showLocalNotification,
} from '../services/pushNotificationService';
import { connectSocket, getSocket, subscribeSocketInstance } from '../api/socket';
import { resolveNotificationDeepLink } from '../utils/labReportHelpers';

import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { HomeScreen } from '../screens/customer/HomeScreen';
import { BookServiceScreen } from '../screens/customer/BookServiceScreen';
import { MyBookingsScreen } from '../screens/customer/MyBookingsScreen';
import { BookingDetailScreen } from '../screens/customer/BookingDetailScreen';
import { FindingProviderScreen } from '../screens/customer/FindingProviderScreen';
import { ProviderDashboardScreen } from '../screens/provider/ProviderDashboardScreen';
import { ProviderProfileScreen } from '../screens/provider/ProviderProfileScreen';
import { ProviderBookingsScreen } from '../screens/provider/ProviderBookingsScreen';
import { ProviderBookingDetailsScreen } from '../screens/provider/ProviderBookingDetailsScreen';
import { ProviderEarningsScreen } from '../screens/provider/ProviderEarningsScreen';
import { ProviderPendingBookingsScreen } from '../screens/provider/ProviderPendingBookingsScreen';
import { ProviderSettingsScreen } from '../screens/provider/ProviderSettingsScreen';
import { RegistrationCompletionDashboardScreen } from '../screens/provider/RegistrationCompletionDashboardScreen';
import { HelpCenterScreen } from '../screens/common/HelpCenterScreen';
import { SupportChatScreen } from '../screens/common/SupportChatScreen';
import { ReportIssueScreen } from '../screens/common/ReportIssueScreen';
import { MySupportRequestsScreen } from '../screens/common/MySupportRequestsScreen';
import { ShareInviteScreen } from '../screens/common/ShareInviteScreen';
import { NotificationsScreen } from '../screens/common/NotificationsScreen';
import { CartScreen } from '../screens/customer/CartScreen';
import { MyLabReportsScreen } from '../screens/customer/MyLabReportsScreen';
import { CustomerProfileScreen } from '../screens/customer/CustomerProfileScreen';
import { CustomerProfileMenuScreen } from '../screens/customer/CustomerProfileMenuScreen';
import { CustomerPaymentsScreen } from '../screens/customer/CustomerPaymentsScreen';
import { ProviderProfileMenuScreen } from '../screens/provider/ProviderProfileMenuScreen';
import { MyRatingsScreen } from '../screens/common/MyRatingsScreen';
import { PoliciesScreen } from '../screens/common/PoliciesScreen';
import { LabOwnerDashboardScreen } from '../screens/lab/LabOwnerDashboardScreen';
import { LabOwnerProfileMenuScreen } from '../screens/lab/LabOwnerProfileMenuScreen';
import { LabOwnerProfileScreen } from '../screens/lab/LabOwnerProfileScreen';
import { ProviderTeamScreen } from '../screens/provider/ProviderTeamScreen';
import { LabEmployeePortalScreen } from '../screens/lab/LabEmployeePortalScreen';
import { EmployeeProfileMenuScreen } from '../screens/lab/EmployeeProfileMenuScreen';
import { EmployeeProfileScreen } from '../screens/lab/EmployeeProfileScreen';

const AuthStack = createNativeStackNavigator();
const CustomerTab = createBottomTabNavigator();
const ProviderStack = createNativeStackNavigator();
const LabStack = createNativeStackNavigator();
const LabEmployeeStack = createNativeStackNavigator();
const CustomerHomeStack = createNativeStackNavigator();
const CustomerBookingsStack = createNativeStackNavigator();
const CustomerStack = createNativeStackNavigator();

const sharedHeaderOptions = {
  headerStyle: { backgroundColor: Palette.surface },
  headerTintColor: Palette.primary,
  headerTitleStyle: {
    fontFamily: FontFamily,
    fontWeight: '700' as const,
    fontSize: FontSize.lg,
    color: Palette.text,
  },
  headerShadowVisible: false,
};

const CustomerHomeStackNavigator = () => (
  <CustomerHomeStack.Navigator screenOptions={{ headerShown: false }}>
    <CustomerHomeStack.Screen name="Home" component={HomeScreen} />
    <CustomerHomeStack.Screen
      name="BookService"
      component={BookServiceScreen}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <CustomerHomeStack.Screen name="Notifications" component={NotificationsScreen} />
    <CustomerHomeStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Diagnostic Cart' }}
    />
    <CustomerHomeStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'My Lab Reports' }}
    />
    <CustomerHomeStack.Screen name="CustomerProfileMenu" component={CustomerProfileMenuScreen} />
    <CustomerHomeStack.Screen name="CustomerProfileEdit" component={CustomerProfileScreen} />
    <CustomerHomeStack.Screen
      name="CustomerPolicies"
      component={PoliciesScreen}
      initialParams={{ audience: 'PATIENT' }}
    />
    <CustomerHomeStack.Screen name="CustomerProfile" component={CustomerProfileScreen} />
    <CustomerHomeStack.Screen name="MyRatings" component={MyRatingsScreen} />
    <CustomerHomeStack.Screen name="CustomerPayments" component={CustomerPaymentsScreen} />
  </CustomerHomeStack.Navigator>
);

const CustomerBookingsStackNavigator = () => (
  <CustomerBookingsStack.Navigator screenOptions={{ headerShown: false }}>
    <CustomerBookingsStack.Screen name="BookingsList" component={MyBookingsScreen} />
    <CustomerBookingsStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <CustomerBookingsStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Appointment Details' }}
    />
  </CustomerBookingsStack.Navigator>
);

const CustomerTabNavigator = () => {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, Spacing[2]);

  return (
    <CustomerTab.Navigator
      initialRouteName="HomeTab"
      backBehavior="history"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: Palette.primary,
        tabBarInactiveTintColor: Palette.textSubtle,
        tabBarStyle: {
          backgroundColor: Palette.surface,
          borderTopColor: Palette.border,
          borderTopWidth: 1,
          height: 56 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: Spacing[1],
        },
        tabBarLabelStyle: {
          fontFamily: FontFamily,
          fontSize: FontSize.xs,
          fontWeight: '600',
        },
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap = 'home';
          if (route.name === 'HomeTab') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'BookTab') {
            iconName = focused ? 'add-circle' : 'add-circle-outline';
          } else if (route.name === 'MyBookingsTab') {
            iconName = focused ? 'calendar' : 'calendar-outline';
          } else if (route.name === 'ProfileTab') {
            iconName = focused ? 'person' : 'person-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <CustomerTab.Screen name="HomeTab" component={CustomerHomeStackNavigator} options={{ title: 'Home' }} />
      <CustomerTab.Screen name="BookTab" component={BookServiceScreen} options={{ title: 'Book Visit' }} />
      <CustomerTab.Screen name="MyBookingsTab" component={CustomerBookingsStackNavigator} options={{ title: 'Bookings' }} />
      <CustomerTab.Screen name="ProfileTab" component={CustomerProfileMenuScreen} options={{ title: 'Profile' }} />
    </CustomerTab.Navigator>
  );
};

const CustomerStackNavigator = () => (
  <CustomerStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <CustomerStack.Screen name="CustomerTabs" component={CustomerTabNavigator} />
    <CustomerStack.Screen name="CustomerProfileMenu" component={CustomerProfileMenuScreen} />
    <CustomerStack.Screen name="CustomerProfileEdit" component={CustomerProfileScreen} />
    <CustomerStack.Screen name="CustomerProfile" component={CustomerProfileScreen} />
    <CustomerStack.Screen
      name="CustomerPolicies"
      component={PoliciesScreen}
      initialParams={{ audience: 'PATIENT' }}
    />
    <CustomerStack.Screen name="MyRatings" component={MyRatingsScreen} />
    <CustomerStack.Screen name="CustomerPayments" component={CustomerPaymentsScreen} />
    <CustomerStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <CustomerStack.Screen name="SupportChat" component={SupportChatScreen} />
    <CustomerStack.Screen name="ReportIssue" component={ReportIssueScreen} />
    <CustomerStack.Screen name="MySupportRequests" component={MySupportRequestsScreen} />
    <CustomerStack.Screen name="ShareInvite" component={ShareInviteScreen} />
    <CustomerStack.Screen name="Notifications" component={NotificationsScreen} />
    <CustomerStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Diagnostic Cart' }}
    />
    <CustomerStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'My Lab Reports' }}
    />
  </CustomerStack.Navigator>
);

const ProviderStackNavigator = () => (
  <ProviderStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <ProviderStack.Screen name="ProviderHome" component={ProviderDashboardScreen} />
    <ProviderStack.Screen name="ProviderProfileMenu" component={ProviderProfileMenuScreen} />
    <ProviderStack.Screen name="ProviderProfile" component={ProviderProfileScreen} />
    <ProviderStack.Screen name="ProviderTeam" component={ProviderTeamScreen} />
    <ProviderStack.Screen
      name="ProviderPolicies"
      component={PoliciesScreen}
      initialParams={{ audience: 'PROVIDER' }}
    />
    <ProviderStack.Screen name="MyRatings" component={MyRatingsScreen} />
    <ProviderStack.Screen name="ProviderBookings" component={ProviderBookingsScreen} />
    <ProviderStack.Screen name="ProviderBookingDetails" component={ProviderBookingDetailsScreen} />
    <ProviderStack.Screen name="ProviderEarnings" component={ProviderEarningsScreen} />
    <ProviderStack.Screen name="ProviderPendingBookings" component={ProviderPendingBookingsScreen} />
    <ProviderStack.Screen name="ProviderSettings" component={ProviderSettingsScreen} />
    <ProviderStack.Screen
      name="RegistrationCompletionDashboard"
      component={RegistrationCompletionDashboardScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Complete Registration' }}
    />
    <ProviderStack.Screen name="Notifications" component={NotificationsScreen} />
    <ProviderStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <ProviderStack.Screen name="SupportChat" component={SupportChatScreen} />
    <ProviderStack.Screen name="ReportIssue" component={ReportIssueScreen} />
    <ProviderStack.Screen name="MySupportRequests" component={MySupportRequestsScreen} />
    <ProviderStack.Screen name="ShareInvite" component={ShareInviteScreen} />
    <ProviderStack.Screen name="BookService" component={BookServiceScreen} options={{ headerShown: false }} />
    <ProviderStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <ProviderStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Appointment Details' }}
    />
    <ProviderStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Diagnostic Cart' }}
    />
    <ProviderStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'My Lab Reports' }}
    />
  </ProviderStack.Navigator>
);

const LabStackNavigator = () => (
  <LabStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <LabStack.Screen name="LabOwnerHome" component={LabOwnerDashboardScreen} />
    <LabStack.Screen name="LabOwnerProfileMenu" component={LabOwnerProfileMenuScreen} />
    <LabStack.Screen name="LabOwnerProfile" component={LabOwnerProfileScreen} />
    <LabStack.Screen
      name="LabOwnerPolicies"
      component={PoliciesScreen}
      initialParams={{ audience: 'LAB' }}
    />
    <LabStack.Screen
      name="ProviderPolicies"
      component={PoliciesScreen}
      initialParams={{ audience: 'LAB' }}
    />
    <LabStack.Screen name="MyRatings" component={MyRatingsScreen} />
    <LabStack.Screen name="Notifications" component={NotificationsScreen} />
    <LabStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <LabStack.Screen name="SupportChat" component={SupportChatScreen} />
    <LabStack.Screen name="ReportIssue" component={ReportIssueScreen} />
    <LabStack.Screen name="MySupportRequests" component={MySupportRequestsScreen} />
    <LabStack.Screen name="ProviderSettings" component={ProviderSettingsScreen} />
    <LabStack.Screen name="BookService" component={BookServiceScreen} options={{ headerShown: false }} />
    <LabStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <LabStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Appointment Details' }}
    />
    <LabStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Diagnostic Cart' }}
    />
    <LabStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'My Lab Reports' }}
    />
  </LabStack.Navigator>
);

const LabEmployeeStackNavigator = () => (
  <LabEmployeeStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <LabEmployeeStack.Screen name="LabEmployeeHome" component={LabEmployeePortalScreen} />
    <LabEmployeeStack.Screen name="EmployeeProfileMenu" component={EmployeeProfileMenuScreen} />
    <LabEmployeeStack.Screen name="EmployeeProfile" component={EmployeeProfileScreen} />
    <LabEmployeeStack.Screen name="Notifications" component={NotificationsScreen} />
    <LabEmployeeStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <LabEmployeeStack.Screen name="SupportChat" component={SupportChatScreen} />
    <LabEmployeeStack.Screen name="BookService" component={BookServiceScreen} options={{ headerShown: false }} />
    <LabEmployeeStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <LabEmployeeStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Appointment Details' }}
    />
    <LabEmployeeStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ ...sharedHeaderOptions, headerShown: true, title: 'Diagnostic Cart' }}
    />
  </LabEmployeeStack.Navigator>
);

export const navigationRef = createNavigationContainerRef();

export const RootNavigator = () => {
  const { user, token, loading, logout } = useAuth();
  const normalizedRole = String(user?.role || '').toUpperCase().trim();
  const pendingDeepLinkRef = React.useRef<any>(null);
  const handledNotifIdsRef = React.useRef<Set<string>>(new Set());
  const foregroundNotifKeysRef = React.useRef<Set<string>>(new Set());

  const navigateFromNotificationData = React.useCallback(
    (data: any, roleSnapshot: string) => {
      if (!data || !navigationRef.isReady()) return false;
      const target = resolveNotificationDeepLink(data, roleSnapshot);
      try {
        if (target.screen === 'MyLabReports') {
          (navigationRef as any).navigate('MyLabReports', target.params);
          return true;
        }
        if (target.screen === 'ProviderBookingDetails') {
          (navigationRef as any).navigate('ProviderBookingDetails', target.params);
          return true;
        }
        if (target.screen === 'BookingDetail') {
          if (roleSnapshot === 'CUSTOMER') {
            (navigationRef as any).navigate('CustomerTabs', {
              screen: 'MyBookingsTab',
              params: {
                screen: 'BookingDetail',
                params: target.params,
              },
            });
          } else {
            (navigationRef as any).navigate('BookingDetail', target.params);
          }
          return true;
        }
        (navigationRef as any).navigate('Notifications');
        return true;
      } catch (err) {
        console.warn('[PushNotification] Deep link navigation failed:', err);
        return false;
      }
    },
    []
  );

  const enqueueOrNavigate = React.useCallback(
    (data: any, dedupeKey?: string) => {
      if (!data) return;
      if (dedupeKey) {
        if (handledNotifIdsRef.current.has(dedupeKey)) return;
        handledNotifIdsRef.current.add(dedupeKey);
        if (handledNotifIdsRef.current.size > 50) {
          handledNotifIdsRef.current.clear();
          handledNotifIdsRef.current.add(dedupeKey);
        }
      }

      if (token && user && navigationRef.isReady()) {
        const navigated = navigateFromNotificationData(data, normalizedRole);
        if (navigated) {
          pendingDeepLinkRef.current = null;
          return;
        }
      }
      pendingDeepLinkRef.current = data;
    },
    [token, user, normalizedRole, navigateFromNotificationData]
  );

  const flushPendingDeepLink = React.useCallback(() => {
    if (!token || !user || !navigationRef.isReady() || !pendingDeepLinkRef.current) {
      return;
    }
    const pending = pendingDeepLinkRef.current;
    const navigated = navigateFromNotificationData(pending, normalizedRole);
    if (navigated) {
      pendingDeepLinkRef.current = null;
    }
  }, [token, user, normalizedRole, navigateFromNotificationData]);

  React.useEffect(() => {
    flushPendingDeepLink();
  }, [flushPendingDeepLink]);

  React.useEffect(() => {
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        const data = response?.notification?.request?.content?.data;
        if (data) {
          const reqId = response?.notification?.request?.identifier;
          enqueueOrNavigate(data, reqId ? `resp:${reqId}` : undefined);
        }
      })
      .catch(() => {});
  }, [enqueueOrNavigate]);

  React.useEffect(() => {
    if (!token || !user) return;

    const cleanup = setupPushNotificationListeners(
      (notification) => {
        const content = notification.request.content;
        const data = (content.data || {}) as Record<string, any>;
        const dedupeKey = String(
          data.notificationId ||
            (data.reportId ? `report:${data.reportId}` : '') ||
            notification.request.identifier ||
            ''
        );
        if (dedupeKey) {
          foregroundNotifKeysRef.current.add(dedupeKey);
        }
        console.log('[PushNotification] Foreground notification received:', content.title);
      },
      (response) => {
        const data = response.notification.request.content.data;
        const reqId = response.notification.request.identifier;
        enqueueOrNavigate(data, reqId ? `resp:${reqId}` : undefined);
      }
    );

    const handleIncomingNotif = (notif: any) => {
      if (!notif?.title || !notif?.message) return;
      const notifData = (notif.data && typeof notif.data === 'object' ? notif.data : notif) as Record<
        string,
        any
      >;
      const dedupeKey = String(
        notif._id ||
          notif.id ||
          (notifData.reportId ? `report:${notifData.reportId}` : '') ||
          ''
      );
      if (dedupeKey && foregroundNotifKeysRef.current.has(dedupeKey)) {
        return;
      }
      if (dedupeKey) {
        foregroundNotifKeysRef.current.add(dedupeKey);
      }
      showLocalNotification(notif.title, notif.message, {
        ...notifData,
        type: notif.type || notifData.type,
        actionUrl: notif.actionUrl || notifData.actionUrl,
        notificationId: notif._id || notif.id,
      });
    };

    let attachedSocket: ReturnType<typeof getSocket> = null;
    const unsubSocket = subscribeSocketInstance((s) => {
      if (attachedSocket && attachedSocket !== s) {
        attachedSocket.off('notification:new', handleIncomingNotif);
      }
      attachedSocket = s;
      s.off('notification:new', handleIncomingNotif);
      s.on('notification:new', handleIncomingNotif);
    });
    void connectSocket(token);

    return () => {
      cleanup();
      unsubSocket();
      const s = attachedSocket || getSocket();
      if (s) {
        s.off('notification:new', handleIncomingNotif);
      }
    };
  }, [token, user, enqueueOrNavigate]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Palette.bg }}>
        <ActivityIndicator size="large" color={Palette.primary} />
        <Text
          style={{
            fontFamily: FontFamily,
            marginTop: Spacing[3],
            fontSize: FontSize.sm,
            fontWeight: '600',
            color: Palette.textMuted,
          }}
        >
          Restoring your Vitlojas session...
        </Text>
      </View>
    );
  }

  if (token && user && !['PROVIDER', 'CUSTOMER', 'LAB', 'LAB_EMPLOYEE'].includes(normalizedRole)) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: Spacing[6],
          backgroundColor: Palette.bg,
          gap: Spacing[3],
        }}
      >
        <Ionicons name="shield-checkmark-outline" size={48} color={Palette.primary} />
        <Text
          style={{
            fontFamily: FontFamily,
            fontSize: FontSize.lg,
            fontWeight: '700',
            color: Palette.text,
            textAlign: 'center',
          }}
        >
          {normalizedRole.replace('_', ' ')} Account Signed In
        </Text>
        <Text
          style={{
            fontFamily: FontFamily,
            fontSize: FontSize.base,
            color: Palette.textMuted,
            textAlign: 'center',
            lineHeight: 22,
          }}
        >
          This account ({user.fullName || user.phone}) has role {normalizedRole}. Use the Vitlojas Web Portal for{' '}
          {normalizedRole.replace('_', ' ')} management, or sign out to switch accounts.
        </Text>
        <Button title="Sign Out & Switch Account" onPress={logout} style={{ marginTop: Spacing[2] }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: Palette.bg }}>
      <NavigationContainer
        key={token && user ? `${normalizedRole}-${user.id}` : 'guest'}
        ref={navigationRef}
        onReady={flushPendingDeepLink}
      >
        {!token || !user ? (
          <AuthStack.Navigator screenOptions={{ headerShown: false }}>
            <AuthStack.Screen name="Login" component={LoginScreen} />
            <AuthStack.Screen name="Register" component={RegisterScreen} />
            <AuthStack.Screen
              name="RegistrationCompletionDashboard"
              component={RegistrationCompletionDashboardScreen}
              options={{ ...sharedHeaderOptions, headerShown: true, title: 'Complete Registration' }}
            />
          </AuthStack.Navigator>
        ) : normalizedRole === 'PROVIDER' ? (
          <ProviderStackNavigator />
        ) : normalizedRole === 'LAB' ? (
          <LabStackNavigator />
        ) : normalizedRole === 'LAB_EMPLOYEE' ? (
          <LabEmployeeStackNavigator />
        ) : (
          <CustomerStackNavigator />
        )}
      </NavigationContainer>
    </View>
  );
};
