import React from 'react';
import { View, ActivityIndicator } from 'react-native';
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
import { connectSocket, getSocket } from '../api/socket';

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
import { ProfileScreen } from '../screens/common/ProfileScreen';
import { HelpCenterScreen } from '../screens/common/HelpCenterScreen';
import { SupportChatScreen } from '../screens/common/SupportChatScreen';
import { ReportIssueScreen } from '../screens/common/ReportIssueScreen';
import { MySupportRequestsScreen } from '../screens/common/MySupportRequestsScreen';
import { ShareInviteScreen } from '../screens/common/ShareInviteScreen';
import { NotificationsScreen } from '../screens/common/NotificationsScreen';

const AuthStack = createNativeStackNavigator();
const CustomerTab = createBottomTabNavigator();
const ProviderStack = createNativeStackNavigator();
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
    <CustomerTab.Screen name="ProfileTab" component={ProfileScreen} options={{ title: 'Profile' }} />
  </CustomerTab.Navigator>
);

// Customer Top-Level Stack with Fullscreen Support Screens
const CustomerStackNavigator = () => (
  <CustomerStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <CustomerStack.Screen name="CustomerTabs" component={CustomerTabNavigator} />
    <CustomerStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <CustomerStack.Screen name="SupportChat" component={SupportChatScreen} />
    <CustomerStack.Screen name="ReportIssue" component={ReportIssueScreen} />
    <CustomerStack.Screen name="MySupportRequests" component={MySupportRequestsScreen} />
    <CustomerStack.Screen name="ShareInvite" component={ShareInviteScreen} />
    <CustomerStack.Screen name="Notifications" component={NotificationsScreen} />
  </CustomerStack.Navigator>
);

// Provider Stack Navigator - Complete Professional Ecosystem
const ProviderStackNavigator = () => (
  <ProviderStack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <ProviderStack.Screen name="ProviderHome" component={ProviderDashboardScreen} />
    <ProviderStack.Screen name="ProviderProfile" component={ProviderProfileScreen} />
    <ProviderStack.Screen name="ProviderBookings" component={ProviderBookingsScreen} />
    <ProviderStack.Screen name="ProviderBookingDetails" component={ProviderBookingDetailsScreen} />
    <ProviderStack.Screen name="ProviderEarnings" component={ProviderEarningsScreen} />
    <ProviderStack.Screen name="ProviderPendingBookings" component={ProviderPendingBookingsScreen} />
    <ProviderStack.Screen name="ProviderSettings" component={ProviderSettingsScreen} />
    <ProviderStack.Screen name="Notifications" component={NotificationsScreen} />
    <ProviderStack.Screen name="HelpCenter" component={HelpCenterScreen} />
    <ProviderStack.Screen name="SupportChat" component={SupportChatScreen} />
    <ProviderStack.Screen name="ReportIssue" component={ReportIssueScreen} />
    <ProviderStack.Screen name="MySupportRequests" component={MySupportRequestsScreen} />
    <ProviderStack.Screen name="ShareInvite" component={ShareInviteScreen} />
  </ProviderStack.Navigator>
);

export const navigationRef = createNavigationContainerRef();

// Root Navigator Switching between Auth, Customer and Provider
export const RootNavigator = () => {
  const { user, token, loading } = useAuth();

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

    let activeSocket = getSocket();
    if (!activeSocket) {
      connectSocket().then((s) => {
        s.on('notification:new', handleIncomingNotif);
      });
    } else {
      activeSocket.on('notification:new', handleIncomingNotif);
    }

    return () => {
      cleanup();
      const s = getSocket();
      if (s) {
        s.off('notification:new', handleIncomingNotif);
      }
    };
  }, [token, user]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background }}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      {!token || !user ? (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
        </AuthStack.Navigator>
      ) : user.role === 'PROVIDER' ? (
        <ProviderStackNavigator />
      ) : (
        <CustomerStackNavigator />
      )}
    </NavigationContainer>
  );
};
