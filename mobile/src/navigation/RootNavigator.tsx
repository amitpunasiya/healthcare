import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme/colors';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import {
  setupPushNotificationListeners,
  showLocalNotification,
} from '../services/pushNotificationService';
import { connectSocket, getSocket, subscribeSocketInstance } from '../api/socket';

// Screens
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
import { ProfileScreen } from '../screens/common/ProfileScreen';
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

// Customer Home Stack (Home -> Book -> FindingProvider -> Details)
const CustomerHomeStackNavigator = () => (
  <CustomerHomeStack.Navigator screenOptions={{ headerShown: false }}>
    <CustomerHomeStack.Screen name="Home" component={HomeScreen} />
    <CustomerHomeStack.Screen
      name="BookService"
      component={BookServiceScreen}
      options={{ headerShown: true, title: 'Schedule Visit', headerTintColor: Colors.primary }}
    />
    <CustomerHomeStack.Screen
      name="FindingProvider"
      component={FindingProviderScreen}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen
      name="Notifications"
      component={NotificationsScreen}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ headerShown: true, title: 'Diagnostic Cart', headerTintColor: Colors.primary }}
    />
    <CustomerHomeStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ headerShown: true, title: 'My Lab Reports', headerTintColor: Colors.primary }}
    />
    <CustomerHomeStack.Screen
      name="CustomerProfileMenu"
      component={CustomerProfileMenuScreen}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen
      name="CustomerProfileEdit"
      component={CustomerProfileScreen}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen
      name="CustomerPolicies"
      component={PoliciesScreen}
      initialParams={{ audience: 'PATIENT' }}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen
      name="CustomerProfile"
      component={CustomerProfileScreen}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen
      name="MyRatings"
      component={MyRatingsScreen}
      options={{ headerShown: false }}
    />
    <CustomerHomeStack.Screen
      name="CustomerPayments"
      component={CustomerPaymentsScreen}
      options={{ headerShown: false }}
    />
  </CustomerHomeStack.Navigator>
);

// Customer Bookings Stack (List -> FindingProvider -> Detail)
const CustomerBookingsStackNavigator = () => (
  <CustomerBookingsStack.Navigator screenOptions={{ headerShown: false }}>
    <CustomerBookingsStack.Screen name="BookingsList" component={MyBookingsScreen} />
    <CustomerBookingsStack.Screen
      name="FindingProvider"
      component={FindingProviderScreen}
      options={{ headerShown: false }}
    />
    <CustomerBookingsStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ headerShown: true, title: 'Appointment Details', headerTintColor: Colors.primary }}
    />
  </CustomerBookingsStack.Navigator>
);

const CustomerStack = createNativeStackNavigator();

// Customer Main Tabs
const CustomerTabNavigator = () => (
  <CustomerTab.Navigator
    initialRouteName="HomeTab"
    backBehavior="history"
    screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: Colors.primary,
      tabBarInactiveTintColor: Colors.textLight,
      tabBarStyle: {
        backgroundColor: Colors.surface,
        borderTopColor: Colors.border,
        height: 60,
        paddingBottom: 8,
        paddingTop: 6,
      },
      tabBarLabelStyle: {
        fontSize: 11,
        fontWeight: '700',
      },
      tabBarIcon: ({ focused, color, size }) => {
        let iconName: any = 'home';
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

// Customer Top-Level Stack with Fullscreen Support Screens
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
      options={{ headerShown: true, title: 'Diagnostic Cart', headerTintColor: Colors.primary }}
    />
    <CustomerStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ headerShown: true, title: 'My Lab Reports', headerTintColor: Colors.primary }}
    />
  </CustomerStack.Navigator>
);

// Provider Stack Navigator - Complete Professional Ecosystem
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
      options={{ headerShown: true, title: 'Complete Registration', headerTintColor: Colors.primary }}
    />
    <ProviderStack.Screen name="Notifications" component={NotificationsScreen} />
    <ProviderStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <ProviderStack.Screen name="SupportChat" component={SupportChatScreen} />
    <ProviderStack.Screen name="ReportIssue" component={ReportIssueScreen} />
    <ProviderStack.Screen name="MySupportRequests" component={MySupportRequestsScreen} />
    <ProviderStack.Screen name="ShareInvite" component={ShareInviteScreen} />
    {/* Personal Booking Flow (strictly accessed from Provider Profile Menu -> Book Healthcare Services) */}
    <ProviderStack.Screen
      name="BookService"
      component={BookServiceScreen}
      options={{ headerShown: true, title: 'Book Healthcare Service', headerTintColor: Colors.primary }}
    />
    <ProviderStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <ProviderStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ headerShown: true, title: 'Appointment Details', headerTintColor: Colors.primary }}
    />
    <ProviderStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ headerShown: true, title: 'Diagnostic Cart', headerTintColor: Colors.primary }}
    />
    <ProviderStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ headerShown: true, title: 'My Lab Reports', headerTintColor: Colors.primary }}
    />
  </ProviderStack.Navigator>
);

// Lab Owner Stack Navigator — Dedicated Blood Sample Collection & Lab Owner Menu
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
    <LabStack.Screen
      name="BookService"
      component={BookServiceScreen}
      options={{ headerShown: true, title: 'Book Healthcare Service', headerTintColor: Colors.primary }}
    />
    <LabStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <LabStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ headerShown: true, title: 'Appointment Details', headerTintColor: Colors.primary }}
    />
    <LabStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ headerShown: true, title: 'Diagnostic Cart', headerTintColor: Colors.primary }}
    />
    <LabStack.Screen
      name="MyLabReports"
      component={MyLabReportsScreen}
      options={{ headerShown: true, title: 'My Lab Reports', headerTintColor: Colors.primary }}
    />
  </LabStack.Navigator>
);

// Lab Employee Stack Navigator — Strictly Isolated Field Phlebotomist Portal
const LabEmployeeStackNavigator = () => (
  <LabEmployeeStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <LabEmployeeStack.Screen name="LabEmployeeHome" component={LabEmployeePortalScreen} />
    <LabEmployeeStack.Screen name="EmployeeProfileMenu" component={EmployeeProfileMenuScreen} />
    <LabEmployeeStack.Screen name="EmployeeProfile" component={EmployeeProfileScreen} />
    <LabEmployeeStack.Screen name="Notifications" component={NotificationsScreen} />
    <LabEmployeeStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <LabEmployeeStack.Screen name="SupportChat" component={SupportChatScreen} />
    <LabEmployeeStack.Screen
      name="BookService"
      component={BookServiceScreen}
      options={{ headerShown: true, title: 'Book Healthcare Service', headerTintColor: Colors.primary }}
    />
    <LabEmployeeStack.Screen name="FindingProvider" component={FindingProviderScreen} />
    <LabEmployeeStack.Screen
      name="BookingDetail"
      component={BookingDetailScreen}
      options={{ headerShown: true, title: 'Appointment Details', headerTintColor: Colors.primary }}
    />
    <LabEmployeeStack.Screen
      name="Cart"
      component={CartScreen}
      options={{ headerShown: true, title: 'Diagnostic Cart', headerTintColor: Colors.primary }}
    />
  </LabEmployeeStack.Navigator>
);

export const navigationRef = createNavigationContainerRef();

// Root Navigator Switching between Auth, Customer and Provider
export const RootNavigator = () => {
  const { user, token, loading, logout } = useAuth();
  const normalizedRole = String(user?.role || '').toUpperCase().trim();

  React.useEffect(() => {
    if (!token || !user) return;

    const cleanup = setupPushNotificationListeners(
      (notification) => {
        console.log('[PushNotification] Foreground notification received:', notification.request.content.title);
      },
      (response) => {
        const data = response.notification.request.content.data;
        console.log('[PushNotification] User interacted with notification:', data);

        if (navigationRef.isReady()) {
          if (data?.bookingId) {
            if (user.role === 'PROVIDER') {
              (navigationRef as any).navigate('ProviderBookingDetails', { bookingId: data.bookingId });
            } else {
              (navigationRef as any).navigate('BookingDetail', { bookingId: data.bookingId });
            }
          } else {
            (navigationRef as any).navigate('Notifications');
          }
        }
      }
    );

    // Handle cold-boot / terminated app launch from tapped push notification
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response && response.notification?.request?.content?.data) {
        const data = response.notification.request.content.data;
        if (data?.bookingId && navigationRef.isReady()) {
          if (user.role === 'PROVIDER') {
            (navigationRef as any).navigate('ProviderBookingDetails', { bookingId: data.bookingId });
          } else {
            (navigationRef as any).navigate('BookingDetail', { bookingId: data.bookingId });
          }
        }
      }
    }).catch(() => {});

    // Global real-time socket listener for incoming notifications
    const handleIncomingNotif = (notif: any) => {
      console.log('[RootNavigator] Real-time notification received via socket:', notif?.title);
      if (notif?.title && notif?.message) {
        showLocalNotification(notif.title, notif.message, notif);
      }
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
  }, [token, user]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background }}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={{ marginTop: 12, fontSize: 13, fontWeight: '600', color: Colors.textMuted }}>
          Restoring your Vitlojas session...
        </Text>
      </View>
    );
  }

  // Strictly block web-only roles (CLINIC, ADMIN) from falling into Customer Homepage
  if (
    token &&
    user &&
    !['PROVIDER', 'CUSTOMER', 'LAB', 'LAB_EMPLOYEE'].includes(normalizedRole)
  ) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, backgroundColor: Colors.background }}>
        <Ionicons name="shield-checkmark" size={52} color={Colors.primary} />
        <Text style={{ fontSize: 20, fontWeight: '800', color: Colors.textMain, marginTop: 14, textAlign: 'center' }}>
          {normalizedRole.replace('_', ' ')} Account Signed In
        </Text>
        <Text style={{ fontSize: 14, color: Colors.textMuted, marginTop: 8, textAlign: 'center', lineHeight: 20 }}>
          This account ({user.fullName || user.phone}) has role {normalizedRole}. Please use the dedicated Vitlojas Web Portal for {normalizedRole.replace('_', ' ')} management, or sign out to switch accounts.
        </Text>
        <TouchableOpacity
          onPress={logout}
          style={{
            marginTop: 22,
            backgroundColor: Colors.primary,
            paddingHorizontal: 24,
            paddingVertical: 12,
            borderRadius: 12,
          }}
        >
          <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 14 }}>Sign Out & Switch Account</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <NavigationContainer
      key={token && user ? `${normalizedRole}-${user.id}` : 'guest'}
      ref={navigationRef}
    >
      {!token || !user ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
          <AuthStack.Screen
            name="RegistrationCompletionDashboard"
            component={RegistrationCompletionDashboardScreen}
            options={{ headerShown: true, title: 'Complete Registration', headerTintColor: Colors.primary }}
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
  );
};
